package com.tuhospedaje.feature;

import tools.jackson.databind.json.JsonMapper;
import com.tuhospedaje.AbstractIntegrationTest;
import com.tuhospedaje.configuration.JwtService;
import com.tuhospedaje.dto.features.FeatureDTO;
import com.tuhospedaje.entity.Feature;
import com.tuhospedaje.entity.User;
import com.tuhospedaje.enums.RoleEnum;
import com.tuhospedaje.repository.FeatureRepository;
import com.tuhospedaje.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Locale;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class FeatureControllerIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JsonMapper objectMapper;

    @Autowired
    private FeatureRepository featureRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtService jwtService;

    private String adminAuthHeader;
    private String userAuthHeader;

    @BeforeEach
    void setUp() {
        User admin = User.builder()
                .firstName("Admin")
                .lastName("Test")
                .email("admin-feature-test@tuhospedaje.com")
                .password("123456")
                .role(RoleEnum.ADMIN)
                .build();

        User savedAdmin = userRepository.save(admin);
        adminAuthHeader = jwtService.generateToken(savedAdmin);

        User regularUser = User.builder()
                .firstName("User")
                .lastName("Test")
                .email("user-feature-test@tuhospedaje.com")
                .password("123456")
                .role(RoleEnum.USER)
                .build();

        User savedUser = userRepository.save(regularUser);
        userAuthHeader = jwtService.generateToken(savedUser);
    }

    @Test
    void shouldCreateFeatureSuccessfully() throws Exception {
        FeatureDTO request = new FeatureDTO();
        request.setName("FT-WiFi-Gratis");
        request.setIcon("wifi-icon");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(post("/api/features")
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.name").value("FT-WiFi-Gratis"))
                .andExpect(jsonPath("$.icon").value("wifi-icon"));
    }

    @Test
    void shouldReturnConflictWhenCreatingDuplicateFeature() throws Exception {
        Feature existing = new Feature();
        existing.setName("FT-Cochera");
        existing.setIcon("car-icon");
        featureRepository.save(existing);

        FeatureDTO request = new FeatureDTO();
        request.setName("FT-Cochera");
        request.setIcon("car-icon");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(post("/api/features")
                        .locale(Locale.forLanguageTag("es"))
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("Ya existe una característica con el nombre: FT-Cochera"));

        mockMvc.perform(post("/api/features")
                        .locale(Locale.ENGLISH)
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("A feature with the name FT-Cochera already exists."));

        // The rejected request must leave stored data unchanged.
        assertEquals(1, featureRepository.count());
    }

    @Test
    void shouldReturnConflictWhenUpdatingFeatureWithDuplicateName() throws Exception {
        Feature first = new Feature();
        first.setName("FT-WiFi-Clash");
        first.setIcon("wifi-icon");
        Feature savedFirst = featureRepository.save(first);

        Feature second = new Feature();
        second.setName("FT-Cochera-Clash");
        second.setIcon("car-icon");
        Feature savedSecond = featureRepository.save(second);

        FeatureDTO request = new FeatureDTO();
        request.setName("FT-Cochera-Clash");
        request.setIcon("wifi-icon");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(put("/api/features/{id}", savedFirst.getId())
                        .locale(Locale.forLanguageTag("es"))
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("Ya existe una característica con el nombre: FT-Cochera-Clash"));

        mockMvc.perform(put("/api/features/{id}", savedFirst.getId())
                        .locale(Locale.ENGLISH)
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("A feature with the name FT-Cochera-Clash already exists."));

        // The rejected request must leave stored data unchanged.
        assertEquals("FT-WiFi-Clash", featureRepository.findById(savedFirst.getId()).orElseThrow().getName());
        assertEquals("FT-Cochera-Clash", featureRepository.findById(savedSecond.getId()).orElseThrow().getName());
    }

    @Test
    void shouldListFeatures() throws Exception {
        Feature one = new Feature();
        one.setName("FT-WiFi");
        one.setIcon("wifi-icon");
        featureRepository.save(one);

        Feature two = new Feature();
        two.setName("FT-Cochera");
        two.setIcon("car-icon");
        featureRepository.save(two);

        mockMvc.perform(get("/api/features"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").exists());
    }

    @Test
    void shouldGetFeatureById() throws Exception {
        Feature feature = new Feature();
        feature.setName("FT-Aire-Acondicionado");
        feature.setIcon("ac-icon");
        Feature saved = featureRepository.save(feature);

        mockMvc.perform(get("/api/features/{id}", saved.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId()))
                .andExpect(jsonPath("$.name").value("FT-Aire-Acondicionado"));
    }

    @Test
    void shouldReturnNotFoundWhenGettingFeatureByIdDoesNotExist() throws Exception {
        mockMvc.perform(get("/api/features/{id}", 999L))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldUpdateFeatureSuccessfully() throws Exception {
        Feature feature = new Feature();
        feature.setName("FT-WiFi-Basico");
        feature.setIcon("old-icon");
        Feature saved = featureRepository.save(feature);

        FeatureDTO request = new FeatureDTO();
        request.setName("FT-WiFi-Premium");
        request.setIcon("new-icon");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(put("/api/features/{id}", saved.getId())
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId()))
                .andExpect(jsonPath("$.name").value("FT-WiFi-Premium"))
                .andExpect(jsonPath("$.icon").value("new-icon"));
    }

    @Test
    void shouldReturnNotFoundWhenUpdatingFeatureDoesNotExist() throws Exception {
        FeatureDTO request = new FeatureDTO();
        request.setName("FT-No-Existe");
        request.setIcon("none");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(put("/api/features/{id}", 888L)
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldDeleteFeatureSuccessfully() throws Exception {
        Feature feature = new Feature();
        feature.setName("FT-Temporal");
        feature.setIcon("temp-icon");
        Feature saved = featureRepository.save(feature);

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(delete("/api/features/{id}", saved.getId())
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isNoContent());
    }

    @Test
    void shouldReturnNotFoundWhenDeletingFeatureDoesNotExist() throws Exception {
        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(delete("/api/features/{id}", 777L)
                        .cookie(accessCookie(adminAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldReturnUnauthorizedWhenCreatingFeatureWithoutToken() throws Exception {
        FeatureDTO request = new FeatureDTO();
        request.setName("FT-Sin-Auth");
        request.setIcon("lock-icon");

        // Keep CSRF valid even without auth, so the 401 is attributable to the missing
        // token, not to a missing CSRF header (design's explicit ordering-trap warning).
        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(post("/api/features")
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void shouldReturnForbiddenWhenCreatingFeatureWithUserRole() throws Exception {
        FeatureDTO request = new FeatureDTO();
        request.setName("FT-No-Admin");
        request.setIcon("user-icon");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(post("/api/features")
                        .cookie(accessCookie(userAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }
}
