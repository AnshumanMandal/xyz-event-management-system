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
public class BookingsController : ControllerBase
{
    private readonly IBookingService _bookings;

    public BookingsController(IBookingService bookings) => _bookings = bookings;

    [HttpPost("{eventId:guid}")]
    public async Task<ActionResult<BookingResponse>> Register(Guid eventId)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var userName = User.FindFirstValue(ClaimTypes.Name) ?? "Participant";
        var userEmail = User.FindFirstValue(ClaimTypes.Email) ?? "";

        var (booking, error) = await _bookings.RegisterAsync(eventId, userId, userName, userEmail);
        if (error != null) return BadRequest(new { message = error });

        return Ok(booking);
    }

    [HttpDelete("{bookingId:guid}")]
    public async Task<IActionResult> Cancel(Guid bookingId)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var isPrivileged = User.IsInRole(UserRoles.SuperAdmin) || User.IsInRole(UserRoles.EventOrganiser);

        var (success, error) = await _bookings.CancelAsync(bookingId, userId, isPrivileged);
        if (!success) return BadRequest(new { message = error });

        return NoContent();
    }

    [HttpGet("my")]
    public async Task<ActionResult<List<BookingResponse>>> MyBookings()
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        return Ok(await _bookings.GetMyBookingsAsync(userId));
    }

    [Authorize(Roles = $"{UserRoles.SuperAdmin},{UserRoles.EventOrganiser}")]
    [HttpGet("event/{eventId:guid}")]
    public async Task<ActionResult<List<BookingResponse>>> EventBookings(Guid eventId)
    {
        return Ok(await _bookings.GetEventBookingsAsync(eventId));
    }
}
