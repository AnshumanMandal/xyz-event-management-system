# XYZ Events Pvt Ltd — Event Management System

Wipro .NET COE Individual Capstone Project (Batch 2027).

## Overview
A full-stack, role-based Event Management System built with **.NET 10 LTS**, **ASP.NET Core 10 Web API**, **Entity Framework Core 10**, **ASP.NET Identity + JWT**, **xUnit**, **GitHub Actions**, and **Microsoft Azure App Service**.

## Architecture (Clean Architecture)
- `src/EventManagement.Domain`: Core entities (`EventItem`, `Booking`) and enums (`UserRoles`, `EventStatus`, `BookingStatus`).
- `src/EventManagement.Application`: DTOs and service interfaces (`IEventService`, `IBookingService`, `IReportService`).
- `src/EventManagement.Infrastructure`: EF Core `AppDbContext`, ASP.NET Identity, `DbSeeder`, and service implementations.
- `src/EventManagement.API`: REST controllers, JWT authentication, Swagger UI, `/health` endpoint, and static SPA frontend (`wwwroot/index.html`).
- `tests/EventManagement.Tests`: xUnit tests verifying duplicate booking prevention, capacity enforcement, waitlist queuing, and automatic waitlist promotion.

## Security & Roles
- **SuperAdmin**: Manage users & roles, full event CRUD, view reports.
- **EventOrganiser**: Create, edit, publish, cancel, and delete own events; view attendance reports.
- **Participant**: Register, login, browse published events, book seats or join waitlist, cancel bookings, view booking history.
- Public self-registration blocks `SuperAdmin` assignment. Secrets are injected via Azure App Settings / environment variables.

## Run Locally

Install the [.NET 10 SDK](https://dotnet.microsoft.com/en-us/download/dotnet/10.0).

```bash
dotnet restore EventManagementSystem.sln
dotnet test EventManagementSystem.sln
dotnet run --project src/EventManagement.API
```
Open `https://localhost:5001` (or the printed HTTP URL) for the web app and `/swagger` for API documentation.

### Default Seeded Accounts
- **SuperAdmin**: `admin@xyzevents.com` / `Admin@12345`
- **EventOrganiser**: `organiser@xyzevents.com` / `Organiser@12345`
- **Participant**: `participant@xyzevents.com` / `Participant@12345`

## Deploy to Azure App Service (Free Tier F1)
1. Create a Linux **Azure App Service** on the Free F1 plan and select **.NET 10 (LTS)** as its runtime stack. Update an existing App Service to the same stack before deploying.
2. In **Settings → Environment variables**, add:
   - `Jwt__Key`: `<strong-32+-char-random-secret>`
   - `DatabaseProvider`: `SqlServer` (if using Azure SQL) or `Sqlite` (zero-cost demo)
   - `ConnectionStrings__DefaultConnection`: `<your-connection-string>`
3. Download the **Publish Profile** from Azure App Service.
4. In your GitHub repo **Settings → Secrets and variables → Actions**, add:
   - `AZURE_WEBAPP_NAME`: your App Service name
   - `AZURE_WEBAPP_PUBLISH_PROFILE`: contents of the downloaded `.PublishSettings` file
5. Push to `main` — GitHub Actions builds, tests, and deploys automatically.
