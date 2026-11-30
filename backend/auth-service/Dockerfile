# Imagen de auth-service (ADR-0005). Se construye desde backend/auth-service/.
# Para actualizar una imagen base se cambian a la vez la etiqueta y la huella:
# ver despliegue/README.md.
#
# Los tests no se ejecutan aquí: necesitan Docker (Testcontainers) y los lanza
# el CI del backend.

# ---- Compilación -----------------------------------------------------------
FROM eclipse-temurin:25.0.5.1_2-jdk-alpine-3.24@sha256:22edbb1021420ae6e248519d1af07577742314d67d4c60fcbb2e285b7e47fa78 AS compilacion
RUN adduser -D -u 10001 compilador && mkdir /app && chown compilador /app
USER compilador
WORKDIR /app
COPY --chown=compilador mvnw pom.xml ./
COPY --chown=compilador .mvn .mvn
COPY --chown=compilador src src
# La versión de Maven la fija .mvn/wrapper/maven-wrapper.properties.
RUN --mount=type=cache,target=/home/compilador/.m2,uid=10001 \
  ./mvnw --batch-mode --no-transfer-progress -Dmaven.test.skip=true package \
  && cp target/*.jar app.jar \
  && java -Djarmode=tools -jar app.jar extract --layers --destination extraido

# ---- Ejecución ---------------------------------------------------------------
FROM eclipse-temurin:25.0.5.1_2-jre-alpine-3.24@sha256:69c2a26e9894016e274c880fa542956d005b3755f84db765145185e87405bd89
WORKDIR /app
# Una capa por tipo: al cambiar solo el código no se vuelven a subir las librerías.
COPY --from=compilacion /app/extraido/dependencies/ ./
COPY --from=compilacion /app/extraido/spring-boot-loader/ ./
COPY --from=compilacion /app/extraido/snapshot-dependencies/ ./
COPY --from=compilacion /app/extraido/application/ ./
USER 10001:10001
EXPOSE 8080
# /actuator/health comprueba también la conexión con PostgreSQL.
HEALTHCHECK --interval=30s --timeout=10s --start-period=120s --start-interval=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/actuator/health || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=50", "-jar", "app.jar"]
