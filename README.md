# XYZ Events Pvt Ltd — Event Management System

Wipro .NET COE Individual Capstone Project (Batch 2027).

**Live Deployment (Azure App Service):**
- **Web App**: https://xyzevents-anshuman-2027-a6hgc0cvawa0b3dn.centralindia-01.azurewebsites.net/
- **Health Check**: https://xyzevents-anshuman-2027-a6hgc0cvawa0b3dn.centralindia-01.azurewebsites.net/health
- **Swagger API Docs**: https://xyzevents-anshuman-2027-a6hgc0cvawa0b3dn.centralindia-01.azurewebsites.net/swagger

A full-stack, role-based Event Management System built with **.NET 10 LTS (ASP.NET Core Web API + Clean Architecture)**, **React 19 + Vite SPA**, **Entity Framework Core 10**, **ASP.NET Identity + JWT**, **Docker**, **GitHub Actions CI/CD**, and **Microsoft Azure App Service**.

## Tech Stack

- **Backend**: .NET 10 LTS, ASP.NET Core Web API, EF Core 10 (SQLite / SQL Server), ASP.NET Identity, JWT Bearer Authentication, Swagger / OpenAPI, `/health` checks.
- **Frontend**: React 19, React Router DOM 7, Vite 6 (built directly into `src/EventManagement.API/wwwroot`).
- **Testing**: xUnit + EF Core InMemory (`tests/EventManagement.Tests`) + XPlat Code Coverage in CI.
- **DevOps**: Multi-stage `Dockerfile`, `docker-compose.yml`, GitHub Actions (`pr-ci.yml` & `ci-cd.yml`), Azure App Service.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for architecture diagrams, domain model, RBAC matrix, and CI/CD details.

## Local Setup (Backend + React Frontend)

### Prerequisites
- [.NET 10 SDK](https://dotnet.microsoft.com/en-us/download/dotnet/10.0) (configured in [global.json](global.json))
- [Node.js 20+](https://nodejs.org/)

### 1. Build React Frontend
```bash
cd frontend
npm install
npm run build
cd ..
```
`npm run build` outputs the compiled SPA directly into `src/EventManagement.API/wwwroot`.

For hot-reloading UI development against a running API (`http://localhost:5000`):
```bash
cd frontend
npm run dev
```

### 2. Run Backend API & Tests
```bash
dotnet restore EventManagementSystem.sln
dotnet build EventManagementSystem.sln --configuration Release
dotnet test EventManagementSystem.sln --configuration Release
dotnet run --project src/EventManagement.API --urls http://localhost:5000
```

| Path | Description |
| --- | --- |
| `/login` | Sign in with email/password (eye toggle) or demo quick-fill buttons |
| `/register` | Register as `Participant` or request `EventOrganiser` (requires SuperAdmin approval) |
| `/` | Protected role-based React dashboard |
| `/swagger` | Interactive Swagger / OpenAPI documentation |
| `/health` | Health check (`200 OK` / `Healthy`) |

## Docker Setup

Run the full-stack application (React SPA + .NET 10 API) in one command:
```bash
docker compose up --build
```
The container exposes port `8080`:
- App: `http://localhost:8080`
- Health: `http://localhost:8080/health`
- Swagger: `http://localhost:8080/swagger`

## Seeded Demo Accounts

| Role | Email | Password |
| --- | --- | --- |
| SuperAdmin | `admin@xyzevents.com` | `Admin@12345` |
| EventOrganiser | `organiser@xyzevents.com` | `Organiser@12345` |
| Participant | `participant@xyzevents.com` | `Participant@12345` |

## Role-Based Workspaces

- **Participant**: Browse Events (default, search + category filter), My Bookings (register/waitlist/cancel), Notifications (unread badge + mark as read), My Profile (update name, change password).
- **EventOrganiser** *(self-registered accounts require SuperAdmin approval before signing in)*: Manage Events (default, Create/Edit/Publish/Cancel/Delete, View Participants, Send Event Reminders), Reports (+ CSV export), Notifications, My Profile.
- **SuperAdmin**: Reports (default + CSV export), Manage Events, Users (Admin) (approve/reject pending EventOrganisers & change roles), Notifications, My Profile.

## API Endpoints

| Area | Endpoints |
| --- | --- |
| Authentication & Profile | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile`, `POST /api/auth/change-password` |
| User Administration (`SuperAdmin`) | `GET /api/auth/users`, `POST /api/auth/users/{userId}/approve`, `POST /api/auth/users/{userId}/reject`, `PUT /api/auth/users/{userId}/role` |
| Events | `GET /api/events`, `GET /api/events/{id}`, `POST /api/events`, `PUT /api/events/{id}`, `POST /api/events/{id}/publish`, `POST /api/events/{id}/cancel`, `DELETE /api/events/{id}` |
| Bookings | `POST /api/bookings/{eventId}`, `GET /api/bookings/my`, `GET /api/bookings/event/{eventId}`, `DELETE /api/bookings/{bookingId}` |
| Notifications | `GET /api/notifications/my`, `PUT /api/notifications/{id}/read`, `POST /api/notifications/event/{eventId}/remind` |
| Reports | `GET /api/reports/dashboard`, `GET /api/reports/export` |
| Health | `GET /health` |


## CI/CD & Azure Deployment

- **Pull Request CI** ([pr-ci.yml](.github/workflows/pr-ci.yml)): Builds `frontend/`, restores & builds `.NET 10` in Release mode, runs xUnit tests with `XPlat Code Coverage`, uploads coverage artifacts, and validates `docker build`.
- **Main CD Pipeline** ([ci-cd.yml](.github/workflows/ci-cd.yml)): Runs full build, tests + coverage, publishes API + React `wwwroot`, validates `docker build`, and deploys to Azure App Service.


### Azure App Service Setup
1. Create a Linux Azure App Service with **.NET 10 (LTS)**.
2. In **Settings → Environment variables**, configure:
   - `Jwt__Key` = `<32+-char-random-secret>`
   - `DatabaseProvider` = `Sqlite` *(or `SqlServer`)*
   - `ConnectionStrings__DefaultConnection` = `Data Source=/home/site/wwwroot/xyzevents.db` *(or Azure SQL connection string)*
3. In GitHub **Settings → Secrets and variables → Actions**, add:
   - `AZURE_WEBAPP_NAME`
   - `AZURE_WEBAPP_PUBLISH_PROFILE`
4. Push to `main` to deploy automatically.
