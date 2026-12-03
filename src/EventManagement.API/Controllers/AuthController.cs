using EventManagement.API.Services;
using EventManagement.Application.DTOs;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EventManagement.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly RoleManager<IdentityRole> _roleManager;
    private readonly JwtTokenService _jwt;

    public AuthController(
        UserManager<ApplicationUser> userManager,
        RoleManager<IdentityRole> roleManager,
        JwtTokenService jwt)
    {
        _userManager = userManager;
        _roleManager = roleManager;
        _jwt = jwt;
    }

    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request)
    {
        var existing = await _userManager.FindByEmailAsync(request.Email.Trim());
        if (existing != null)
            return Conflict(new { message = "An account with this email already exists." });

        // Prevent public self-registration as SuperAdmin
        var assignedRole = request.Role == UserRoles.EventOrganiser
            ? UserRoles.EventOrganiser
            : UserRoles.Participant;

        var user = new ApplicationUser
        {
            FullName = request.FullName.Trim(),
            Email = request.Email.Trim(),
            UserName = request.Email.Trim(),
            EmailConfirmed = true
        };

        var result = await _userManager.CreateAsync(user, request.Password);
        if (!result.Succeeded)
            return BadRequest(new { errors = result.Errors.Select(e => e.Description) });

        await _userManager.AddToRoleAsync(user, assignedRole);
        var (token, expires) = _jwt.GenerateToken(user, assignedRole);

        return Ok(new AuthResponse(token, user.Email!, user.FullName, assignedRole, expires));
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request)
    {
        var user = await _userManager.FindByEmailAsync(request.Email.Trim());
        if (user == null || !await _userManager.CheckPasswordAsync(user, request.Password))
            return Unauthorized(new { message = "Invalid email or password." });

        var roles = await _userManager.GetRolesAsync(user);
        var role = roles.FirstOrDefault() ?? UserRoles.Participant;
        var (token, expires) = _jwt.GenerateToken(user, role);

        return Ok(new AuthResponse(token, user.Email!, user.FullName, role, expires));
    }

    [Authorize(Roles = UserRoles.SuperAdmin)]
    [HttpGet("users")]
    public async Task<ActionResult<List<UserSummaryDto>>> GetUsers()
    {
        var users = await _userManager.Users.ToListAsync();
        var list = new List<UserSummaryDto>();
        foreach (var u in users)
            list.Add(await GetUserSummaryAsync(u));
        return Ok(list);
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<UserSummaryDto>> Me()
    {
        var user = await _userManager.GetUserAsync(User);
        if (user == null) return Unauthorized();

        return Ok(await GetUserSummaryAsync(user));
    }

    [Authorize]
    [HttpPut("profile")]
    public async Task<ActionResult<UserSummaryDto>> UpdateProfile(UpdateProfileRequest request)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user == null) return Unauthorized();

        var fullName = request.FullName.Trim();
        if (fullName.Length < 2)
        {
            ModelState.AddModelError(nameof(request.FullName), "Full name must be at least 2 characters.");
            return ValidationProblem(ModelState);
        }

        user.FullName = fullName;
        var result = await _userManager.UpdateAsync(user);
        if (!result.Succeeded)
            return BadRequest(new { errors = result.Errors.Select(e => e.Description) });

        return Ok(await GetUserSummaryAsync(user));
    }

    [Authorize]
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user == null) return Unauthorized();

        var result = await _userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
            return BadRequest(new { errors = result.Errors.Select(e => e.Description) });

        return NoContent();
    }

    private async Task<UserSummaryDto> GetUserSummaryAsync(ApplicationUser user)
    {
        var roles = await _userManager.GetRolesAsync(user);
        return new UserSummaryDto(user.Id, user.FullName, user.Email ?? "", roles.FirstOrDefault() ?? UserRoles.Participant);
    }

    [Authorize(Roles = UserRoles.SuperAdmin)]
    [HttpPut("users/{userId}/role")]
    public async Task<IActionResult> UpdateRole(string userId, UpdateRoleRequest request)
    {
        if (!await _roleManager.RoleExistsAsync(request.Role))
            return BadRequest(new { message = "Invalid role specified." });

        var user = await _userManager.FindByIdAsync(userId);
        if (user == null) return NotFound();

        var currentRoles = await _userManager.GetRolesAsync(user);
        await _userManager.RemoveFromRolesAsync(user, currentRoles);
        await _userManager.AddToRoleAsync(user, request.Role);

        return NoContent();
    }
}
