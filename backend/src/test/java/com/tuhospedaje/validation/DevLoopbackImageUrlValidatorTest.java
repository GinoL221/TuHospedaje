package com.tuhospedaje.validation;

import com.tuhospedaje.dto.category.CategoryDTO;
import com.tuhospedaje.dto.lodging.LodgingDTO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.core.env.Environment;
import org.springframework.mock.env.MockEnvironment;

import java.lang.reflect.AnnotatedParameterizedType;
import java.lang.reflect.AnnotatedType;

import static org.assertj.core.api.Assertions.assertThat;

class DevLoopbackImageUrlValidatorTest {

    private static final String UPLOAD = "http://localhost:8080/uploads/a.jpg";

    @ParameterizedTest
    @ValueSource(strings = {
            "http://localhost/uploads/a.jpg",
            "http://localhost:8080/uploads/a.jpg",
            "http://127.0.0.1/uploads/a.jpg",
            "http://127.0.0.1:8080/uploads/a.jpg",
            "HTTP://LOCALHOST:65535/canonical-lodging-images/hotel.jpg",
            "http://127.0.0.1:1/canonical-lodging-images/hotel.jpg"
    })
    void acceptsExactLoopbackHttpForManagedPathsWhenOnlyDevIsActive(String candidate) {
        assertThat(lodgingValidator(dev()).isValid(candidate, null)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "http://user:pass@localhost/uploads/a.jpg",
            "http://@127.0.0.1/canonical-lodging-images/a.jpg",
            "http://localhost:8080@evil.com/uploads/a.jpg",
            "http://localhost/uploads/../../etc/passwd",
            "http://localhost:8080/uploads/%2e%2e/secret.jpg",
            "http://localhost:8080/uploads/%252e%252e/secret.jpg",
            "http://localhost/canonical-lodging-images/../uploads/secret.jpg",
            "http://localhost:8080/uploads",
            "http://localhost:8080/other/a.jpg",
            "http://evil.com/uploads/a.jpg",
            "http://localhost:0/uploads/a.jpg",
            "http://localhost:65536/uploads/a.jpg",
            "http://localhost:/uploads/a.jpg",
            "http://localhost:08/uploads/a.jpg",
            "http://127.0.0.1:abc/uploads/a.jpg",
            "http://localhost.evil.com/uploads/a.jpg",
            "http://127.0.0.1.evil.com/uploads/a.jpg",
            "http://127.0.0.2/uploads/a.jpg",
            "http://127.0.0.01/uploads/a.jpg",
            "http://localhost./uploads/a.jpg",
            "http://[::1]:8080/uploads/a.jpg",
            "http://2130706433/uploads/a.jpg",
            "http://0x7f000001/uploads/a.jpg",
            "http://localh0st/uploads/a.jpg",
            "http://l\u03bfcalhost/uploads/a.jpg"
    })
    void rejectsCredentialsUnsafePortsAndLookalikes(String candidate) {
        assertThat(lodgingValidator(dev()).isValid(candidate, null)).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "prod", "dev,prod", "dev,local"})
    void rejectsLoopbackUnlessDevIsTheOnlyActiveProfile(String profiles) {
        MockEnvironment environment = new MockEnvironment();
        if (!profiles.isEmpty()) {
            environment.setActiveProfiles(profiles.split(","));
        }
        assertThat(lodgingValidator(environment).isValid(UPLOAD, null)).isFalse();
        assertThat(lodgingValidator(null).isValid(UPLOAD, null)).isFalse();
    }

    @Test
    void retainsHttpsRelativeAcceptanceAndCategorySemantics() {
        HttpsImageUrlValidator lodging = lodgingValidator(dev());
        assertThat(lodging.isValid("https://cdn.example.com/lodging.jpg", null)).isTrue();
        assertThat(lodging.isValid("/uploads/a.jpg", null)).isTrue();
        assertThat(lodging.isValid("/canonical-lodging-images/hotel.jpg", null)).isTrue();
        assertThat(lodging.isValid("http://cdn.example.com/image.jpg", null)).isFalse();

        HttpsImageUrlValidator category = new HttpsImageUrlValidator(dev());
        category.initialize(annotation(CategoryDTO.class, "imageUrl"));
        assertThat(category.isValid(UPLOAD, null)).isFalse();
        assertThat(category.isValid("https://cdn.example.com/categories/hotel.jpg", null)).isTrue();
        assertThat(lodgingAnnotation().allowDevLoopback()).isTrue();
        assertThat(annotation(CategoryDTO.class, "imageUrl").allowDevLoopback()).isFalse();
    }

    @Test
    void rejectsLoopbackValuesLongerThan255Characters() {
        String prefix = "http://localhost/uploads/";
        String url = prefix + "a".repeat(256 - prefix.length() - 4) + ".jpg";
        assertThat(url).hasSize(256);
        assertThat(lodgingValidator(dev()).isValid(url, null)).isFalse();
    }

    private static HttpsImageUrlValidator lodgingValidator(Environment environment) {
        HttpsImageUrlValidator validator = new HttpsImageUrlValidator(environment);
        validator.initialize(lodgingAnnotation());
        return validator;
    }

    private static HttpsImageUrl lodgingAnnotation() {
        AnnotatedType element = ((AnnotatedParameterizedType) annotatedField(LodgingDTO.class, "imageUrls"))
                .getAnnotatedActualTypeArguments()[0];
        return element.getAnnotation(HttpsImageUrl.class);
    }

    private static AnnotatedType annotatedField(Class<?> type, String name) {
        try {
            return type.getDeclaredField(name).getAnnotatedType();
        } catch (NoSuchFieldException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static HttpsImageUrl annotation(Class<?> type, String name) {
        try {
            return type.getDeclaredField(name).getAnnotation(HttpsImageUrl.class);
        } catch (NoSuchFieldException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static MockEnvironment dev() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("dev");
        return environment;
    }
}
