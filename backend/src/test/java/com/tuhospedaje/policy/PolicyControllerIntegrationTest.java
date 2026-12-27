package com.tuhospedaje.policy;

import tools.jackson.databind.json.JsonMapper;
import com.tuhospedaje.configuration.JwtService;
import com.tuhospedaje.configuration.TestcontainersConfiguration;
import com.tuhospedaje.dto.policy.PolicyDTO;
import com.tuhospedaje.entity.Lodging;
import com.tuhospedaje.entity.Policy;
import com.tuhospedaje.entity.User;
import com.tuhospedaje.enums.RoleEnum;
import com.tuhospedaje.repository.EmailOutboxRepository;
import com.tuhospedaje.repository.LodgingRepository;
import com.tuhospedaje.repository.PolicyRepository;
import com.tuhospedaje.repository.RatingRepository;
import com.tuhospedaje.repository.ReservationRepository;
import com.tuhospedaje.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.Locale;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PolicyControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JsonMapper objectMapper;

    @Autowired
    private PolicyRepository policyRepository;

    @Autowired
    private LodgingRepository lodgingRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RatingRepository ratingRepository;

    @Autowired
    private ReservationRepository reservationRepository;

    @Autowired
    private EmailOutboxRepository emailOutboxRepository;

    @Autowired
    private JwtService jwtService;

    private String adminAuthHeader;
    private String userAuthHeader;
    private Long policyFixtureLodgingId;

    @BeforeEach
    void setUp() {
        User admin = User.builder()
                .firstName("Admin")
                .lastName("Policy")
                .email("admin-policy-test@tuhospedaje.com")
                .password("123456")
                .role(RoleEnum.ADMIN)
                .build();

        User savedAdmin = userRepository.save(admin);
        adminAuthHeader = jwtService.generateToken(savedAdmin);

        User regularUser = User.builder()
                .firstName("User")
                .lastName("Policy")
                .email("user-policy-test@tuhospedaje.com")
                .password("123456")
                .role(RoleEnum.USER)
                .build();

        User savedUser = userRepository.save(regularUser);
        userAuthHeader = jwtService.generateToken(savedUser);
    }

    @AfterEach
    void tearDown() {
        if (policyFixtureLodgingId != null) {
            lodgingRepository.deleteById(policyFixtureLodgingId);
            lodgingRepository.flush();
            policyFixtureLodgingId = null;
        }
        // Seeded ratings and reservations reference users, so they must go first
        ratingRepository.deleteAll();
        reservationRepository.deleteAll();
        // Outbox rows reference users through FK_email_outbox_user
        emailOutboxRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void shouldListPoliciesPublicly() throws Exception {
        Policy policy = new Policy();
        policy.setName("PL-Test-List");
        policy.setDescription("Descripcion test");
        policy.setIcon("clock");
        policyRepository.save(policy);

        mockMvc.perform(get("/api/policies"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").exists());
    }

    @Test
    void shouldGetPolicyByIdPublicly() throws Exception {
        Policy policy = new Policy();
        policy.setName("PL-Check-in");
        policy.setDescription("Desde las 14:00");
        policy.setIcon("fa-solid fa-clock");
        Policy saved = policyRepository.save(policy);

        mockMvc.perform(get("/api/policies/{id}", saved.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId()))
                .andExpect(jsonPath("$.name").value("PL-Check-in"));
    }

    @Test
    void shouldReturnNotFoundWhenGettingPolicyByIdDoesNotExist() throws Exception {
        mockMvc.perform(get("/api/policies/{id}", 999999L))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldCreatePolicySuccessfully() throws Exception {
        PolicyDTO request = new PolicyDTO();
        request.setName("PL-Early-Check-in");
        request.setDescription("Disponible desde las 10:00");
        request.setIcon("fa-solid fa-sun");

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(post("/api/policies")
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.name").value("PL-Early-Check-in"));
    }

    @Test
    void shouldReturnConflictWhenCreatingDuplicatePolicy() throws Exception {
        Policy existing = new Policy();
        existing.setName("PL-Duplicate");
        existing.setDescription("Duplicada");
        existing.setIcon("fa-solid fa-ban");
        policyRepository.save(existing);

        PolicyDTO request = new PolicyDTO();
        request.setName("PL-Duplicate");
        request.setDescription("Duplicada");
        request.setIcon("fa-solid fa-ban");

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(post("/api/policies")
                        .locale(Locale.forLanguageTag("es"))
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("Ya existe una política con el nombre: PL-Duplicate"));

        mockMvc.perform(post("/api/policies")
                        .locale(Locale.ENGLISH)
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("A policy with the name PL-Duplicate already exists."));

        // The rejected request must leave stored data unchanged (this class does not
        // roll back, so count only the rejected name instead of the whole table).
        assertThat(policyRepository.findAll().stream()
                .filter(p -> p.getName().equals("PL-Duplicate")).count()).isEqualTo(1);
    }

    @Test
    void shouldReturnConflictWhenUpdatingPolicyWithDuplicateName() throws Exception {
        Policy base = new Policy();
        base.setName("PL-Update-Base");
        base.setDescription("Base");
        base.setIcon("fa-solid fa-clock");
        Policy savedBase = policyRepository.save(base);

        Policy other = new Policy();
        other.setName("PL-Update-Clash");
        other.setDescription("Clash");
        other.setIcon("fa-solid fa-ban");
        Policy savedOther = policyRepository.save(other);

        PolicyDTO request = new PolicyDTO();
        request.setName("PL-Update-Clash");
        request.setDescription("Renombrada");
        request.setIcon("fa-solid fa-clock");

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(put("/api/policies/{id}", savedBase.getId())
                        .locale(Locale.forLanguageTag("es"))
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("Ya existe una política con el nombre: PL-Update-Clash"));

        mockMvc.perform(put("/api/policies/{id}", savedBase.getId())
                        .locale(Locale.ENGLISH)
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("A policy with the name PL-Update-Clash already exists."));

        // The rejected request must leave stored data unchanged.
        assertThat(policyRepository.findById(savedBase.getId()).orElseThrow().getName()).isEqualTo("PL-Update-Base");
        assertThat(policyRepository.findById(savedOther.getId()).orElseThrow().getName()).isEqualTo("PL-Update-Clash");
    }

    @Test
    void shouldReturnBadRequestWhenCreatingPolicyWithInvalidBody() throws Exception {
        PolicyDTO request = new PolicyDTO();
        request.setName("");
        request.setDescription("Inválida");
        request.setIcon("");

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(post("/api/policies")
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void shouldUpdatePolicySuccessfully() throws Exception {
        Policy policy = new Policy();
        policy.setName("PL-Update-Base");
        policy.setDescription("Base");
        policy.setIcon("fa-solid fa-clock");
        Policy saved = policyRepository.save(policy);

        PolicyDTO request = new PolicyDTO();
        request.setName("PL-Update-New");
        request.setDescription("Nueva descripción");
        request.setIcon("fa-solid fa-clock");

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(put("/api/policies/{id}", saved.getId())
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId()))
                .andExpect(jsonPath("$.name").value("PL-Update-New"));
    }

    @Test
    void shouldAllowUpdatingPolicyChangingOnlyLetterCase() throws Exception {
        Policy policy = new Policy();
        policy.setName("PL-Case-Rename");
        policy.setDescription("Original");
        policy.setIcon("fa-solid fa-clock");
        Policy saved = policyRepository.save(policy);

        PolicyDTO request = new PolicyDTO();
        request.setName("pl-case-rename");
        request.setDescription("Actualizada");
        request.setIcon("fa-solid fa-clock");

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(put("/api/policies/{id}", saved.getId())
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId()))
                .andExpect(jsonPath("$.name").value("pl-case-rename"));

        assertThat(policyRepository.findById(saved.getId()).orElseThrow().getName())
                .isEqualTo("pl-case-rename");
        policyRepository.deleteById(saved.getId());
    }

    @Test
    void shouldReturnConflictWhenUpdatingPolicyToAnotherPolicyNameWithDifferentCase() throws Exception {
        Policy first = new Policy();
        first.setName("PL-Case-First");
        first.setDescription("First");
        first.setIcon("fa-solid fa-clock");
        Policy savedFirst = policyRepository.save(first);

        Policy second = new Policy();
        second.setName("PL-Case-Second");
        second.setDescription("Second");
        second.setIcon("fa-solid fa-ban");
        Policy savedSecond = policyRepository.save(second);

        PolicyDTO request = new PolicyDTO();
        request.setName("pl-case-second");
        request.setDescription("Attempt");
        request.setIcon("fa-solid fa-clock");

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(put("/api/policies/{id}", savedFirst.getId())
                        .locale(Locale.forLanguageTag("es"))
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("Ya existe una política con el nombre: pl-case-second"));

        assertThat(policyRepository.findById(savedFirst.getId()).orElseThrow().getName())
                .isEqualTo("PL-Case-First");
        policyRepository.deleteById(savedFirst.getId());
        policyRepository.deleteById(savedSecond.getId());
    }

    @Test
    void shouldReturnNotFoundWhenUpdatingPolicyDoesNotExist() throws Exception {
        PolicyDTO request = new PolicyDTO();
        request.setName("PL-No-Existe");
        request.setDescription("none");
        request.setIcon("fa-solid fa-ban");

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(put("/api/policies/{id}", 888888L)
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldDeletePolicySuccessfully() throws Exception {
        Policy policy = new Policy();
        policy.setName("PL-Temporal");
        policy.setDescription("Temporal");
        policy.setIcon("fa-solid fa-trash");
        Policy saved = policyRepository.save(policy);

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(delete("/api/policies/{id}", saved.getId())
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isNoContent());
    }

    @Test
    void shouldReturnBadRequestWhenDeletingPolicyReferencedByLodging() throws Exception {
        Policy policy = new Policy();
        policy.setName("PL-Referenced");
        policy.setDescription("Referenced by a lodging");
        policy.setIcon("fa-solid fa-link");
        Policy savedPolicy = policyRepository.save(policy);

        Lodging lodging = new Lodging();
        lodging.setName("Policy reference lodging");
        lodging.setDescription("Fixture for policy deletion constraint");
        lodging.setAddress("123 Test Street");
        lodging.setCity("Test City");
        lodging.setCountry("Argentina");
        lodging.setPhoneNumber("123456789");
        lodging.setEmail("policy-reference-lodging@tuhospedaje.test");
        lodging.setPricePerNight(new BigDecimal("30000.00"));
        lodging.setMaxGuests(4);
        lodging.setPolicies(Set.of(savedPolicy));
        policyFixtureLodgingId = lodgingRepository.saveAndFlush(lodging).getId();

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(delete("/api/policies/{id}", savedPolicy.getId())
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void shouldReturnNotFoundWhenDeletingPolicyDoesNotExist() throws Exception {
        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(delete("/api/policies/{id}", 777777L)
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldReturnUnauthorizedWhenCreatingPolicyWithoutToken() throws Exception {
        PolicyDTO request = new PolicyDTO();
        request.setName("PL-Sin-Auth");
        request.setDescription("Sin auth");
        request.setIcon("fa-solid fa-lock");

        // Keep CSRF valid even without auth, so the 401 is attributable to the missing
        // token, not to a missing CSRF header (design's explicit ordering-trap warning).
        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(post("/api/policies")
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void shouldReturnForbiddenWhenCreatingPolicyWithUserRole() throws Exception {
        PolicyDTO request = new PolicyDTO();
        request.setName("PL-No-Admin");
        request.setDescription("No admin");
        request.setIcon("fa-solid fa-user");

        Cookie csrfCookie = obtainCsrfCookie();
        mockMvc.perform(post("/api/policies")
                        .cookie(accessCookie(userAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }

    /**
     * Obtains a real {@code XSRF-TOKEN} cookie via a CSRF-safe public GET, WITHOUT using
     * Spring Security Test's {@code .with(csrf())} post-processor (that post-processor
     * corrupts the shared {@code CsrfTokenRepository} at the ServletContext level for
     * every other test in this Surefire fork — see
     * {@code com.tuhospedaje.AbstractIntegrationTest#obtainCsrfCookie}). This class does
     * not extend {@code AbstractIntegrationTest} (it manages its own cleanup via
     * {@code @AfterEach} instead of {@code @Transactional} rollback), so the same logic
     * is duplicated here rather than changing this file's test-isolation strategy.
     */
    private Cookie obtainCsrfCookie() throws Exception {
        Cookie csrfCookie = mockMvc.perform(get("/api/policies"))
                .andReturn()
                .getResponse()
                .getCookie("XSRF-TOKEN");
        assertThat(csrfCookie).isNotNull();
        return csrfCookie;
    }

    /**
     * Builds the {@code ACCESS_TOKEN} cookie used to authenticate {@code MockMvc}
     * requests. Duplicated here rather than via {@code AbstractIntegrationTest} for the
     * same reason {@link #obtainCsrfCookie()} is duplicated above — this class does not
     * extend that base class.
     */
    private Cookie accessCookie(String token) {
        return new Cookie("ACCESS_TOKEN", token);
    }
}
