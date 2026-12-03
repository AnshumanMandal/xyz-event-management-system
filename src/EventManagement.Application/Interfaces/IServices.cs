using EventManagement.Application.DTOs;

namespace EventManagement.Application.Interfaces;

public interface IEventService
{
    Task<List<EventResponse>> GetEventsAsync(bool publishedOnly, string? category = null, string? search = null);
    Task<EventResponse?> GetByIdAsync(Guid id);
    Task<EventResponse> CreateAsync(CreateEventRequest request, string organiserId);
    Task<EventResponse?> UpdateAsync(Guid id, UpdateEventRequest request, string userId, bool isAdmin);
    Task<bool> PublishAsync(Guid id, string userId, bool isAdmin);
    Task<bool> CancelEventAsync(Guid id, string userId, bool isAdmin);
    Task<bool> DeleteAsync(Guid id, string userId, bool isAdmin);
}

public interface IBookingService
{
    Task<(BookingResponse? Booking, string? Error)> RegisterAsync(Guid eventId, string userId, string userName, string userEmail);
    Task<(bool Success, string? Error)> CancelAsync(Guid bookingId, string userId, bool isAdmin, bool isOrganiser = false);
    Task<List<BookingResponse>> GetMyBookingsAsync(string userId);
    Task<List<BookingResponse>> GetEventBookingsAsync(Guid eventId);
}

public interface IReportService
{
    Task<DashboardReportDto> GetDashboardReportAsync();
    Task<string> ExportAttendanceCsvAsync();
}

public interface INotificationService
{
    Task<List<NotificationResponse>> GetMyNotificationsAsync(string userId);
    Task<bool> MarkAsReadAsync(Guid notificationId, string userId);
    Task<(int SentCount, string? EventTitle, string? Error)> SendEventReminderAsync(
        Guid eventId, string userId, bool isAdmin, string? customMessage = null);
}
