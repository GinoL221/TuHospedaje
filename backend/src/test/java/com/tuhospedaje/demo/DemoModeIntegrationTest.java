package com.tuhospedaje.demo;

import com.tuhospedaje.AbstractIntegrationTest;
import com.tuhospedaje.configuration.JwtService;
import com.tuhospedaje.entity.User;
import com.tuhospedaje.enums.RoleEnum;
import com.tuhospedaje.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Set;
import java.util.TreeSet;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The public demo shares two accounts with every visitor: a guest who can book and an
 * administrator who can only look.
 */
@SpringBootTest(properties = {
        "app.demo.enabled=true",
        "app.demo.guest.email=guest@demo.test", "app.demo.guest.password=guest-pass",
        "app.demo.admin.email=admin@demo.test", "app.demo.admin.password=admin-pass"})
@AutoConfigureMockMvc
class DemoModeIntegrationTest extends AbstractIntegrationTest {

    private static final String READ_ONLY = "En la demo, el panel es de solo lectura.";
    private static final String DISABLED = "Esta acción está desactivada en la demo.";
    private static final Set<RequestMethod> SAFE = Set.of(RequestMethod.GET, RequestMethod.HEAD, RequestMethod.OPTIONS);
    /** Everything a visitor may change. A new endpoint is blocked until it is added on purpose. */
    private static final Set<String> ALLOWED = Set.of(
            "POST /api/auth/login", "POST /api/auth/logout", "POST /api/auth/refresh",
            "POST /api/favorites/{lodgingId}", "DELETE /api/favorites/{lodgingId}",
            "POST /api/reservations", "PATCH /api/reservations/{id}/cancel", "POST /api/ratings");

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JwtService jwtService;
    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping mappings;

    private Cookie adminCookie;
    private Cookie csrf;

    @BeforeEach
    void signInAsAdmin() throws Exception {
        User admin = userRepository.save(User.builder().firstName("Demo").lastName("Admin")
                .email("demo-mode-admin@test.com").password("123456").role(RoleEnum.ADMIN).build());
        adminCookie = accessCookie(jwtService.generateToken(admin));
        csrf = obtainCsrfCookie(mockMvc);
    }

    private MockHttpServletRequestBuilder asAdmin(HttpMethod method, String path) {
        return request(method, path).header("Accept-Language", "es").cookie(adminCookie, csrf)
                .header("X-XSRF-TOKEN", csrf.getValue()).contentType(MediaType.APPLICATION_JSON).content("{}");
    }

    @Test
    void blocksEveryWriteThatIsNotExplicitlyAllowed() throws Exception {
        Set<String> blocked = new TreeSet<>();
        Set<String> allowed = new TreeSet<>();
        for (var mapping : mappings.getHandlerMethods().keySet()) {
            for (RequestMethod method : mapping.getMethodsCondition().getMethods()) {
                for (String pattern : mapping.getPatternValues()) {
                    if (SAFE.contains(method) || !pattern.startsWith("/api/")) {
                        continue;
                    }
                    String endpoint = method + " " + pattern;
                    if (ALLOWED.contains(endpoint)) {
                        allowed.add(endpoint);
                        continue;
                    }
                    blocked.add(endpoint);
                    mockMvc.perform(asAdmin(method.asHttpMethod(), pattern.replaceAll("\\{[^}]+}", "1")))
                            .andExpect(status().isForbidden())
                            .andExpect(jsonPath("$.status").value(403))
                            .andExpect(jsonPath("$.error").value(
                                    pattern.startsWith("/api/auth/") ? DISABLED : READ_ONLY));
                }
            }
        }
        assertThat(allowed).isEqualTo(new TreeSet<>(ALLOWED));
        assertThat(blocked).contains("POST /api/auth/register", "POST /api/auth/password", "POST /api/upload",
                "PUT /api/users/{id}/role", "PATCH /api/users/{id}/enabled", "DELETE /api/lodgings/{id}");
    }

