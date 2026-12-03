using System.Security.Claims;
using EventManagement.Application.DTOs;
using EventManagement.Application.Interfaces;
using EventManagement.Domain.Enums;
using EventManagement.Infrastructure.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace EventManagement.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class BookingsController : ControllerBase
{
    private readonly IBookingService _bookings;
    private readonly UserManager<ApplicationUser> _userManager;

    public BookingsController(IBookingService bookings, UserManager<ApplicationUser> userManager)
    {
        _bookings = bookings;
        _userManager = userManager;
    }

    [Authorize(Roles = UserRoles.Participant)]
    [HttpPost("{eventId:guid}")]
    public async Task<ActionResult<BookingResponse>> Register(Guid eventId)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user == null) return Unauthorized();

        var (booking, error) = await _bookings.RegisterAsync(eventId, user.Id, user.FullName, user.Email ?? "");
        if (error != null) return BadRequest(new { message = error });

        return Ok(booking);
    }

    [HttpDelete("{bookingId:guid}")]
    public async Task<IActionResult> Cancel(Guid bookingId)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        try
        {
            var (success, error) = await _bookings.CancelAsync(bookingId, userId,
                User.IsInRole(UserRoles.SuperAdmin), User.IsInRole(UserRoles.EventOrganiser));
            if (!success) return BadRequest(new { message = error });
            return NoContent();
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
    }

    [Authorize(Roles = UserRoles.Participant)]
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
