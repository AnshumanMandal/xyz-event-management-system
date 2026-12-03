using EventManagement.Domain.Entities;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Data;
using EventManagement.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace EventManagement.Tests;

public class ReportServiceTests
{
    private static AppDbContext CreateDb()
    {
        var opts = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(opts);
    }

    [Fact]
    public async Task ExportAttendanceCsvAsync_GeneratesExpectedCsvWithEscapingAndOccupancy()
    {
        using var db = CreateDb();
        var summit = new EventItem
        {
            Title = "Cloud, Azure & \"AI\" Summit",
            Description = "Enterprise architecture event",
            Category = "Conference",
            Location = "Bengaluru",
            StartDateUtc = DateTime.UtcNow.AddDays(10),
            EndDateUtc = DateTime.UtcNow.AddDays(10).AddHours(4),
            Capacity = 3,
            Status = EventStatus.Published,
            OrganiserId = "org-1",
            Bookings = new List<Booking>
            {
                new() { ParticipantId = "u1", ParticipantName = "A", ParticipantEmail = "a@test.com", Status = BookingStatus.Confirmed },
                new() { ParticipantId = "u2", ParticipantName = "B", ParticipantEmail = "b@test.com", Status = BookingStatus.Confirmed },
                new() { ParticipantId = "u3", ParticipantName = "C", ParticipantEmail = "c@test.com", Status = BookingStatus.Waitlisted },
                new() { ParticipantId = "u4", ParticipantName = "D", ParticipantEmail = "d@test.com", Status = BookingStatus.Cancelled }
            }
        };
        var workshop = new EventItem
        {
            Title = "Minimal APIs Workshop",
            Description = "Hands-on lab",
            Category = "Workshop",
            Location = "Online",
            StartDateUtc = DateTime.UtcNow.AddDays(15),
            EndDateUtc = DateTime.UtcNow.AddDays(15).AddHours(2),
            Capacity = 10,
            Status = EventStatus.Draft,
            OrganiserId = "org-1"
        };

        db.Events.AddRange(summit, workshop);
        await db.SaveChangesAsync();

        var service = new ReportService(db);
        var report = await service.GetDashboardReportAsync();
        var csv = await service.ExportAttendanceCsvAsync();

        Assert.Equal(2, report.TotalEvents);
        Assert.Equal(1, report.PublishedEvents);
        Assert.Equal(2, report.TotalConfirmedBookings);
        Assert.Equal(1, report.TotalWaitlistedBookings);
        Assert.Equal(1, report.TotalCancelledBookings);

        var lines = csv.Split('\n', StringSplitOptions.RemoveEmptyEntries);
        Assert.Equal(3, lines.Length);
        Assert.Equal("EventId,Title,Category,Capacity,Confirmed,Waitlisted,OccupancyPercent", lines[0]);
        Assert.Equal($"{summit.Id},\"Cloud, Azure & \"\"AI\"\" Summit\",Conference,3,2,1,66.7", lines[1]);
        Assert.Equal($"{workshop.Id},Minimal APIs Workshop,Workshop,10,0,0,0.0", lines[2]);
    }

    [Fact]
    public async Task ExportAttendanceCsvAsync_ReturnsHeaderOnlyWhenNoEventsExist()
    {
        using var db = CreateDb();
        var service = new ReportService(db);

        var csv = await service.ExportAttendanceCsvAsync();

        var lines = csv.Split('\n', StringSplitOptions.RemoveEmptyEntries);
        Assert.Single(lines);
        Assert.Equal("EventId,Title,Category,Capacity,Confirmed,Waitlisted,OccupancyPercent", lines[0]);
    }
}
