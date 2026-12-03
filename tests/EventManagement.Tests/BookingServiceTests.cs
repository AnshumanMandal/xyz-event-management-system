using EventManagement.Domain.Entities;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Data;
using EventManagement.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace EventManagement.Tests;

public class BookingServiceTests
{
    private static AppDbContext CreateDb()
    {
        var opts = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(opts);
    }

    [Fact]
    public async Task Register_PreventsDuplicateActiveBooking()
    {
        using var db = CreateDb();
        var ev = new EventItem
        {
            Title = "Cloud Workshop",
            Description = "Azure Basics",
            Category = "Workshop",
            Location = "Online",
            StartDateUtc = DateTime.UtcNow.AddDays(5),
            EndDateUtc = DateTime.UtcNow.AddDays(5).AddHours(2),
            Capacity = 10,
            Status = EventStatus.Published,
            OrganiserId = "org-1"
        };
        db.Events.Add(ev);
        await db.SaveChangesAsync();

        var service = new BookingService(db);
        var first = await service.RegisterAsync(ev.Id, "user-1", "Alice", "alice@test.com");
        var second = await service.RegisterAsync(ev.Id, "user-1", "Alice", "alice@test.com");

        Assert.NotNull(first.Booking);
        Assert.Null(second.Booking);
        Assert.Equal("You are already registered for this event.", second.Error);
    }

    [Fact]
    public async Task Register_WaitlistsWhenFull_AndPromotesOnCancel()
    {
        using var db = CreateDb();
        var ev = new EventItem
        {
            Title = "Tiny Seminar",
            Description = "1-seat test",
            Category = "Webinar",
            Location = "Online",
            StartDateUtc = DateTime.UtcNow.AddDays(3),
            EndDateUtc = DateTime.UtcNow.AddDays(3).AddHours(1),
            Capacity = 1,
            Status = EventStatus.Published,
            OrganiserId = "org-1"
        };
        db.Events.Add(ev);
        await db.SaveChangesAsync();

        var service = new BookingService(db);
        var b1 = await service.RegisterAsync(ev.Id, "u1", "User 1", "u1@test.com");
        var b2 = await service.RegisterAsync(ev.Id, "u2", "User 2", "u2@test.com");

        Assert.Equal(BookingStatus.Confirmed, b1.Booking!.Status);
        Assert.Equal(BookingStatus.Waitlisted, b2.Booking!.Status);

        var cancel = await service.CancelAsync(b1.Booking.Id, "u1", false);
        Assert.True(cancel.Success);

        var promoted = await db.Bookings.FindAsync(b2.Booking.Id);
        Assert.Equal(BookingStatus.Confirmed, promoted!.Status);
    }

    [Theory]
    [InlineData("participant-1", false, false, true)]
    [InlineData("participant-2", false, false, false)]
    [InlineData("organiser-1", false, true, true)]
    [InlineData("organiser-2", false, true, false)]
    [InlineData("admin", true, false, true)]
    public async Task Cancel_RequiresBookingOwnerOrEventManager(
        string userId, bool isAdmin, bool isOrganiser, bool canCancel)
    {
        using var db = CreateDb();
        var ev = new EventItem
        {
            Title = "Booking permissions workshop",
            Category = "Workshop",
            Location = "Online",
            Capacity = 1,
            Status = EventStatus.Published,
            OrganiserId = "organiser-1"
        };
        db.Events.Add(ev);
        await db.SaveChangesAsync();

        var service = new BookingService(db);
        var (booking, _) = await service.RegisterAsync(ev.Id, "participant-1", "Participant", "participant@test.com");
        Assert.NotNull(booking);
        if (canCancel)
        {
            var (success, error) = await service.CancelAsync(booking.Id, userId, isAdmin, isOrganiser);
            Assert.True(success, error);
        }
        else
        {
            await Assert.ThrowsAsync<UnauthorizedAccessException>(
                () => service.CancelAsync(booking.Id, userId, isAdmin, isOrganiser));
        }

        Assert.Equal(canCancel ? BookingStatus.Cancelled : BookingStatus.Confirmed, Assert.Single(db.Bookings).Status);
    }
}
