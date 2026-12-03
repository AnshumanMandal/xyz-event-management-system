using EventManagement.Domain.Entities;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Data;
using EventManagement.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace EventManagement.Tests;

public class NotificationServiceTests
{
    private static AppDbContext CreateDb()
    {
        var opts = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(opts);
    }

    [Fact]
    public async Task BookingLifecycle_CreatesConfirmationCancellationAndPromotionNotifications()
    {
        using var db = CreateDb();
        var ev = new EventItem
        {
            Title = ".NET 10 Summit",
            Category = "Conference",
            Location = "Bengaluru",
            StartDateUtc = DateTime.UtcNow.AddDays(5),
            EndDateUtc = DateTime.UtcNow.AddDays(5).AddHours(4),
            Capacity = 1,
            Status = EventStatus.Published,
            OrganiserId = "org-1"
        };
        db.Events.Add(ev);
        await db.SaveChangesAsync();

        var bookingService = new BookingService(db);
        var notificationService = new NotificationService(db);

        var first = await bookingService.RegisterAsync(ev.Id, "u1", "User 1", "u1@test.com");
        var second = await bookingService.RegisterAsync(ev.Id, "u2", "User 2", "u2@test.com");
        Assert.NotNull(first.Booking);
        Assert.NotNull(second.Booking);

        var u1NotesAfterBook = await notificationService.GetMyNotificationsAsync("u1");
        var u2NotesAfterBook = await notificationService.GetMyNotificationsAsync("u2");

        Assert.Single(u1NotesAfterBook);
        Assert.Equal(NotificationType.BookingConfirmation, u1NotesAfterBook[0].Type);
        Assert.Contains("confirmed", u1NotesAfterBook[0].Message, StringComparison.OrdinalIgnoreCase);

        Assert.Single(u2NotesAfterBook);
        Assert.Equal(NotificationType.BookingConfirmation, u2NotesAfterBook[0].Type);
        Assert.Contains("waitlist", u2NotesAfterBook[0].Message, StringComparison.OrdinalIgnoreCase);

        var cancel = await bookingService.CancelAsync(first.Booking!.Id, "u1", false);
        Assert.True(cancel.Success);

        var u1NotesAfterCancel = await notificationService.GetMyNotificationsAsync("u1");
        var u2NotesAfterPromote = await notificationService.GetMyNotificationsAsync("u2");

        Assert.Equal(2, u1NotesAfterCancel.Count);
        Assert.Contains(u1NotesAfterCancel, n => n.Type == NotificationType.CancellationAlert);

        Assert.Equal(2, u2NotesAfterPromote.Count);
        Assert.Contains(u2NotesAfterPromote, n => n.Type == NotificationType.WaitlistPromotion);
    }

    [Fact]
    public async Task MarkAsRead_AndSendEventReminder_EnforceOwnershipAndConfirmedTarget()
    {
        using var db = CreateDb();
        var ev = new EventItem
        {
            Title = "React + .NET Workshop",
            Category = "Workshop",
            Location = "Online",
            StartDateUtc = DateTime.UtcNow.AddDays(3),
            EndDateUtc = DateTime.UtcNow.AddDays(3).AddHours(2),
            Capacity = 1,
            Status = EventStatus.Published,
            OrganiserId = "org-1"
        };
        db.Events.Add(ev);
        await db.SaveChangesAsync();

        var bookingService = new BookingService(db);
        var notificationService = new NotificationService(db);

        await bookingService.RegisterAsync(ev.Id, "u1", "User 1", "u1@test.com");
        await bookingService.RegisterAsync(ev.Id, "u2", "User 2", "u2@test.com"); // waitlisted

        await Assert.ThrowsAsync<UnauthorizedAccessException>(
            () => notificationService.SendEventReminderAsync(ev.Id, "other-org", false));

        var (sentCount, title, error) = await notificationService.SendEventReminderAsync(
            ev.Id, "org-1", false, "Doors open 15 minutes early!");

        Assert.Null(error);
        Assert.Equal(ev.Title, title);
        Assert.Equal(1, sentCount);

        var u1Notes = await notificationService.GetMyNotificationsAsync("u1");
        var u2Notes = await notificationService.GetMyNotificationsAsync("u2");
        var reminder = Assert.Single(u1Notes, n => n.Type == NotificationType.EventReminder);
        Assert.Equal("Doors open 15 minutes early!", reminder.Message);
        Assert.DoesNotContain(u2Notes, n => n.Type == NotificationType.EventReminder);

        Assert.False(await notificationService.MarkAsReadAsync(reminder.Id, "u2"));
        Assert.True(await notificationService.MarkAsReadAsync(reminder.Id, "u1"));
        var refreshed = await notificationService.GetMyNotificationsAsync("u1");
        Assert.True(refreshed.Single(n => n.Id == reminder.Id).IsRead);
    }
}
