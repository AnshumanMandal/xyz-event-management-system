using EventManagement.Domain.Entities;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace EventManagement.Infrastructure.Data;

public static class DbSeeder
{
    public static async Task SeedAsync(
        AppDbContext db,
        UserManager<ApplicationUser> userManager,
        RoleManager<IdentityRole> roleManager)
    {
        await db.Database.EnsureCreatedAsync();

        string[] roles = { UserRoles.SuperAdmin, UserRoles.EventOrganiser, UserRoles.Participant };
        foreach (var role in roles)
        {
            if (!await roleManager.RoleExistsAsync(role))
                await roleManager.CreateAsync(new IdentityRole(role));
        }

        var admin = await EnsureUserAsync(userManager, "Super Admin", "admin@xyzevents.com", "Admin@12345", UserRoles.SuperAdmin);
        var organiser = await EnsureUserAsync(userManager, "Priya Organiser", "organiser@xyzevents.com", "Organiser@12345", UserRoles.EventOrganiser);
        await EnsureUserAsync(userManager, "Aarav Participant", "participant@xyzevents.com", "Participant@12345", UserRoles.Participant);

        if (!await db.Events.AnyAsync())
        {
            db.Events.AddRange(
                new EventItem
                {
                    Title = ".NET 10 Cloud Architecture Summit",
                    Description = "Deep dive into Clean Architecture, Azure App Service, and CI/CD pipelines.",
                    Category = "Conference",
                    Location = "Bengaluru Tech Park / Hybrid",
                    StartDateUtc = DateTime.UtcNow.AddDays(10),
                    EndDateUtc = DateTime.UtcNow.AddDays(10).AddHours(6),
                    Capacity = 50,
                    Status = EventStatus.Published,
                    OrganiserId = organiser.Id
                },
                new EventItem
                {
                    Title = "XYZ Annual Hackathon 2027",
                    Description = "24-hour full-stack product sprint for engineering teams.",
                    Category = "Hackathon",
                    Location = "Hyderabad Innovation Hub",
                    StartDateUtc = DateTime.UtcNow.AddDays(21),
                    EndDateUtc = DateTime.UtcNow.AddDays(22),
                    Capacity = 2,
                    Status = EventStatus.Published,
                    OrganiserId = admin.Id
                }
            );
            await db.SaveChangesAsync();
        }
    }

    private static async Task<ApplicationUser> EnsureUserAsync(
        UserManager<ApplicationUser> userManager,
        string fullName,
        string email,
        string password,
        string role)
    {
        var user = await userManager.FindByEmailAsync(email);
        if (user == null)
        {
            user = new ApplicationUser
            {
                UserName = email,
                Email = email,
                FullName = fullName,
                EmailConfirmed = true
            };
            await userManager.CreateAsync(user, password);
            await userManager.AddToRoleAsync(user, role);
        }
        return user;
    }
}
