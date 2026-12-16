package com.tuhospedaje.validation;

import com.tuhospedaje.AbstractIntegrationTest;
import com.tuhospedaje.configuration.JwtSecretValidationTest;
import com.tuhospedaje.dto.category.CategoryDTO;
import com.tuhospedaje.dto.category.CategoryValidationGroups;
import com.tuhospedaje.dto.lodging.LodgingDTO;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("dev")
class DevLoopbackImageUrlIntegrationTest extends AbstractIntegrationTest {

    @DynamicPropertySource
    static void devProfilePlaceholders(DynamicPropertyRegistry registry) {
        registry.add("app.jwt.secret", () -> JwtSecretValidationTest.VALID_TEST_SECRET);
        registry.add("app.session.key-ring.active-key-id", () -> "test-rt1");
        registry.add("app.session.key-ring.key-entries[0].id", () -> "test-rt1");
        registry.add("app.session.key-ring.key-entries[0].secret", () -> "test-only-refresh-key-not-for-production");
        registry.add("spring.datasource.username", () -> "test");
        registry.add("spring.datasource.password", () -> "test");
        registry.add("tuhospedaje.canonical-assets.root", () -> System.getProperty("java.io.tmpdir"));
    }

    @Autowired
    private Validator validator;

    @Autowired
    private Environment environment;

    @Test
    void devProfileAcceptsLodgingLoopbackAndStillRejectsCategoryLoopback() {
        assertThat(environment.getActiveProfiles()).containsExactly("dev");

        LodgingDTO lodging = validLodging();
        lodging.setImageUrls(List.of(
                "https://cdn.example.com/lodging.jpg",
                "/uploads/a.jpg",
                "http://localhost:8080/uploads/a.jpg",
                "http://127.0.0.1:8080/canonical-lodging-images/hotel.jpg"));
        assertThat(validator.validate(lodging)).isEmpty();

        lodging.setImageUrls(List.of("http://user:pass@localhost/uploads/a.jpg"));
        assertThat(validator.validate(lodging)).anyMatch(v -> v.getPropertyPath().toString().contains("imageUrls"));

        CategoryDTO category = new CategoryDTO();
        category.setName("Hoteles");
        category.setDescription("Descripción");
        category.setImageUrl("http://localhost:8080/uploads/a.jpg");
        assertThat(validator.validate(category, CategoryValidationGroups.OnCreate.class))
                .anyMatch(v -> v.getPropertyPath().toString().equals("imageUrl"));
    }

    private static LodgingDTO validLodging() {
        LodgingDTO dto = new LodgingDTO();
        dto.setName("Hotel Valido");
        dto.setDescription("Desc");
        dto.setAddress("Calle 123");
        dto.setCity("Bariloche");
        dto.setCountry("Argentina");
        dto.setPhoneNumber("+54000");
        dto.setEmail("hotel@test.com");
        dto.setPricePerNight(new BigDecimal("100.00"));
        dto.setMaxGuests(2);
        return dto;
    }
}
