FROM eclipse-temurin:17-jdk AS dev

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl inotify-tools \
    && rm -rf /var/lib/apt/lists/*
COPY docker/dev-entrypoint.sh /usr/local/bin/dev-entrypoint.sh
RUN chmod +x /usr/local/bin/dev-entrypoint.sh
WORKDIR /workspace
ENTRYPOINT ["/usr/local/bin/dev-entrypoint.sh"]

# Maven ships in the pinned image, matching .mvn/wrapper, so the build never downloads it.
FROM maven:3.9.15-eclipse-temurin-17@sha256:527989ca6d3279cc9494d665f617374c428eccd7248dbadf0d03bceaa70b9c5d AS build
WORKDIR /workspace
COPY pom.xml ./
RUN mvn -B -DskipTests dependency:go-offline
COPY src src
RUN mvn -B -DskipTests package \
    && cp target/app.jar /workspace/app.jar

FROM eclipse-temurin:17-jre@sha256:207ecae0b2b104dfc6dfa763d1e9cd2041cb344800a180e24cb1a28ed533ff90 AS runtime
# Require the OpenSSL, Brotli, glibc and shadow security updates in the runtime image.
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl ca-certificates \
    && apt-get install --only-upgrade -y --no-install-recommends libssl3t64 openssl openssl-provider-legacy libbrotli1 apt libapt-pkg7.0 libc6 libc-bin libc-gconv-modules-extra locales passwd login.defs \
    && groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --home /app --shell /usr/sbin/nologin app \
    && for package in libssl3t64 openssl openssl-provider-legacy; do \
        status="$(dpkg-query -W -f='${db:Status-Status}' "$package")" \
        && test "$status" = installed \
        && version="$(dpkg-query -W -f='${Version}' "$package")" \
        && dpkg --compare-versions "$version" ge 3.5.5-1ubuntu3.6 \
        || { echo "Required OpenSSL security update missing or too old: $package" >&2; exit 1; }; \
    done \
    && { status="$(dpkg-query -W -f='${db:Status-Status}' libbrotli1)" \
        && test "$status" = installed \
        && version="$(dpkg-query -W -f='${Version}' libbrotli1)" \
        && dpkg --compare-versions "$version" ge 1.2.0-3ubuntu0.1 \
        || { echo "Required Brotli security update missing or too old: libbrotli1" >&2; exit 1; }; \
    } \
    && for package in libc6 libc-bin libc-gconv-modules-extra locales; do \
        status="$(dpkg-query -W -f='${db:Status-Status}' "$package")" \
        && test "$status" = installed \
        && version="$(dpkg-query -W -f='${Version}' "$package")" \
        && dpkg --compare-versions "$version" ge 2.43-2ubuntu2.8 \
        || { echo "Required glibc security update (CVE-2026-136270) missing or too old: $package" >&2; exit 1; }; \
    done \
    && for package in passwd login.defs; do \
        status="$(dpkg-query -W -f='${db:Status-Status}' "$package")" \
        && test "$status" = installed \
        && version="$(dpkg-query -W -f='${Version}' "$package")" \
        && dpkg --compare-versions "$version" ge 1:4.17.4-2ubuntu3.2 \
        || { echo "Required shadow security update (CVE-2026-150246) missing or too old: $package" >&2; exit 1; }; \
    done \
    && rm -rf /var/lib/apt/lists/*
# Remove the unused Pebble executable inherited from the runtime base image.
RUN rm -f /usr/bin/pebble
WORKDIR /app
COPY --from=build /workspace/app.jar /app/app.jar
RUN chown 10001:10001 /app/app.jar
# The uploads volume mounts at /uploads; if the image does not pre-create it, Docker
# creates it as root:root and the unprivileged runtime user could never write uploads.
RUN mkdir -p /uploads && chown 10001:10001 /uploads
EXPOSE 8080
USER 10001
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
