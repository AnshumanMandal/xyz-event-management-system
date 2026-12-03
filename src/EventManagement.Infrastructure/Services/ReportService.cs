using System.Globalization;
using System.Text;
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

    /// <summary>
    /// Generates an RFC 4180 CSV report of event attendance and occupancy metrics.
    /// </summary>
    public async Task<string> ExportAttendanceCsvAsync()
    {
        var report = await GetDashboardReportAsync();
        var sb = new StringBuilder();
        sb.Append("EventId,Title,Category,Capacity,Confirmed,Waitlisted,OccupancyPercent\n");

        foreach (var item in report.EventBreakdown)
        {
            sb.Append(item.EventId).Append(',')
              .Append(EscapeCsv(item.Title)).Append(',')
              .Append(EscapeCsv(item.Category)).Append(',')
              .Append(item.Capacity.ToString(CultureInfo.InvariantCulture)).Append(',')
              .Append(item.Confirmed.ToString(CultureInfo.InvariantCulture)).Append(',')
              .Append(item.Waitlisted.ToString(CultureInfo.InvariantCulture)).Append(',')
              .Append(item.OccupancyPercent.ToString("0.0", CultureInfo.InvariantCulture)).Append('\n');
        }

        return sb.ToString();
    }

    private static string EscapeCsv(string? value)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        if (value.Contains(',') || value.Contains('"') || value.Contains('\n') || value.Contains('\r'))
            return $"\"{value.Replace("\"", "\"\"")}\"";
        return value;
    }
}
