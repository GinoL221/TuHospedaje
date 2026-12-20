package com.tuhospedaje.auth.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.function.Supplier;

/** Freezes time only in integration test contexts that explicitly import this configuration. */
@TestConfiguration(proxyBeanMethods = false)
public class FixedRateLimitClockConfiguration {

    @Bean
    @Primary
    Supplier<Clock> fixedRateLimitClock() {
        Clock fixed = Clock.fixed(Instant.now(), ZoneOffset.UTC);
        return () -> fixed;
    }
}
