package com.tuhospedaje.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Constrains a representative-media field to an absolute {@code https} URL, a managed
 * relative path, or {@code null}. {@code allowDevLoopback} is a lodging-only opt-in:
 * when the sole active profile is {@code dev}, {@code http} is also accepted for host
 * {@code localhost} or {@code 127.0.0.1} and a {@code /uploads/} or
 * {@code /canonical-lodging-images/} path. Production and mixed profiles keep the
 * https rule. See {@link HttpsImageUrlValidator}.
 */
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = HttpsImageUrlValidator.class)
public @interface HttpsImageUrl {

    String message() default "La URL de la imagen debe ser una dirección https absoluta y válida";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    boolean allowDevLoopback() default false;
}
