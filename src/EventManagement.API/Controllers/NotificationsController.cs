using System.Security.Claims;
using EventManagement.Application.DTOs;
using EventManagement.Application.Interfaces;
using EventManagement.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace EventManagement.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class NotificationsController : ControllerBase
{
    private readonly INotificationService _notifications;

    public NotificationsController(INotificationService notifications) => _notifications = notifications;

    [HttpGet("my")]
    public async Task<ActionResult<List<NotificationResponse>>> GetMyNotifications()
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        return Ok(await _notifications.GetMyNotificationsAsync(userId));
    }

    [HttpPut("{id:guid}/read")]
    public async Task<IActionResult> MarkAsRead(Guid id)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        return await _notifications.MarkAsReadAsync(id, userId) ? NoContent() : NotFound();
    }

    [Authorize(Roles = $"{UserRoles.SuperAdmin},{UserRoles.EventOrganiser}")]
    [HttpPost("event/{eventId:guid}/remind")]
    public async Task<ActionResult<SendReminderResponse>> SendEventReminder(
        Guid eventId,
        [FromBody] SendReminderRequest? request = null)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var isAdmin = User.IsInRole(UserRoles.SuperAdmin);
        try
        {
            var (sentCount, eventTitle, error) = await _notifications.SendEventReminderAsync(
                eventId, userId, isAdmin, request?.CustomMessage);
            if (error != null) return NotFound(new { message = error });
            return Ok(new SendReminderResponse(sentCount, eventTitle!));
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
    }
}
