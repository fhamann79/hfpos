FROM mcr.microsoft.com/dotnet/sdk:10.0.405-noble@sha256:8e275ae10c1e25bad09a33afd15ae38a96fb8c7b7183b3a158a35d58e4dd46da AS build
WORKDIR /src
COPY backend/Pos.Backend.Api/Pos.Backend.Api/Pos.Backend.Api.csproj ./
RUN dotnet restore Pos.Backend.Api.csproj
COPY backend/Pos.Backend.Api/Pos.Backend.Api/ ./
RUN dotnet publish Pos.Backend.Api.csproj -c Release --no-restore -o /out /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-noble@sha256:70aed2775011f119f2f2cca25a498b252db7bd67e6a683fd2b76ac729c21e784
WORKDIR /app
COPY --from=build /out ./
COPY scripts/ops/health-probe.sh /app/health-probe.sh
RUN mkdir /keys && chown 1654:1654 /keys
ENV ASPNETCORE_ENVIRONMENT=Production ASPNETCORE_URLS=http://+:8080
USER 1654:1654
EXPOSE 8080
ENTRYPOINT ["dotnet", "Pos.Backend.Api.dll"]
