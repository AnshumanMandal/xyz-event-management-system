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
        await EnsureApprovalColumnAsync(db);
        await EnsureNotificationsTableAsync(db);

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
                EmailConfirmed = true,
                IsApproved = true
            };
            await userManager.CreateAsync(user, password);
            await userManager.AddToRoleAsync(user, role);
        }
        else if (!user.IsApproved)
        {
            user.IsApproved = true;
            await userManager.UpdateAsync(user);
        }
        return user;
    }

    private static async Task EnsureApprovalColumnAsync(AppDbContext db)
    {
        if (db.Database.IsSqlite())
        {
            await using var conn = db.Database.GetDbConnection();
            await conn.OpenAsync();
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name = 'IsApproved';";
            var count = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            if (count == 0)
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE AspNetUsers ADD COLUMN IsApproved INTEGER NOT NULL DEFAULT 1;");
        }
        else if (db.Database.IsSqlServer())
        {
            await db.Database.ExecuteSqlRawAsync(
                "IF COL_LENGTH('dbo.AspNetUsers', 'IsApproved') IS NULL ALTER TABLE dbo.AspNetUsers ADD IsApproved bit NOT NULL CONSTRAINT DF_AspNetUsers_IsApproved DEFAULT 1;");
        }
    }

    private static async Task EnsureNotificationsTableAsync(AppDbContext db)
    {
        if (db.Database.IsSqlite())
        {
            await db.Database.ExecuteSqlRawAsync("""
                CREATE TABLE IF NOT EXISTS "Notifications" (
                    "Id" TEXT NOT NULL CONSTRAINT "PK_Notifications" PRIMARY KEY,
                    "UserId" TEXT NOT NULL,
                    "Title" TEXT NOT NULL,
                    "Message" TEXT NOT NULL,
                    "Type" INTEGER NOT NULL,
                    "IsRead" INTEGER NOT NULL,
                    "CreatedAtUtc" TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS "IX_Notifications_UserId_IsRead_CreatedAtUtc"
                ON "Notifications" ("UserId", "IsRead", "CreatedAtUtc");
                """);
        }
        else if (db.Database.IsSqlServer())
        {
            await db.Database.ExecuteSqlRawAsync("""
                IF OBJECT_ID(N'dbo.Notifications', N'U') IS NULL
                BEGIN
                    CREATE TABLE [dbo].[Notifications] (
                        [Id] uniqueidentifier NOT NULL,
                        [UserId] nvarchar(450) NOT NULL,
                        [Title] nvarchar(150) NOT NULL,
                        [Message] nvarchar(1000) NOT NULL,
                        [Type] int NOT NULL,
                        [IsRead] bit NOT NULL,
                        [CreatedAtUtc] datetime2 NOT NULL,
                        CONSTRAINT [PK_Notifications] PRIMARY KEY ([Id])
                    );
                    CREATE INDEX [IX_Notifications_UserId_IsRead_CreatedAtUtc]
                    ON [dbo].[Notifications] ([UserId], [IsRead], [CreatedAtUtc]);
                END
                """);
        }
    }
}
