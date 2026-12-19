package com.tuhospedaje.configuration;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.web.server.servlet.context.ServletWebServerApplicationContext;
import org.springframework.boot.tomcat.autoconfigure.servlet.TomcatServletWebServerAutoConfiguration;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Configuration;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Binds the real {@code application.properties} default (no override) inside a
 * servlet web application context, the same conversion path used by a direct
 * {@code spring-boot:run} / {@code java -jar} start from {@code backend/}.
 */
class CanonicalAssetsDefaultRootTest {

    private static final String KEY = "tuhospedaje.canonical-assets.root";
    private static final Path MAIN_PROPERTIES = Path.of("src/main/resources/application.properties");

    @Configuration(proxyBeanMethods = false)
    @Import(TomcatServletWebServerAutoConfiguration.class)
    @EnableConfigurationProperties(CanonicalAssetsProperties.class)
    static class PropertiesOnly {
    }

    @Test
    void bundledDefaultBindsInServletContextAndPointsToBundledJpegs() throws IOException {
        // The test classpath replaces application.properties, so feed the real main value.
        Properties main = new Properties();
        try (InputStream in = Files.newInputStream(MAIN_PROPERTIES)) {
            main.load(in);
        }
        String realDefault = main.getProperty(KEY);
        assertThat(realDefault).isNotBlank();

        SpringApplication application = new SpringApplication(PropertiesOnly.class);
        application.setWebApplicationType(WebApplicationType.SERVLET);
        try (ConfigurableApplicationContext context = application.run(
                "--server.port=0", "--" + KEY + "=" + realDefault)) {
            assertThat(context).isInstanceOf(ServletWebServerApplicationContext.class);
            Path root = context.getBean(CanonicalAssetsProperties.class).root();
            Path bundled = root.toAbsolutePath().normalize();
            assertThat(bundled.getFileName()).hasToString("canonical-lodging-images");
            assertThat(bundled.resolve("lodging-001-hotel-buenos-aires-centro/masters")).isDirectory();
        }
    }
}
