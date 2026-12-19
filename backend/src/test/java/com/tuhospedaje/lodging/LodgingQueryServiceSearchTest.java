package com.tuhospedaje.lodging;

import com.tuhospedaje.repository.LodgingRepository;
import com.tuhospedaje.repository.RatingRepository;
import com.tuhospedaje.repository.ReservationRepository;
import com.tuhospedaje.service.impl.LodgingQueryServiceImpl;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class LodgingQueryServiceSearchTest {
    @ParameterizedTest
    @CsvSource({
            "2030-01-01,           , 200, 100, error.search.dates.required",
            "          , 2030-01-01,    ,    , error.search.dates.required",
            "2030-01-02, 2030-01-01, 200, 100, error.search.dates.order",
            "2030-01-01, 2030-01-01,    ,    , error.search.dates.order",
            "          ,           , 200, 100, error.search.price.range"
    })
    void rejectsInvalidFiltersBeforeQuerying(LocalDate checkIn, LocalDate checkOut,
                                             BigDecimal minPrice, BigDecimal maxPrice, String key) {
        var lodgings = mock(LodgingRepository.class);
        var reservations = mock(ReservationRepository.class);
        var ratings = mock(RatingRepository.class);
        var service = new LodgingQueryServiceImpl(lodgings, reservations, ratings);

        assertThatIllegalArgumentException().isThrownBy(() ->
                service.search(null, checkIn, checkOut, null, null, minPrice, maxPrice, 0, 9))
                .withMessage(key);
        verifyNoInteractions(lodgings, reservations, ratings);
    }
}
