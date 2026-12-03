using EventManagement.Application.DTOs;
using EventManagement.Application.Interfaces;
using EventManagement.Domain.Entities;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace EventManagement.Infrastructure.Services;

public class NotificationService : INotificationService
{
    private readonly AppDbContext _db;

    public NotificationService(AppDbContext db) => _db = db;

    public async Task<List<NotificationResponse>> GetMyNotificationsAsync(string userId)
    {
        return await _db.Notifications
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.CreatedAtUtc)
            .Select(n => new NotificationResponse(
                n.Id, n.UserId, n.Title, n.Message, n.Type, n.IsRead, n.CreatedAtUtc))
            .ToListAsync();
    }

    public async Task<bool> MarkAsReadAsync(Guid notificationId, string userId)
    {
        var notification = await _db.Notifications
            .FirstOrDefaultAsync(n => n.Id == notificationId && n.UserId == userId);

        if (notification == null) return false;

        if (!notification.IsRead)
        {
            notification.IsRead = true;
            await _db.SaveChangesAsync();
        }

        return true;
    }

    public async Task<(int SentCount, string? EventTitle, string? Error)> SendEventReminderAsync(
        Guid eventId, string userId, bool isAdmin, string? customMessage = null)
    {
        var ev = await _db.Events.Include(e => e.Bookings).FirstOrDefaultAsync(e => e.Id == eventId);
        if (ev == null) return (0, null, "Event not found.");
        if (!isAdmin && ev.OrganiserId != userId)
            throw new UnauthorizedAccessException("Not event owner.");

        var confirmedUsers = ev.Bookings
            .Where(b => b.Status == BookingStatus.Confirmed)
            .Select(b => b.ParticipantId)
            .Distinct()
            .ToList();

        if (confirmedUsers.Count == 0)
            return (0, ev.Title, null);

        var body = string.IsNullOrWhiteSpace(customMessage)
            ? $"Reminder: '{ev.Title}' at {ev.Location} starts on {ev.StartDateUtc:MMM dd, yyyy HH:mm} UTC."
            : customMessage.Trim();

        foreach (var participantId in confirmedUsers)
        {
            _db.Notifications.Add(new Notification
            {
                UserId = participantId,
                Type = NotificationType.EventReminder,
                Title = $"Reminder: {ev.Title}",
                Message = body
            });
        }

        await _db.SaveChangesAsync();
        return (confirmedUsers.Count, ev.Title, null);
    }
}
