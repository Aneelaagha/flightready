# One image: Expo web build is served by the Spring Boot API.
FROM node:22-slim AS web
WORKDIR /app
ENV CI=1 EXPO_NO_TELEMETRY=1
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY app/ ./
RUN npx expo export --platform web

FROM maven:3.9-eclipse-temurin-17 AS api
WORKDIR /build
COPY backend/pom.xml .
COPY backend/src src
COPY --from=web /app/dist src/main/resources/static
RUN mvn -B -q package -DskipTests

FROM eclipse-temurin:17-jre
COPY --from=api /build/target/flightready-api-0.1.0.jar /app.jar
USER nobody
ENV JAVA_TOOL_OPTIONS="-Xmx300m"
EXPOSE 8080
CMD ["java", "-jar", "/app.jar"]
