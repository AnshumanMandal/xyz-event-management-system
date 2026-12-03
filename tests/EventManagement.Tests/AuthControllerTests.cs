using EventManagement.API.Controllers;
using EventManagement.API.Services;
using EventManagement.Application.DTOs;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Data;
using EventManagement.Infrastructure.Identity;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace EventManagement.Tests;

public class AuthControllerTests
{
    private static (AuthController Controller, AppDbContext Db, UserManager<ApplicationUser> UserManager) CreateSut()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddDbContext<AppDbContext>(o => o.UseInMemoryDatabase(Guid.NewGuid().ToString()));
        services.AddIdentityCore<ApplicationUser>(o =>
            {
                o.Password.RequireDigit = true;
                o.Password.RequireUppercase = true;
                o.Password.RequireNonAlphanumeric = false;
                o.Password.RequiredLength = 8;
                o.User.RequireUniqueEmail = true;
            })
            .AddRoles<IdentityRole>()
            .AddEntityFrameworkStores<AppDbContext>();

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Key"] = "TestSuperSecretJwtKey_AtLeast32Chars!",
                ["Jwt:Issuer"] = "XYZEventsAPI",
                ["Jwt:Audience"] = "XYZEventsClient",
                ["Jwt:ExpiryMinutes"] = "60"
            })
            .Build();

        var sp = services.BuildServiceProvider();
        var db = sp.GetRequiredService<AppDbContext>();
        var userManager = sp.GetRequiredService<UserManager<ApplicationUser>>();
        var roleManager = sp.GetRequiredService<RoleManager<IdentityRole>>();

        foreach (var role in new[] { UserRoles.SuperAdmin, UserRoles.EventOrganiser, UserRoles.Participant })
            roleManager.CreateAsync(new IdentityRole(role)).GetAwaiter().GetResult();

        var controller = new AuthController(userManager, roleManager, new JwtTokenService(config))
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() }
        };

        return (controller, db, userManager);
    }

    [Fact]
    public async Task Register_EventOrganiserRequiresSuperAdminApprovalBeforeLogin()
    {
        var (controller, db, userManager) = CreateSut();
        using var _ = db;

        var registerResult = await controller.Register(new RegisterRequest(
            "Priya Pending", "pending@xyzevents.com", "Organiser@123", UserRoles.EventOrganiser));

        var accepted = Assert.IsType<AcceptedResult>(registerResult.Result);
        var auth = Assert.IsType<AuthResponse>(accepted.Value);
        Assert.False(auth.IsApproved);
        Assert.Equal(string.Empty, auth.Token);
        Assert.Equal(UserRoles.EventOrganiser, auth.Role);

        var loginBeforeApproval = await controller.Login(new LoginRequest("pending@xyzevents.com", "Organiser@123"));
        var forbidden = Assert.IsType<ObjectResult>(loginBeforeApproval.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, forbidden.StatusCode);

        var savedUser = await userManager.FindByEmailAsync("pending@xyzevents.com");
        Assert.NotNull(savedUser);
        Assert.False(savedUser!.IsApproved);

        var approveResult = await controller.ApproveUser(savedUser.Id);
        Assert.IsType<NoContentResult>(approveResult);

        var loginAfterApproval = await controller.Login(new LoginRequest("pending@xyzevents.com", "Organiser@123"));
        var ok = Assert.IsType<OkObjectResult>(loginAfterApproval.Result);
        var approvedAuth = Assert.IsType<AuthResponse>(ok.Value);
        Assert.True(approvedAuth.IsApproved);
        Assert.False(string.IsNullOrWhiteSpace(approvedAuth.Token));
        Assert.Equal(UserRoles.EventOrganiser, approvedAuth.Role);
    }

    [Fact]
    public async Task RejectUser_DeletesPendingOrganiserAccount_AndRejectsApprovedUsers()
    {
        var (controller, db, userManager) = CreateSut();
        using var _ = db;

        await controller.Register(new RegisterRequest(
            "Reject Me", "reject@xyzevents.com", "Organiser@123", UserRoles.EventOrganiser));
        var pending = await userManager.FindByEmailAsync("reject@xyzevents.com");
        Assert.NotNull(pending);

        var rejectPending = await controller.RejectUser(pending!.Id);
        Assert.IsType<NoContentResult>(rejectPending);
        Assert.Null(await userManager.FindByEmailAsync("reject@xyzevents.com"));

        var participantReg = await controller.Register(new RegisterRequest(
            "Aarav Participant", "aarav@xyzevents.com", "Participant@123", UserRoles.Participant));
        var ok = Assert.IsType<OkObjectResult>(participantReg.Result);
        var participantAuth = Assert.IsType<AuthResponse>(ok.Value);
        Assert.True(participantAuth.IsApproved);
        Assert.False(string.IsNullOrWhiteSpace(participantAuth.Token));

        var approved = await userManager.FindByEmailAsync("aarav@xyzevents.com");
        var rejectApproved = await controller.RejectUser(approved!.Id);
        Assert.IsType<BadRequestObjectResult>(rejectApproved);
    }
}
