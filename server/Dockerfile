# EnglishUp API for Render (docs/plans/DEPLOY-STEPS.md, step 5).
# Build from the repository root (docker build -f server/Dockerfile .): the API copies the lesson seed in src/data.
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /repo
COPY server/EnglishUp.Api/EnglishUp.Api.csproj server/EnglishUp.Api/
RUN dotnet restore server/EnglishUp.Api/EnglishUp.Api.csproj -r linux-x64
COPY server/EnglishUp.Api/ server/EnglishUp.Api/
COPY src/data/ src/data/
RUN dotnet publish server/EnglishUp.Api/EnglishUp.Api.csproj -c Release -r linux-x64 --self-contained false \
    --no-restore -o /app

FROM mcr.microsoft.com/dotnet/aspnet:9.0
WORKDIR /app
COPY --from=build /app .
# Render sends traffic to PORT, 10000 by default; the aspnet image listens on 8080 unless told otherwise.
ENV ASPNETCORE_HTTP_PORTS=10000
EXPOSE 10000
ENTRYPOINT ["dotnet", "EnglishUp.Api.dll"]
