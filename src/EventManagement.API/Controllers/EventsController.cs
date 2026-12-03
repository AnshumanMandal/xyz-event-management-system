using System.Security.Claims;
using EventManagement.Application.DTOs;
using EventManagement.Application.Interfaces;
using EventManagement.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace EventManagement.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class EventsController : ControllerBase
{
    private readonly IEventService _events;

    public EventsController(IEventService events) => _events = events;

    [HttpGet]
    public async Task<ActionResult<List<EventResponse>>> GetAll([FromQuery] string? category, [FromQuery] string? search, [FromQuery] bool includeAll = false)
    {
        var isPrivileged = User.IsInRole(UserRoles.SuperAdmin) || User.IsInRole(UserRoles.EventOrganiser);
        var publishedOnly = !(includeAll && isPrivileged);
        return Ok(await _events.GetEventsAsync(publishedOnly, category, search));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<EventResponse>> GetById(Guid id)
    {
        var ev = await _events.GetByIdAsync(id);
        return ev == null ? NotFound() : Ok(ev);
    }

    [Authorize(Roles = $"{UserRoles.SuperAdmin},{UserRoles.EventOrganiser}")]
    [HttpPost]
    public async Task<ActionResult<EventResponse>> Create(CreateEventRequest request)
    {
        try
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var created = await _events.CreateAsync(request, userId);
            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [Authorize(Roles = $"{UserRoles.SuperAdmin},{UserRoles.EventOrganiser}")]
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<EventResponse>> Update(Guid id, UpdateEventRequest request)
    {
        try
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var isAdmin = User.IsInRole(UserRoles.SuperAdmin);
            var updated = await _events.UpdateAsync(id, request, userId, isAdmin);
            return updated == null ? NotFound() : Ok(updated);
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [Authorize(Roles = $"{UserRoles.SuperAdmin},{UserRoles.EventOrganiser}")]
    [HttpPost("{id:guid}/publish")]
    public async Task<IActionResult> Publish(Guid id)
    {
        try
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var isAdmin = User.IsInRole(UserRoles.SuperAdmin);
            return await _events.PublishAsync(id, userId, isAdmin) ? NoContent() : NotFound();
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
    }

    [Authorize(Roles = $"{UserRoles.SuperAdmin},{UserRoles.EventOrganiser}")]
    [HttpPost("{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid id)
    {
        try
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var isAdmin = User.IsInRole(UserRoles.SuperAdmin);
            return await _events.CancelEventAsync(id, userId, isAdmin) ? NoContent() : NotFound();
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
    }

    [Authorize(Roles = $"{UserRoles.SuperAdmin},{UserRoles.EventOrganiser}")]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        try
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var isAdmin = User.IsInRole(UserRoles.SuperAdmin);
            return await _events.DeleteAsync(id, userId, isAdmin) ? NoContent() : NotFound();
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
    }
}
