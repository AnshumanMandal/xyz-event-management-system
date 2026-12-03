using System.ComponentModel.DataAnnotations;

namespace EventManagement.Application.DTOs;

public record RegisterRequest(
    [Required, MinLength(2), MaxLength(100)] string FullName,
    [Required, EmailAddress] string Email,
    [Required, MinLength(8)] string Password,
    string Role = "Participant"
);

public record LoginRequest(
    [Required, EmailAddress] string Email,
    [Required] string Password
);

public record AuthResponse(
    string Token,
    string Email,
    string FullName,
    string Role,
    DateTime ExpiresAtUtc,
    bool IsApproved = true,
    string? Message = null
);

public record UserSummaryDto(
    string Id,
    string FullName,
    string Email,
    string Role,
    bool IsApproved = true
);

public record UpdateRoleRequest([Required] string Role);

public record UpdateProfileRequest([Required, MaxLength(100)] string FullName);

public record ChangePasswordRequest(
    [Required] string CurrentPassword,
    [Required, MinLength(8)] string NewPassword
);
