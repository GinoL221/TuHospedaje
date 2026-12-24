package com.tuhospedaje.configuration;

import jakarta.validation.constraints.AssertTrue;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Public portfolio demo. When enabled, {@link DemoModeFilter} blocks every write that is not
 * part of the guest journey and {@code GET /api/demo} publishes both shared accounts, so
 * their passwords are public by design and must not be used anywhere else.
 */
@Validated
@ConfigurationProperties(prefix = "app.demo")
public record DemoProperties(boolean enabled, @Nullable Account guest, @Nullable Account admin) {

    @AssertTrue(message = "an enabled demo needs the email and password of both accounts")
    public boolean isComplete() {
        return !enabled || (Account.isComplete(guest) && Account.isComplete(admin));
    }

    public record Account(@Nullable String email, @Nullable String password) {

        private static boolean isComplete(@Nullable Account account) {
            return account != null && account.email != null && !account.email.isBlank()
                    && account.password != null && !account.password.isBlank();
        }
    }
}
