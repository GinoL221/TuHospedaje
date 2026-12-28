package com.tuhospedaje.user;

import com.tuhospedaje.AbstractIntegrationTest;
import com.tuhospedaje.configuration.JwtService;
import com.tuhospedaje.entity.Lodging;
import com.tuhospedaje.entity.User;
import com.tuhospedaje.enums.RoleEnum;
import com.tuhospedaje.repository.LodgingRepository;
import com.tuhospedaje.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * SC-7.4: DELETE /api/favorites/{id} returns 204 with empty body.
 * SC-7.5: POST /api/favorites/{id} returns 201.
 */
@SpringBootTest
@AutoConfigureMockMvc
class FavoriteHttpSemanticsTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private LodgingRepository lodgingRepository;

    @Autowired
    private JwtService jwtService;

    private String userAuthHeader;
    private Long lodgingId;

    @BeforeEach
    void setUp() {
        User user = User.builder()
                .firstName("Fav")
                .lastName("Tester")
                .email("fav-http-sem@tuhospedaje.com")
                .password("123456")
                .role(RoleEnum.USER)
                .build();
        User savedUser = userRepository.save(user);
        userAuthHeader = jwtService.generateToken(savedUser);

        Lodging lodging = new Lodging();
        lodging.setName("Favoritable Hotel");
        lodging.setDescription("Test");
        lodging.setAddress("Calle 1");
        lodging.setCity("Ciudad");
        lodging.setCountry("Pais");
        lodging.setPhoneNumber("111222333");
        lodging.setEmail("fav-hotel@test.com");
        lodging.setPricePerNight(new BigDecimal("100.00"));
        lodging.setMaxGuests(2);
        lodgingId = lodgingRepository.save(lodging).getId();
    }

    // SC-7.5: POST /api/favorites/{lodgingId} returns 201
    @Test
    void addFavorite_returns201() throws Exception {
        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(post("/api/favorites/{lodgingId}", lodgingId)
                        .cookie(accessCookie(userAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isCreated());
    }

    // SC-7.4: DELETE /api/favorites/{lodgingId} returns 204 with empty body
    @Test
    void removeFavorite_returns204WithNoBody() throws Exception {
        // first add
        Cookie addCsrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(post("/api/favorites/{lodgingId}", lodgingId)
                        .cookie(accessCookie(userAuthHeader))
                        .cookie(addCsrfCookie)
                        .header("X-XSRF-TOKEN", addCsrfCookie.getValue()))
                .andExpect(status().isCreated());

        // then remove
        Cookie removeCsrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(delete("/api/favorites/{lodgingId}", lodgingId)
                        .cookie(accessCookie(userAuthHeader))
                        .cookie(removeCsrfCookie)
                        .header("X-XSRF-TOKEN", removeCsrfCookie.getValue()))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));
    }

    // GET /api/favorites authenticated — returns list (covers getFavorites controller branch)
    @Test
    void getFavorites_authenticated_returns200WithArray() throws Exception {
        // add one favorite first
        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(post("/api/favorites/{lodgingId}", lodgingId)
                        .cookie(accessCookie(userAuthHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/favorites")
                        .cookie(accessCookie(userAuthHeader)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$.length()").value(1));
    }

    // POST /api/favorites unauthenticated: 401, the status that lets the client renew the session
    @Test
    void addFavorite_unauthenticated_returns401() throws Exception {
        // Keep CSRF valid even without auth, so the 401 is attributable to the missing
        // token, not to a missing CSRF header (design's explicit ordering-trap warning).
        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(post("/api/favorites/{lodgingId}", lodgingId)
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isUnauthorized());
    }

    // DELETE /api/favorites unauthenticated: 401
    @Test
    void removeFavorite_unauthenticated_returns401() throws Exception {
        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(delete("/api/favorites/{lodgingId}", lodgingId)
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isUnauthorized());
    }

    // GET /api/favorites unauthenticated: 401
    @Test
    void getFavorites_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/favorites"))
                .andExpect(status().isUnauthorized());
    }
}
