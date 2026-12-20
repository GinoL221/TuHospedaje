package com.tuhospedaje.auth.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.function.Supplier;

/**
 * Freezes time only in integration test contexts that explicitly import this configuration.
 *
 * <p>The instant is captured once per Spring context, so the rate-limit window never rolls over and
 * its counters accumulate across every test that reuses the cached context. Each importing class must
 * therefore hold exactly one test; {@link FixedRateLimitClockUsageTest} checks the common cases and
 * lists its known limits.
 *
 * <p>The {@code @Primary} supplier also replaces the clock for every other {@code Supplier<Clock>}
 * consumer in those contexts (for example session logic). Importing classes keep refresh sessions
 * disabled, and session and refresh behaviour is covered with the real clock in their own tests.
 */
@TestConfiguration(proxyBeanMethods = false)
public class FixedRateLimitClockConfiguration {

    @Bean
    @Primary
    Supplier<Clock> fixedRateLimitClock() {
        Clock fixed = Clock.fixed(Instant.now(), ZoneOffset.UTC);
        return () -> fixed;
    }
}
