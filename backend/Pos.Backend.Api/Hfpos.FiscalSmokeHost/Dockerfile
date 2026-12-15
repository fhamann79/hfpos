# SYNTHETIC PROOF ONLY. Not a release image and never published by the release workflow.
FROM mcr.microsoft.com/dotnet/sdk:10.0.405-noble@sha256:8e275ae10c1e25bad09a33afd15ae38a96fb8c7b7183b3a158a35d58e4dd46da AS build
WORKDIR /src
COPY backend/Pos.Backend.Api/ ./backend/Pos.Backend.Api/
RUN dotnet publish backend/Pos.Backend.Api/Hfpos.FiscalSmokeHost -c Release -o /out /p:UseAppHost=false
FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-noble@sha256:70aed2775011f119f2f2cca25a498b252db7bd67e6a683fd2b76ac729c21e784
WORKDIR /app
COPY --from=build /out ./
USER 1654:1654
ENTRYPOINT ["dotnet", "Hfpos.FiscalSmokeHost.dll", "--release-pilot"]
