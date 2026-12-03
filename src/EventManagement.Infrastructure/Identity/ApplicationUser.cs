using Microsoft.AspNetCore.Identity;

namespace EventManagement.Infrastructure.Identity;

public class ApplicationUser : IdentityUser
{
    public string FullName { get; set; } = string.Empty;
    public bool IsApproved { get; set; } = true;
}
