package com.tuhospedaje.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Set;

/**
 * Validates that a representative-image value, when present, is an absolute
 * {@code https} URL no longer than 255 characters (aligning with database column lengths),
 * or a safe relative {@code /uploads/} or {@code /canonical-lodging-images/} path.
 * {@code null} is always accepted so this constraint composes with {@code @NotBlank}.
 * Lodging may opt in to {@code http} loopback URLs, and only when {@code dev} is the
 * sole active profile. No remote fetch or content-type inspection is performed.
 */
public class HttpsImageUrlValidator implements ConstraintValidator<HttpsImageUrl, String> {

    private static final int MAX_LENGTH = 255;

    private @Nullable Environment environment;
    private boolean allowDevLoopback;

    public HttpsImageUrlValidator() {
    }

    HttpsImageUrlValidator(@Nullable Environment environment) {
        this.environment = environment;
    }

    @Autowired(required = false)
    void setEnvironment(@Nullable Environment environment) {
        this.environment = environment;
    }

    @Override
    public void initialize(HttpsImageUrl constraintAnnotation) {
        this.allowDevLoopback = constraintAnnotation.allowDevLoopback();
    }

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null) {
            return true;
        }
        if (value.isBlank() || value.length() > MAX_LENGTH) {
            return false;
        }
        if (value.startsWith("/uploads/") || value.startsWith("/canonical-lodging-images/")) {
            if (value.contains("..") || value.contains("\\") || value.contains(":") || value.contains(" ")
                    || value.contains("<") || value.contains(">")) {
                return false;
            }
            try {
                URI uri = new URI(value);
                String path = uri.getPath();
                return path != null
                        && (path.startsWith("/uploads/") || path.startsWith("/canonical-lodging-images/"))
                        && !path.contains("..");
            } catch (URISyntaxException e) {
                return false;
            }
        }
        try {
            URI uri = new URI(value);
            if (isPermittedDevLoopback(uri)) {
                return true;
            }
            return uri.isAbsolute()
                    && "https".equalsIgnoreCase(uri.getScheme())
                    && uri.getHost() != null
                    && !uri.getHost().isBlank();
        } catch (URISyntaxException exception) {
            return false;
        }
    }

    private boolean isPermittedDevLoopback(URI uri) {
        return allowDevLoopback
                && isExactlyDevProfile()
                && uri.isAbsolute()
                && "http".equalsIgnoreCase(uri.getScheme())
                && uri.getRawUserInfo() == null
                && isExactLoopbackHost(uri)
                && hasCanonicalPort(uri)
                && isSafeManagedPath(uri);
    }

    private boolean isExactlyDevProfile() {
        return environment != null && Set.of(environment.getActiveProfiles()).equals(Set.of("dev"));
    }

    private static boolean isExactLoopbackHost(URI uri) {
        String host = rawHost(uri);
        return host != null && ("localhost".equalsIgnoreCase(host) || "127.0.0.1".equals(host));
    }

    private static boolean hasCanonicalPort(URI uri) {
        String authority = uri.getRawAuthority();
        if (authority == null || authority.indexOf('@') >= 0 || authority.indexOf('[') >= 0) {
            return false;
        }
        int colon = authority.lastIndexOf(':');
        if (colon < 0) {
            return uri.getPort() == -1;
        }
        String portText = authority.substring(colon + 1);
        int port = uri.getPort();
        return port >= 1 && port <= 65535 && portText.equals(Integer.toString(port));
    }

    private static boolean isSafeManagedPath(URI uri) {
        String rawPath = uri.getRawPath();
        String path = uri.getPath();
        if (rawPath == null || path == null || unsafe(rawPath) || unsafe(path)) {
            return false;
        }
        return path.startsWith("/uploads/") || path.startsWith("/canonical-lodging-images/");
    }

    private static @Nullable String rawHost(URI uri) {
        String authority = uri.getRawAuthority();
        if (authority == null || authority.indexOf('@') >= 0 || authority.indexOf('[') >= 0) {
            return null;
        }
        int colon = authority.lastIndexOf(':');
        String host = colon < 0 ? authority : authority.substring(0, colon);
        return host.equals(uri.getHost()) || host.equalsIgnoreCase(uri.getHost()) ? host : null;
    }

    private static boolean unsafe(String path) {
        return path.contains("..") || path.contains("\\") || path.contains(":")
                || path.contains(" ") || path.contains("<") || path.contains(">") || path.contains("%");
    }
}
