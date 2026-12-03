using EventManagement.Application.DTOs;
using EventManagement.Application.Interfaces;
using EventManagement.Domain.Entities;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace EventManagement.Infrastructure.Services;

public class BookingService : IBookingService
{
    private readonly AppDbContext _db;

    public BookingService(AppDbContext db) => _db = db;

    public async Task<(BookingResponse? Booking, string? Error)> RegisterAsync(
        Guid eventId, string userId, string userName, string userEmail)
    {
        var ev = await _db.Events.Include(e => e.Bookings).FirstOrDefaultAsync(e => e.Id == eventId);
        if (ev == null) return (null, "Event not found.");
        if (ev.Status != EventStatus.Published) return (null, "Event is not open for registration.");

        var existingActive = ev.Bookings.Any(b =>
            b.ParticipantId == userId && b.Status != BookingStatus.Cancelled);

        if (existingActive)
            return (null, "You are already registered for this event.");

        var confirmedCount = ev.Bookings.Count(b => b.Status == BookingStatus.Confirmed);
        var status = confirmedCount < ev.Capacity ? BookingStatus.Confirmed : BookingStatus.Waitlisted;

        var booking = new Booking
        {
            EventId = eventId,
            ParticipantId = userId,
            ParticipantName = userName,
            ParticipantEmail = userEmail,
            Status = status,
            BookedAtUtc = DateTime.UtcNow
        };

        _db.Bookings.Add(booking);
        _db.Notifications.Add(new Notification
        {
            UserId = userId,
            Type = NotificationType.BookingConfirmation,
            Title = status == BookingStatus.Confirmed ? "Booking Confirmed" : "Added to Waitlist",
            Message = status == BookingStatus.Confirmed
                ? $"Your seat for '{ev.Title}' is confirmed."
                : $"'{ev.Title}' is currently full. You have been added to the waitlist."
        });
        await _db.SaveChangesAsync();

        return (MapToResponse(booking, ev), null);
    }

    public async Task<(bool Success, string? Error)> CancelAsync(Guid bookingId, string userId, bool isAdmin, bool isOrganiser = false)
    {
        var booking = await _db.Bookings.Include(b => b.Event).FirstOrDefaultAsync(b => b.Id == bookingId);
        if (booking == null) return (false, "Booking not found.");
        var ownsBookingOrEvent = isOrganiser
            ? booking.Event?.OrganiserId == userId
            : booking.ParticipantId == userId;
        if (!isAdmin && !ownsBookingOrEvent)
            throw new UnauthorizedAccessException("You are not authorized to cancel this booking.");
        if (booking.Status == BookingStatus.Cancelled)
            return (false, "Booking is already cancelled.");

        var wasConfirmed = booking.Status == BookingStatus.Confirmed;
        var eventTitle = booking.Event?.Title ?? "Event";
        booking.Status = BookingStatus.Cancelled;
        booking.CancelledAtUtc = DateTime.UtcNow;

        _db.Notifications.Add(new Notification
        {
            UserId = booking.ParticipantId,
            Type = NotificationType.CancellationAlert,
            Title = "Booking Cancelled",
            Message = $"Your booking for '{eventTitle}' has been cancelled."
        });

        // Auto-promote oldest waitlisted participant when a confirmed seat opens
        if (wasConfirmed)
        {
            var nextWaitlisted = await _db.Bookings
                .Where(b => b.EventId == booking.EventId && b.Status == BookingStatus.Waitlisted)
                .OrderBy(b => b.BookedAtUtc)
                .FirstOrDefaultAsync();

            if (nextWaitlisted != null)
            {
                nextWaitlisted.Status = BookingStatus.Confirmed;
                _db.Notifications.Add(new Notification
                {
                    UserId = nextWaitlisted.ParticipantId,
                    Type = NotificationType.WaitlistPromotion,
                    Title = "Waitlist Promoted!",
                    Message = $"A seat opened up! Your booking for '{eventTitle}' is now confirmed."
                });
            }
        }

        await _db.SaveChangesAsync();
        return (true, null);
    }

    public async Task<List<BookingResponse>> GetMyBookingsAsync(string userId)
    {
        var list = await _db.Bookings
            .Include(b => b.Event)
            .Where(b => b.ParticipantId == userId)
            .OrderByDescending(b => b.BookedAtUtc)
            .ToListAsync();

        return list.Select(b => MapToResponse(b, b.Event!)).ToList();
    }

    public async Task<List<BookingResponse>> GetEventBookingsAsync(Guid eventId)
    {
        var list = await _db.Bookings
            .Include(b => b.Event)
            .Where(b => b.EventId == eventId)
            .OrderBy(b => b.BookedAtUtc)
            .ToListAsync();

        return list.Select(b => MapToResponse(b, b.Event!)).ToList();
    }

    private static BookingResponse MapToResponse(Booking b, EventItem ev) =>
        new(
            b.Id,
            b.EventId,
            ev.Title,
            ev.StartDateUtc,
            b.ParticipantId,
            b.ParticipantName,
            b.ParticipantEmail,
            b.Status,
            b.BookedAtUtc,
            b.CancelledAtUtc
        );
}
