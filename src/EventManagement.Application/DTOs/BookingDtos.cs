using EventManagement.Domain.Enums;

namespace EventManagement.Application.DTOs;

public record BookingResponse(
    Guid Id,
    Guid EventId,
    string EventTitle,
    DateTime EventStartDateUtc,
    string ParticipantId,
    string ParticipantName,
    string ParticipantEmail,
    BookingStatus Status,
    DateTime BookedAtUtc,
    DateTime? CancelledAtUtc
);

public record DashboardReportDto(
    int TotalEvents,
    int PublishedEvents,
    int TotalConfirmedBookings,
    int TotalWaitlistedBookings,
    int TotalCancelledBookings,
    List<EventAttendanceReportDto> EventBreakdown
);

public record EventAttendanceReportDto(
    Guid EventId,
    string Title,
    string Category,
    int Capacity,
    int Confirmed,
    int Waitlisted,
    double OccupancyPercent
);
