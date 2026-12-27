package com.tuhospedaje.auth;

import com.tuhospedaje.AbstractIntegrationTest;
import com.tuhospedaje.dto.auth.LoginRequest;
import com.tuhospedaje.dto.auth.RegisterRequest;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import tools.jackson.databind.json.JsonMapper;

import java.util.Date;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The client renews the session only on 401, so every protected route must answer 401 when
 * the access token is no longer valid. A 403 there leaves a user with a valid refresh token
 * locked out until some other request happens to renew the session.
 */
@SpringBootTest(properties = "app.session.refresh.enabled=true")
@AutoConfigureMockMvc
class ExpiredSessionRenewalIntegrationTest extends AbstractIntegrationTest {

    /** Handlers an anonymous caller may reach. Anything else under /api must answer 401. */
    private static final Set<String> PUBLIC_HANDLERS = Set.of(
            "POST /api/auth/login",
            "POST /api/auth/logout",
            "POST /api/auth/register",
            // Answers its own 401 when the refresh credential is missing.
            "POST /api/auth/refresh",
            "GET /api/categories",
            "GET /api/categories/{id}",
            "GET /api/demo",
            "GET /api/features",
            "GET /api/features/{id}",
            "GET /api/lodgings",
            "GET /api/lodgings/cities",
            "GET /api/lodgings/random",
            "GET /api/lodgings/recommendations",
            "GET /api/lodgings/search",
            "GET /api/lodgings/{id}",
            "GET /api/lodgings/{id}/availability",
            "GET /api/policies",
            "GET /api/policies/{id}",
            "GET /api/ratings/lodging/{lodgingId}");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JsonMapper objectMapper;

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    @Value("${app.jwt.secret}")
    private String secretKey;

    @ParameterizedTest
    @ValueSource(strings = {"/api/favorites", "/api/reservations/my"})
    void firstRequestAfterExpiryAnswers401AndSucceedsOnceRenewed(String path) throws Exception {
        String email = "expiry-" + UUID.randomUUID() + "@test.com";
        MvcResult login = registerAndLogin(email);
        Cookie validAccess = login.getResponse().getCookie("ACCESS_TOKEN");
        Cookie refresh = login.getResponse().getCookie("REFRESH_TOKEN");

        mockMvc.perform(get(path).cookie(validAccess)).andExpect(status().isOk());

        // Expired cookie still sent, then the usual browser case: the cookie is already gone.
        mockMvc.perform(get(path).cookie(expiredAccessCookie(email), refresh))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get(path).cookie(refresh))
                .andExpect(status().isUnauthorized());

        MvcResult renewed = mockMvc.perform(post("/api/auth/refresh").cookie(refresh))
                .andExpect(status().isOk())
                .andReturn();
        mockMvc.perform(get(path).cookie(renewed.getResponse().getCookie("ACCESS_TOKEN")))
                .andExpect(status().isOk());
    }

    @Test
    void everyNonPublicHandlerAnswers401WithoutAValidAccessToken() throws Exception {
        Cookie csrf = obtainCsrfCookie(mockMvc);
        Cookie expired = expiredAccessCookie("nobody@test.com");
        Set<String> publicHandlersSeen = new TreeSet<>();
        TreeMap<String, Integer> wrong = new TreeMap<>();
        int checked = 0;

        for (var mapping : handlerMapping.getHandlerMethods().keySet()) {
            for (String pattern : mapping.getPatternValues()) {
                if (!pattern.startsWith("/api/")) {
                    continue;
                }
                for (RequestMethod method : mapping.getMethodsCondition().getMethods()) {
                    String handler = method + " " + pattern;
                    if (PUBLIC_HANDLERS.contains(handler)) {
                        publicHandlersSeen.add(handler);
                        continue;
                    }
                    // Valid CSRF, so the answer is about authentication and not about CSRF.
                    int status = mockMvc.perform(request(
                                    HttpMethod.valueOf(method.name()), pattern.replaceAll("\\{[^}]+}", "1"))
                                    .cookie(csrf, expired)
                                    .header("X-XSRF-TOKEN", csrf.getValue()))
                            .andReturn().getResponse().getStatus();
                    checked++;
                    if (status != 401) {
                        wrong.put(handler, status);
                    }
                }
            }
        }

        assertThat(wrong).as("protected handlers that do not answer 401").isEmpty();
        assertThat(publicHandlersSeen).as("stale entries in PUBLIC_HANDLERS").hasSameSizeAs(PUBLIC_HANDLERS);
        assertThat(checked).isPositive();
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/categories", "/api/features", "/api/policies", "/api/lodgings/random", "/api/demo"})
    void publicRoutesIgnoreAMissingOrExpiredSession(String path) throws Exception {
        mockMvc.perform(get(path)).andExpect(status().isOk());
        mockMvc.perform(get(path).cookie(expiredAccessCookie("nobody@test.com"))).andExpect(status().isOk());
    }

    private Cookie expiredAccessCookie(String email) {
        long now = System.currentTimeMillis();
        return accessCookie(Jwts.builder()
                .subject(email)
                .issuedAt(new Date(now - 100_000))
                .expiration(new Date(now - 50_000))
                .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(secretKey)))
                .compact());
    }

    private MvcResult registerAndLogin(String email) throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new RegisterRequest("Expiry", "User", email, "Pass1234"))))
                .andExpect(status().isCreated());
        return mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(email, "Pass1234"))))
                .andExpect(status().isOk())
                .andReturn();
    }
}
