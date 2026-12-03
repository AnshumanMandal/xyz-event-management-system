using EventManagement.Domain.Enums;

namespace EventManagement.Application.DTOs;

public record NotificationResponse(
    Guid Id,
    string UserId,
    string Title,
    string Message,
    NotificationType Type,
    bool IsRead,
    DateTime CreatedAtUtc
);

public record SendReminderRequest(string? CustomMessage = null);

public record SendReminderResponse(int SentCount, string EventTitle);
