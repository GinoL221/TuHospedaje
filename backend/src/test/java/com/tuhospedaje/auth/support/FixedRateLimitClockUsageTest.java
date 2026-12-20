package com.tuhospedaje.auth.support;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.platform.commons.annotation.Testable;
import org.springframework.beans.factory.annotation.AnnotatedBeanDefinition;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.context.annotation.Import;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.util.ClassUtils;

import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Guards the constraint documented on {@link FixedRateLimitClockConfiguration}: its frozen
 * clock never rolls the rate-limit window, so each importing class may run only one test.
 *
 * <p>Importers are classes under {@code com.tuhospedaje} whose own merged {@code @Import} metadata
 * names the configuration, so array, qualified and meta-annotated forms count. Test methods are
 * counted through the {@link Testable} meta-annotation ({@code @Test}, parameterized, repeated,
 * factory and template tests), including declared {@code @Nested} classes.
 *
 * <p>Known limits, deliberately not covered: it counts test methods rather than invocations (one
 * {@code @RepeatedTest(3)} or multi-argument {@code @ParameterizedTest} counts as one); it ignores
 * test methods and {@code @Import} inherited from a superclass; and it does not detect two importing
 * classes whose identical configuration would share one cached context.
 */
class FixedRateLimitClockUsageTest {

    @Test
    void everyImportingClassRunsExactlyOneTest() {
        List<Class<?>> importers = importingClasses();

        assertThat(importers)
                .as("The fixed rate-limit clock must still be used by the IP rate-limit tests")
                .isNotEmpty()
                .doesNotContain(FixedRateLimitClockUsageTest.class);
        for (Class<?> importer : importers) {
            assertThat(testCount(importer))
                    .as("%s shares one frozen rate-limit window; split extra tests into another class",
                            importer.getName())
                    .isEqualTo(1);
        }
    }

    private static List<Class<?>> importingClasses() {
        ClassPathScanningCandidateComponentProvider scanner =
                new ClassPathScanningCandidateComponentProvider(false) {
                    @Override
                    protected boolean isCandidateComponent(AnnotatedBeanDefinition definition) {
                        return true;
                    }
                };
        scanner.addIncludeFilter(new AnnotationTypeFilter(Import.class, true));
        return scanner.findCandidateComponents("com.tuhospedaje").stream()
                .map(BeanDefinition::getBeanClassName)
                .<Class<?>>map(name -> ClassUtils.resolveClassName(
                        name, FixedRateLimitClockUsageTest.class.getClassLoader()))
                .filter(FixedRateLimitClockUsageTest::importsFixedClock)
                .toList();
    }

    private static boolean importsFixedClock(Class<?> type) {
        return AnnotatedElementUtils.findAllMergedAnnotations(type, Import.class).stream()
                .flatMap(annotation -> Arrays.stream(annotation.value()))
                .anyMatch(FixedRateLimitClockConfiguration.class::equals);
    }

    private static long testCount(Class<?> type) {
        long direct = Arrays.stream(type.getDeclaredMethods())
                .filter(FixedRateLimitClockUsageTest::isTest)
                .count();
        long nested = Arrays.stream(type.getDeclaredClasses())
                .filter(inner -> inner.isAnnotationPresent(Nested.class))
                .mapToLong(FixedRateLimitClockUsageTest::testCount)
                .sum();
        return direct + nested;
    }

    private static boolean isTest(Method method) {
        return AnnotatedElementUtils.hasAnnotation(method, Testable.class);
    }
}
