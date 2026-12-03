using System.Text;
using EventManagement.Application.DTOs;
using EventManagement.Application.Interfaces;
using EventManagement.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace EventManagement.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = $"{UserRoles.SuperAdmin},{UserRoles.EventOrganiser}")]
public class ReportsController : ControllerBase
{
    private readonly IReportService _reports;

    public ReportsController(IReportService reports) => _reports = reports;

    [HttpGet("dashboard")]
    public async Task<ActionResult<DashboardReportDto>> Dashboard()
    {
        return Ok(await _reports.GetDashboardReportAsync());
    }

    [HttpGet("export")]
    [Produces("text/csv")]
    public async Task<IActionResult> Export()
    {
        var csv = await _reports.ExportAttendanceCsvAsync();
        var bytes = Encoding.UTF8.GetBytes(csv);
        var fileName = $"event-attendance-report-{DateTime.UtcNow:yyyyMMdd}.csv";
        return File(bytes, "text/csv; charset=utf-8", fileName);
    }
}
