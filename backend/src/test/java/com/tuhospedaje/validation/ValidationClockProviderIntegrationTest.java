package com.tuhospedaje.validation;

import com.tuhospedaje.AbstractIntegrationTest;
import com.tuhospedaje.dto.lodging.LodgingDTO;
import com.tuhospedaje.dto.reservation.CreateReservationRequest;
import jakarta.validation.ClockProvider;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class ValidationClockProviderIntegrationTest extends AbstractIntegrationTest {

    @Autowired(required = false)
    private ClockProvider clockProvider;

    @Autowired
    private ValidatorFactory validatorFactory;

    @Autowired
    private Clock businessClock;

    @Test
    void applicationProvidesClockProviderConfiguredWithBusinessTimeZone() {
        assertThat(clockProvider)
                .as("A ClockProvider bean must be registered so Bean Validation respects business time zone")
                .isNotNull();

        assertThat(clockProvider.getClock().getZone())
                .isEqualTo(ZoneId.of("America/Argentina/Buenos_Aires"));

        assertThat(validatorFactory.getClockProvider().getClock().getZone())
                .isEqualTo(ZoneId.of("America/Argentina/Buenos_Aires"));
    }

    @Test
    void acceptsSameDayCheckInUsingBusinessClock() {
        CreateReservationRequest request = new CreateReservationRequest();
        request.setLodgingId(1L);
        LocalDate todayInBusinessZone = LocalDate.now(businessClock);
        request.setCheckIn(todayInBusinessZone);
        request.setCheckOut(todayInBusinessZone.plusDays(2));
        request.setGuestPhone("+5491112345678");

        Set<ConstraintViolation<CreateReservationRequest>> violations =
                validatorFactory.getValidator().validate(request);
        assertThat(violations).noneMatch(v -> v.getPropertyPath().toString().equals("checkIn"));
    }

    @Autowired
    private Environment environment;

    @Test
    void rejectsLodgingLoopbackHttpWhenDevProfileIsInactive() {
        assertThat(environment.getActiveProfiles()).doesNotContain("dev");
        LodgingDTO lodging = new LodgingDTO();
        lodging.setName("Hotel Valido");
        lodging.setDescription("Desc");
        lodging.setAddress("Calle 123");
        lodging.setCity("Bariloche");
        lodging.setCountry("Argentina");
        lodging.setPhoneNumber("+54000");
        lodging.setEmail("hotel@test.com");
        lodging.setPricePerNight(new BigDecimal("100.00"));
        lodging.setMaxGuests(2);
        lodging.setImageUrls(List.of(
                "https://cdn.example.com/lodging.jpg",
                "/uploads/a.jpg",
                "http://localhost:8080/uploads/a.jpg"));

        Set<ConstraintViolation<LodgingDTO>> violations = validatorFactory.getValidator().validate(lodging);
        assertThat(violations)
                .anyMatch(v -> "http://localhost:8080/uploads/a.jpg".equals(v.getInvalidValue()))
                .noneMatch(v -> "https://cdn.example.com/lodging.jpg".equals(v.getInvalidValue())
                        || "/uploads/a.jpg".equals(v.getInvalidValue()));
    }
}
