# node:26-bookworm-slim
FROM node@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# maven:3-eclipse-temurin-25
FROM maven@sha256:b4410cb65ff3657c711920266bb61a6aa66604e844a60de1524410bf90c30a3e AS build
WORKDIR /build/backend
COPY backend/pom.xml .
COPY backend/src/ src/
COPY --from=ui /ui/dist /build/frontend/dist
RUN mvn -B -ntp package -DskipTests

# eclipse-temurin:25-jre-noble
FROM eclipse-temurin@sha256:22979b66470fe2b26bfe2716793388ddcc131cc6965772f1d0383c8154138fdd
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && apt-get clean && rm -rf /var/lib/apt/lists/*
ARG REVISION
LABEL org.opencontainers.image.revision=$REVISION
WORKDIR /app
COPY --from=build --chown=10001:10001 /build/backend/target/intervia-1.0.0.jar app.jar
USER 10001:10001
HEALTHCHECK --start-period=60s --interval=30s --timeout=7s --retries=3 CMD curl -fsS --max-time 5 http://127.0.0.1:8080/api/health >/dev/null || exit 1
ENTRYPOINT ["java","-XX:MaxRAMPercentage=60","-jar","/app/app.jar"]
