using EventManagement.Application.DTOs;
using EventManagement.Application.Interfaces;
using EventManagement.Domain.Entities;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace EventManagement.Infrastructure.Services;

public class EventService : IEventService
{
    private readonly AppDbContext _db;

    public EventService(AppDbContext db) => _db = db;

    public async Task<List<EventResponse>> GetEventsAsync(bool publishedOnly, string? category = null, string? search = null)
    {
        var query = _db.Events.Include(e => e.Bookings).AsQueryable();

        if (publishedOnly)
            query = query.Where(e => e.Status == EventStatus.Published);

        if (!string.IsNullOrWhiteSpace(category))
            query = query.Where(e => e.Category.ToLower() == category.ToLower());

        if (!string.IsNullOrWhiteSpace(search))
            query = query.Where(e => e.Title.ToLower().Contains(search.ToLower()) ||
                                     e.Location.ToLower().Contains(search.ToLower()));

        var list = await query.OrderBy(e => e.StartDateUtc).ToListAsync();
        return list.Select(MapToResponse).ToList();
    }

    public async Task<EventResponse?> GetByIdAsync(Guid id)
    {
        var ev = await _db.Events.Include(e => e.Bookings).FirstOrDefaultAsync(e => e.Id == id);
        return ev == null ? null : MapToResponse(ev);
    }

    public async Task<EventResponse> CreateAsync(CreateEventRequest request, string organiserId)
    {
        ValidateDates(request.StartDateUtc, request.EndDateUtc);

        var ev = new EventItem
        {
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            Category = request.Category.Trim(),
            Location = request.Location.Trim(),
            StartDateUtc = request.StartDateUtc,
            EndDateUtc = request.EndDateUtc,
            Capacity = request.Capacity,
            OrganiserId = organiserId,
            Status = EventStatus.Draft
        };

        _db.Events.Add(ev);
        await _db.SaveChangesAsync();
        return MapToResponse(ev);
    }

    public async Task<EventResponse?> UpdateAsync(Guid id, UpdateEventRequest request, string userId, bool isAdmin)
    {
        var ev = await _db.Events.Include(e => e.Bookings).FirstOrDefaultAsync(e => e.Id == id);
        if (ev == null) return null;
        if (!isAdmin && ev.OrganiserId != userId) throw new UnauthorizedAccessException("Not event owner.");
        ValidateDates(request.StartDateUtc, request.EndDateUtc);

        ev.Title = request.Title.Trim();
        ev.Description = request.Description.Trim();
        ev.Category = request.Category.Trim();
        ev.Location = request.Location.Trim();
        ev.StartDateUtc = request.StartDateUtc;
        ev.EndDateUtc = request.EndDateUtc;
        ev.Capacity = request.Capacity;

        await _db.SaveChangesAsync();
        return MapToResponse(ev);
    }

    public async Task<bool> PublishAsync(Guid id, string userId, bool isAdmin)
    {
        var ev = await _db.Events.FindAsync(id);
        if (ev == null) return false;
        if (!isAdmin && ev.OrganiserId != userId) throw new UnauthorizedAccessException("Not event owner.");

        ev.Status = EventStatus.Published;
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> CancelEventAsync(Guid id, string userId, bool isAdmin)
    {
        var ev = await _db.Events.FindAsync(id);
        if (ev == null) return false;
        if (!isAdmin && ev.OrganiserId != userId) throw new UnauthorizedAccessException("Not event owner.");

        ev.Status = EventStatus.Cancelled;
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> DeleteAsync(Guid id, string userId, bool isAdmin)
    {
        var ev = await _db.Events.FindAsync(id);
        if (ev == null) return false;
        if (!isAdmin && ev.OrganiserId != userId) throw new UnauthorizedAccessException("Not event owner.");

        _db.Events.Remove(ev);
        await _db.SaveChangesAsync();
        return true;
    }

    private static void ValidateDates(DateTime start, DateTime end)
    {
        if (start == default || end == default)
            throw new ArgumentException("Start and end dates are required.");
        if (end <= start)
            throw new ArgumentException("End date must be after start date.");
    }

    private static EventResponse MapToResponse(EventItem ev)
    {
        var confirmed = ev.Bookings.Count(b => b.Status == BookingStatus.Confirmed);
        var waitlisted = ev.Bookings.Count(b => b.Status == BookingStatus.Waitlisted);
        return new EventResponse(
            ev.Id,
            ev.Title,
            ev.Description,
            ev.Category,
            ev.Location,
            ev.StartDateUtc,
            ev.EndDateUtc,
            ev.Capacity,
            confirmed,
            waitlisted,
            Math.Max(0, ev.Capacity - confirmed),
            ev.Status,
            ev.OrganiserId
        );
    }
}
