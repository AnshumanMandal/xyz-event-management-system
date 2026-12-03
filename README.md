# XYZ Events Pvt Ltd | Event Management System

Wipro .NET COE Individual Capstone Project (Batch 2027).

XYZ Events is a full-stack event management application built with **.NET 10 LTS**, **ASP.NET Core 10 Web API**, and **Entity Framework Core 10**. It uses ASP.NET Core Identity and JWT bearer authentication, SQLite by default, and xUnit for automated tests.

## Run locally

Install the [.NET 10 SDK](https://dotnet.microsoft.com/en-us/download/dotnet/10.0), then run these commands from the repository root. The solution uses a stable .NET 10 SDK as configured in [global.json](global.json).

```bash
dotnet --version
dotnet restore EventManagementSystem.sln
dotnet run --project src/EventManagement.API
```

Use the address printed by the application.

| Path | What it opens |
| --- | --- |
| /login.html | Sign in or fill in a demo account |
| /register.html | Register as a Participant or request an EventOrganiser account (requires SuperAdmin approval) |
| /index.html | Dashboard, with a redirect to sign-in when authentication is required |
| /swagger | Interactive API documentation |
| /health | Application health endpoint |

On first run, the app creates the default SQLite database, seeds the demo accounts, and adds sample events. SQL Server is also supported through configuration.

### Demo accounts

The sign-in page has quick-fill buttons for these seeded accounts.

| Role | Email | Demo password |
| --- | --- | --- |
| SuperAdmin | admin@xyzevents.com | Admin@12345 |
| EventOrganiser | organiser@xyzevents.com | Organiser@12345 |
| Participant | participant@xyzevents.com | Participant@12345 |

## Role-based workspaces

| Role | Default tab | Other tabs | Permissions |
| --- | --- | --- | --- |
| Participant | Browse Events | My Bookings, My Profile | Filter and search published events, book seats or join the waitlist, and cancel own bookings. |
| EventOrganiser | Manage Events | Reports, My Profile | New EventOrganiser registrations require SuperAdmin approval before signing in. Once approved: create and manage own events, view participant lists, cancel bookings for events they own, and export attendance reports. |
| SuperAdmin | Reports | Manage Events, Users (Admin), My Profile | Approve or reject pending EventOrganiser accounts, manage all events and bookings, view participant lists, export attendance reports, and manage user roles. |

All three roles can update their display name and change their password in **My Profile**. Organisers and admins can create drafts, edit events, publish them, cancel them, and delete them within their permissions.

### Demo walkthrough

1. Sign in as **EventOrganiser**. Create a draft with a capacity of one, review the pre-filled dates, then publish it.
2. Sign in as **Participant**. Search for the event or filter by category, book the available seat, and open **My Bookings** to confirm the status.
3. Register a second Participant and book the same event to join the waitlist. Cancel the original booking to demonstrate automatic waitlist promotion.
4. Sign in as **SuperAdmin**. Open **Users (Admin)** to approve or reject pending **EventOrganiser** registrations (or update roles), open **Manage Events** to view participants, then download the attendance CSV from **Reports**.

## API reference

Swagger lists the request schemas and status codes. To try a protected endpoint, use the token returned by the login API with Swagger’s **Authorize** button.

| Area | Endpoints |
| --- | --- |
| Authentication and profile | POST /api/auth/register, POST /api/auth/login, GET /api/auth/me, PUT /api/auth/profile, POST /api/auth/change-password |
| User administration | GET /api/auth/users, POST /api/auth/users/{userId}/approve, POST /api/auth/users/{userId}/reject, PUT /api/auth/users/{userId}/role |
| Events | GET /api/events, GET /api/events/{id}, POST /api/events, PUT /api/events/{id}, POST /api/events/{id}/publish, POST /api/events/{id}/cancel, DELETE /api/events/{id} |
| Bookings | POST /api/bookings/{eventId}, GET /api/bookings/my, GET /api/bookings/event/{eventId}, DELETE /api/bookings/{bookingId} |
| Reports | GET /api/reports/dashboard, GET /api/reports/export |

## Clean Architecture

| Project | Responsibility |
| --- | --- |
| EventManagement.Domain | Event and booking entities, statuses, and role names |
| EventManagement.Application | Request and response DTOs and service interfaces |
| EventManagement.Infrastructure | EF Core data access, Identity, seed data, and service implementations |
| EventManagement.API | REST controllers, JWT authentication, Swagger, health endpoint, and static frontend |
| EventManagement.Tests | xUnit coverage for event validation, booking permissions, waitlist behavior, and CSV export |

## Build and test

```bash
dotnet build EventManagementSystem.sln --configuration Release
dotnet test EventManagementSystem.sln --configuration Release
```

## Deploy to Azure App Service

1. Create a Linux Azure App Service and select **.NET 10 (LTS)** as its runtime stack. Update the runtime stack on an existing app before deploying.
2. Set these application settings in Azure.

   | Setting | Value |
   | --- | --- |
   | Jwt__Key | A unique random signing key of at least 32 bytes |
   | DatabaseProvider | Sqlite for a demo or SqlServer for SQL Server or Azure SQL |
   | ConnectionStrings__DefaultConnection | A SQLite connection string pointing to a writable location, or the SQL Server connection string |

3. Download the App Service publish profile. In the GitHub repository’s Actions secrets, set **AZURE_WEBAPP_NAME** to the App Service name and **AZURE_WEBAPP_PUBLISH_PROFILE** to the downloaded profile contents.
4. Push to **main**. The [GitHub Actions workflow](.github/workflows/ci-cd.yml) restores, builds, and tests the solution with .NET 10. Successful pushes to **main** also publish and deploy the API and frontend.
5. Open the deployed sign-in page and check **/health** and **/swagger**.

Use the seeded credentials for controlled demos. Before exposing the app publicly, remove the shared demo credentials from both account seeding and sign-in quick-fill.
