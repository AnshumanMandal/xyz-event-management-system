using EventManagement.Application.DTOs;
using EventManagement.Application.Interfaces;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace EventManagement.Infrastructure.Services;

public class ReportService : IReportService
{
    private readonly AppDbContext _db;

    public ReportService(AppDbContext db) => _db = db;

    public async Task<DashboardReportDto> GetDashboardReportAsync()
    {
        var events = await _db.Events.Include(e => e.Bookings).ToListAsync();

        var breakdown = events.Select(e =>
        {
            var confirmed = e.Bookings.Count(b => b.Status == BookingStatus.Confirmed);
            var waitlisted = e.Bookings.Count(b => b.Status == BookingStatus.Waitlisted);
            var occupancy = e.Capacity == 0 ? 0 : Math.Round((double)confirmed / e.Capacity * 100, 1);

            return new EventAttendanceReportDto(
                e.Id, e.Title, e.Category, e.Capacity, confirmed, waitlisted, occupancy
            );
        }).OrderByDescending(x => x.Confirmed).ToList();

        var allBookings = events.SelectMany(e => e.Bookings).ToList();

        return new DashboardReportDto(
            events.Count,
            events.Count(e => e.Status == EventStatus.Published),
            allBookings.Count(b => b.Status == BookingStatus.Confirmed),
            allBookings.Count(b => b.Status == BookingStatus.Waitlisted),
            allBookings.Count(b => b.Status == BookingStatus.Cancelled),
            breakdown
        );
    }
}
