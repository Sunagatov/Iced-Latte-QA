# node:24-bookworm-slim
FROM node@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# maven:3.9.11-eclipse-temurin-21
FROM maven@sha256:6fdc855a6ed81d288ca7ca37ac6ff5e9308b612485c0801d70b25a858c83d237 AS build
WORKDIR /build/backend
COPY backend/pom.xml .
COPY backend/src/ src/
COPY --from=ui /ui/dist /build/frontend/dist
RUN mvn -B -ntp package -DskipTests

# eclipse-temurin:21-jre-jammy
FROM eclipse-temurin@sha256:a1f290685211bdddc1bae17d9de360807e6e2c21db84111d9420416786905e9c
ARG REVISION
LABEL org.opencontainers.image.revision=$REVISION
WORKDIR /app
COPY --from=build --chown=10001:10001 /build/backend/target/intervia-1.0.0.jar app.jar
USER 10001:10001
HEALTHCHECK --start-period=60s --interval=30s --timeout=7s --retries=3 CMD curl -fsS --max-time 5 http://127.0.0.1:8080/api/health >/dev/null || exit 1
ENTRYPOINT ["java","-XX:MaxRAMPercentage=60","-jar","/app/app.jar"]
