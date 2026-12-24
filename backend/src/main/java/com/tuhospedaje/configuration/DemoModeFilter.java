package com.tuhospedaje.configuration;

import com.tuhospedaje.security.FixedWindowRateLimiter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.Set;
import java.util.function.Supplier;

/**
 * Keeps the public demo usable for the next visitor. Everyone shares the same two accounts,
 * so only the guest journey may write; any other change is refused, including those of
 * endpoints added later, until they are listed here on purpose. The allowed ones are limited
 * per address, so one visitor cannot fill the shared history or the disk.
 */
@Component
@RequiredArgsConstructor
public class DemoModeFilter extends OncePerRequestFilter {

    static final String READ_ONLY_KEY = "error.demo.read_only";
    static final String DISABLED_KEY = "error.demo.disabled";
    private static final int WRITES_PER_MINUTE = 20;

    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");
    private static final RequestMatcher ALLOWED_WRITES = new OrRequestMatcher(
            write(HttpMethod.POST, "/api/auth/login"),
            write(HttpMethod.POST, "/api/auth/logout"),
            write(HttpMethod.POST, "/api/auth/refresh"),
            write(HttpMethod.POST, "/api/favorites/{lodgingId}"),
            write(HttpMethod.DELETE, "/api/favorites/{lodgingId}"),
            write(HttpMethod.POST, "/api/reservations"),
            write(HttpMethod.PATCH, "/api/reservations/{id}/cancel"),
            write(HttpMethod.POST, "/api/ratings"));
    private static final RequestMatcher ACCOUNT_PATHS =
            PathPatternRequestMatcher.withDefaults().matcher("/api/auth/**");

    private final DemoProperties properties;
    private final SecurityErrorHandler securityErrorHandler;
    private final Supplier<Clock> clock;
    private final FixedWindowRateLimiter limiter = new FixedWindowRateLimiter();

    private static RequestMatcher write(HttpMethod method, String path) {
        return PathPatternRequestMatcher.withDefaults().matcher(method, path);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !properties.enabled() || SAFE_METHODS.contains(request.getMethod());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        boolean account = ACCOUNT_PATHS.matches(request);
        if (!ALLOWED_WRITES.matches(request)) {
            securityErrorHandler.refuse(request, response, HttpStatus.FORBIDDEN,
                    account ? DISABLED_KEY : READ_ONLY_KEY);
            return;
        }
        // Signing in and renewing the session already have their own limits.
        Instant now = clock.get().instant();
        if (!account && limiter.exceeds(request.getRemoteAddr(), now, WRITES_PER_MINUTE)) {
            response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(FixedWindowRateLimiter.retryAfterSeconds(now)));
            securityErrorHandler.refuse(request, response, HttpStatus.TOO_MANY_REQUESTS, "error.rate_limit");
            return;
        }
        chain.doFilter(request, response);
    }
}
