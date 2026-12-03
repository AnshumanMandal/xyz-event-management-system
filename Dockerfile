# Stage 1: Build React SPA into src/EventManagement.API/wwwroot
FROM node:20-alpine AS frontend-build
WORKDIR /src/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Restore and publish .NET 10 API
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS backend-build
WORKDIR /src
COPY EventManagementSystem.sln global.json ./
COPY src/EventManagement.Domain/EventManagement.Domain.csproj src/EventManagement.Domain/
COPY src/EventManagement.Application/EventManagement.Application.csproj src/EventManagement.Application/
COPY src/EventManagement.Infrastructure/EventManagement.Infrastructure.csproj src/EventManagement.Infrastructure/
COPY src/EventManagement.API/EventManagement.API.csproj src/EventManagement.API/
COPY tests/EventManagement.Tests/EventManagement.Tests.csproj tests/EventManagement.Tests/
RUN dotnet restore EventManagementSystem.sln

COPY src/ src/
COPY --from=frontend-build /src/src/EventManagement.API/wwwroot src/EventManagement.API/wwwroot
RUN dotnet publish src/EventManagement.API/EventManagement.API.csproj -c Release -o /app/publish --no-restore

# Stage 3: Minimal ASP.NET Core 10 runtime image
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=backend-build /app/publish ./
RUN mkdir -p /app/data
ENV ASPNETCORE_URLS=http://+:8080
ENV DatabaseProvider=Sqlite
ENV ConnectionStrings__DefaultConnection="Data Source=/app/data/xyzevents.db"
EXPOSE 8080
ENTRYPOINT ["dotnet", "EventManagement.API.dll"]
