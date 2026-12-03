using EventManagement.Application.DTOs;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Data;
using EventManagement.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace EventManagement.Tests;

public class EventServiceTests
{
    [Theory]
    [InlineData(-1)]
    [InlineData(0)]
    public async Task Create_RejectsEndAtOrBeforeStart(int endOffsetHours)
    {
        using var db = CreateDb();
        var start = DateTime.UtcNow.AddDays(1);
        var request = new CreateEventRequest("Demo workshop", "Build a demo.", "Workshop", "Online",
            start, start.AddHours(endOffsetHours), 20);

        var error = await Assert.ThrowsAsync<ArgumentException>(() => new EventService(db).CreateAsync(request, "org-1"));

        Assert.Equal("End date must be after start date.", error.Message);
        Assert.Empty(db.Events);
    }

    [Fact]
    public async Task Create_RejectsMissingStartDate()
    {
        using var db = CreateDb();
        var request = new CreateEventRequest("Demo workshop", "Build a demo.", "Workshop", "Online",
            default, DateTime.UtcNow.AddDays(1), 20);

        var error = await Assert.ThrowsAsync<ArgumentException>(() => new EventService(db).CreateAsync(request, "org-1"));

        Assert.Equal("Start and end dates are required.", error.Message);
        Assert.Empty(db.Events);
    }

    [Fact]
    public async Task Create_StoresDraftWithSuppliedDatesAndCapacity()
    {
        using var db = CreateDb();
        var start = DateTime.UtcNow.AddDays(1);
        var request = new CreateEventRequest("Demo workshop", "Build a demo.", "Workshop", "Online",
            start, start.AddHours(2), 20);

        var created = await new EventService(db).CreateAsync(request, "org-1");
        var saved = Assert.Single(db.Events);

        Assert.Equal(saved.Id, created.Id);
        Assert.Equal(EventStatus.Draft, created.Status);
        Assert.Equal(request.StartDateUtc, created.StartDateUtc);
        Assert.Equal(request.EndDateUtc, created.EndDateUtc);
        Assert.Equal(20, created.AvailableSeats);
        Assert.Equal("org-1", created.OrganiserId);
    }

    private static AppDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }
}