    @Test
    void letsAllowedWritesReachTheirOwnValidation() throws Exception {
        // Not blocked by the demo: each one answers with its own rules for an empty body.
        mockMvc.perform(asAdmin(HttpMethod.POST, "/api/reservations")).andExpect(status().isBadRequest());
        mockMvc.perform(asAdmin(HttpMethod.POST, "/api/ratings")).andExpect(status().isBadRequest());
        mockMvc.perform(asAdmin(HttpMethod.POST, "/api/auth/login")).andExpect(status().isBadRequest());
        mockMvc.perform(asAdmin(HttpMethod.PATCH, "/api/reservations/999999/cancel")).andExpect(status().isNotFound());
    }

    @Test
    void doesNotBlockAnyWriteOfTheGuestJourney() throws Exception {
        for (String endpoint : ALLOWED) {
            String[] parts = endpoint.split(" ");
            String body = mockMvc.perform(asAdmin(HttpMethod.valueOf(parts[0]), parts[1].replaceAll("\\{[^}]+}", "999999")))
                    .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
            assertThat(body).as(endpoint).doesNotContain(READ_ONLY, DISABLED);
        }
    }

    @Test
    void limitsStaysSoNobodyTakesALodgingForGood() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(30);
        mockMvc.perform(asAdmin(HttpMethod.POST, "/api/reservations").content(booking(checkIn, 15)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("En la demo, las estadías son de hasta 14 noches."));
        // Fourteen nights pass the demo rule and reach the search for the lodging.
        mockMvc.perform(asAdmin(HttpMethod.POST, "/api/reservations").content(booking(checkIn, 14)))
                .andExpect(status().isNotFound());
    }

    private static String booking(LocalDate checkIn, int nights) {
        return """
                {"lodgingId": 999999, "checkIn": "%s", "checkOut": "%s", "guestPhone": "+5491100000000"}
                """.formatted(checkIn, checkIn.plusDays(nights));
    }

    @Test
    void slowsDownOneVisitorWithoutStoppingTheOthers() throws Exception {
        // Twenty per minute: 41 requests always exceed it, even across two minutes.
        int answer = 0;
        int sent = 0;
        while (sent < 41 && answer != 429) {
            var response = mockMvc.perform(from("192.0.2.1")).andReturn().getResponse();
            answer = response.getStatus();
            sent++;
            if (answer == 429) {
                assertThat(response.getHeader("Retry-After")).isNotBlank();
                assertThat(response.getContentAsString(StandardCharsets.UTF_8)).contains("\"status\":429", "Demasiados intentos");
            }
        }
        assertThat(answer).isEqualTo(429);
        assertThat(sent).isGreaterThan(20);
        mockMvc.perform(from("192.0.2.2")).andExpect(status().isBadRequest());
    }

    private MockHttpServletRequestBuilder from(String address) {
        return asAdmin(HttpMethod.POST, "/api/reservations").with(request -> {
            request.setRemoteAddr(address);
            return request;
        });
    }

    @Test
    void doesNotLetPathVariantsAroundTheBlock() throws Exception {
        long before = userRepository.count();
        for (String path : new String[] {"/api/auth/register/", "/api/auth/login/../register", "/API/auth/register",
                "/api/lodgings/1/", "/api/reservations/1/cancel/extra"}) {
            int answer = mockMvc.perform(asAdmin(HttpMethod.POST, path)).andReturn().getResponse().getStatus();
            assertThat(answer).as(path).isBetween(400, 499);
        }
        assertThat(userRepository.count()).isEqualTo(before);
    }

    @Test
    void keepsTheAdminPanelReadable() throws Exception {
        mockMvc.perform(get("/api/users").cookie(adminCookie)).andExpect(status().isOk());
        mockMvc.perform(get("/api/reservations/admin").cookie(adminCookie)).andExpect(status().isOk());
    }

    @Test
    void publishesTheSharedAccounts() throws Exception {
        mockMvc.perform(get("/api/demo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.guest.email").value("guest@demo.test"))
                .andExpect(jsonPath("$.guest.password").value("guest-pass"))
                .andExpect(jsonPath("$.admin.email").value("admin@demo.test"))
                .andExpect(jsonPath("$.admin.password").value("admin-pass"));
    }
}
