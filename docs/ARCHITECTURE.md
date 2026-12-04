# Architecture & Design — XYZ Events Management System

## 1. Clean Architecture Overview

The backend follows **Clean Architecture** on **.NET 10 LTS**, separating domain rules from application contracts, infrastructure persistence, and HTTP delivery:

| Layer | Project | Responsibilities |
| --- | --- | --- |
| Domain | `src/EventManagement.Domain` | Core entities (`EventItem`, `Booking`, `Notification`) and enums (`UserRoles`, `EventStatus`, `BookingStatus`, `NotificationType`) with zero external dependencies. |
| Application | `src/EventManagement.Application` | Request/response DTOs (`AuthDtos`, `EventDtos`, `BookingDtos`, `NotificationDtos`) and service interfaces (`IEventService`, `IBookingService`, `IReportService`, `INotificationService`). |
| Infrastructure | `src/EventManagement.Infrastructure` | `AppDbContext` (EF Core 10 + ASP.NET Identity), `ApplicationUser` (including `IsApproved`), `DbSeeder`, and service implementations (`EventService`, `BookingService`, `ReportService`, `NotificationService`). |
| API & SPA Host | `src/EventManagement.API` | REST controllers, JWT Bearer auth, Swagger/OpenAPI, `/health` probe, static hosting of the React SPA in `wwwroot/`, and `MapFallbackToFile("index.html")` for client-side routes. |
| Tests | `tests/EventManagement.Tests` | xUnit tests with EF Core InMemory validating event rules, booking capacity/waitlist/promotion, CSV reports, notifications, and SuperAdmin organiser approval. |

```mermaid
flowchart LR
  UI["React 19 + Vite SPA (/frontend -> wwwroot)"] --> API["ASP.NET Core 10 Web API"]
  API --> APP["Application (DTOs + Interfaces)"]
  API --> INFRA["Infrastructure (EF Core + Identity + Services)"]
  INFRA --> APP
  INFRA --> DOM["Domain (Entities + Enums)"]
  APP --> DOM
```

## 2. React (Vite) + .NET 10 Integration

- **Development**: Vite dev server (`http://localhost:5173`) proxies `/api` and `/health` requests to the ASP.NET Core API (`http://localhost:5000`).
- **Production / Docker / Azure**: `npm run build` outputs bundled assets directly to `src/EventManagement.API/wwwroot` (`emptyOutDir: true`). `Program.cs` calls `UseDefaultFiles()`, `UseStaticFiles()`, `MapControllers()`, `MapHealthChecks("/health")`, and `MapFallbackToFile("index.html")` so deep links (`/login`, `/register`, `/`) work on browser refresh.

## 3. Domain Model

- **`ApplicationUser`** (`IdentityUser`): `FullName`, `IsApproved` (defaults to `true`; `false` on self-registered `EventOrganiser` until approved by `SuperAdmin`).
- **`EventItem`**: `Id`, `Title`, `Description`, `Category`, `Location`, `StartDateUtc`, `EndDateUtc`, `Capacity`, `Status` (`Draft`, `Published`, `Cancelled`, `Completed`), `OrganiserId`, `CreatedAtUtc`, `Bookings`.
- **`Booking`**: `Id`, `EventId`, `ParticipantId`, `ParticipantEmail`, `ParticipantName`, `Status` (`Confirmed`, `Waitlisted`, `Cancelled`), `BookedAtUtc`, `CancelledAtUtc`.
- **`Notification`**: `Id`, `UserId`, `Title`, `Message`, `Type` (`BookingConfirmation`, `WaitlistPromotion`, `CancellationAlert`, `EventReminder`), `IsRead`, `CreatedAtUtc`.

## 4. JWT + ASP.NET Identity RBAC Matrix

| Capability | Participant | EventOrganiser (Approved) | SuperAdmin |
| --- | --- | --- | --- |
| Self-register | Immediate | Pending SuperAdmin approval | Blocked publicly |
| Browse published events | Yes | Via Manage Events | Via Manage Events |
| Book / join waitlist / cancel own booking | Yes | No | Cancel any booking |
| Create / edit / publish / cancel / delete events | No | Own events | All events |
| View event participants & send reminders | No | Own events | All events |
| View dashboard reports & download CSV | No | Yes | Yes |
| Approve/reject pending organisers & change roles | No | No | Yes |
| View & mark own notifications as read | Yes | Yes | Yes |
| Update profile name & change password | Yes | Yes | Yes |

## 5. Booking, Waitlist & Notification Flow

```mermaid
sequenceDiagram
  participant P1 as Participant 1
  participant P2 as Participant 2
  participant API as BookingService
  participant DB as AppDbContext

  P1->>API: POST /api/bookings/{eventId} (cap = 1)
  API->>DB: Save Booking (Confirmed) + Notification (BookingConfirmation)
  P2->>API: POST /api/bookings/{eventId}
  API->>DB: Save Booking (Waitlisted) + Notification (BookingConfirmation: Waitlist)
  P1->>API: DELETE /api/bookings/{id}
  API->>DB: Mark P1 Cancelled + Notification (CancellationAlert)
  API->>DB: Promote P2 Waitlisted -> Confirmed + Notification (WaitlistPromotion)
```

## 6. CI/CD & Docker Design

- **`pr-ci.yml`** (PRs to `main` / `develop`): Builds React SPA, restores/builds .NET 10 solution in Release mode, runs xUnit tests with `XPlat Code Coverage`, uploads coverage artifact, and verifies `docker build`.
- **`ci-cd.yml`** (Push to `main`): Builds React SPA, runs .NET 10 Release build + xUnit tests + coverage upload, publishes API artifact, validates `docker build`, and deploys to Azure App Service via `azure/webapps-deploy@v3`.
- **Docker**: Multi-stage `Dockerfile` (`node:20-alpine` → `mcr.microsoft.com/dotnet/sdk:10.0` → `mcr.microsoft.com/dotnet/aspnet:10.0`) exposing port `8080` with persistent SQLite volume in `docker-compose.yml`.

## 7. Azure App Service Deployment & Screenshots

- **Live Web App**: https://xyzevents-anshuman-2027-a6hgc0cvawa0b3dn.centralindia-01.azurewebsites.net/
- **Health Endpoint**: https://xyzevents-anshuman-2027-a6hgc0cvawa0b3dn.centralindia-01.azurewebsites.net/health
- **Swagger UI**: https://xyzevents-anshuman-2027-a6hgc0cvawa0b3dn.centralindia-01.azurewebsites.net/swagger

1. Provision a Linux Azure App Service running **.NET 10 (LTS)** (Free F1 or higher).
2. Configure Application Settings: `Jwt__Key`, `DatabaseProvider` (`Sqlite` or `SqlServer`), `ConnectionStrings__DefaultConnection`.
3. Add `AZURE_WEBAPP_NAME` and `AZURE_WEBAPP_PUBLISH_PROFILE` in GitHub repository Actions secrets and push to `main`.

### Evaluation Screenshot Placeholders
- `docs/screenshots/login-and-role-dashboard.png` — React login page & role-based workspace view
- `docs/screenshots/notifications-and-waitlist.png` — Unread notifications badge & waitlist promotion alert
- `docs/screenshots/reports-csv-export.png` — Attendance report dashboard & CSV export
- `docs/screenshots/azure-app-service-health.png` — Deployed Azure App Service `/health` and `/swagger`
