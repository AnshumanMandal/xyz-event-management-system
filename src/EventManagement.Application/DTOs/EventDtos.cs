using System.ComponentModel.DataAnnotations;
using EventManagement.Domain.Enums;

namespace EventManagement.Application.DTOs;

public record CreateEventRequest(
    [Required, MinLength(3), MaxLength(150)] string Title,
    [Required, MaxLength(2000)] string Description,
    [Required, MaxLength(80)] string Category,
    [Required, MaxLength(200)] string Location,
    [Required] DateTime StartDateUtc,
    [Required] DateTime EndDateUtc,
    [Range(1, 100000)] int Capacity
);

public record UpdateEventRequest(
    [Required, MinLength(3), MaxLength(150)] string Title,
    [Required, MaxLength(2000)] string Description,
    [Required, MaxLength(80)] string Category,
    [Required, MaxLength(200)] string Location,
    [Required] DateTime StartDateUtc,
    [Required] DateTime EndDateUtc,
    [Range(1, 100000)] int Capacity
);

public record EventResponse(
    Guid Id,
    string Title,
    string Description,
    string Category,
    string Location,
    DateTime StartDateUtc,
    DateTime EndDateUtc,
    int Capacity,
    int ConfirmedCount,
    int WaitlistedCount,
    int AvailableSeats,
    EventStatus Status,
    string OrganiserId
);
