package com.tuhospedaje.configuration;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.tomcat.autoconfigure.servlet.TomcatServletWebServerAutoConfiguration;
import org.springframework.boot.web.server.servlet.context.ServletWebServerApplicationContext;
import org.springframework.boot.webmvc.autoconfigure.DispatcherServletAutoConfiguration;
import org.springframework.boot.webmvc.autoconfigure.WebMvcAutoConfiguration;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.SystemEnvironmentPropertySource;

import java.io.IOException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Properties;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Real servlet container, real HTTP. The working directory is passed as the
 * {@code user.dir} property of the application only (never the JVM global). The
 * real {@code application.properties} expression for the root is kept, and the
 * variable it reads is supplied by a controlled source that replaces the OS
 * environment source, so neither the developer's environment nor the process cwd
 * influences the result.
 */
class CanonicalAssetsDefaultRootTest {

    private static final String ROOT_KEY = "tuhospedaje.canonical-assets.root";
    private static final String ROOT_ENV = "TUHOSPEDAJE_CANONICAL_ASSETS_ROOT";
    private static final String LODGING = "lodging-001-hotel-buenos-aires-centro/masters";

    @TempDir
    Path tmp;

    @Configuration(proxyBeanMethods = false)
    @Import({TomcatServletWebServerAutoConfiguration.class, DispatcherServletAutoConfiguration.class,
            WebMvcAutoConfiguration.class, CanonicalAssetsWebConfiguration.class})
    @EnableConfigurationProperties(CanonicalAssetsProperties.class)
    static class ServletApp {
    }

    /** backend/ of this checkout, derived from the compiled test location rather than the cwd. */
    private static Path backendDirectory() throws URISyntaxException {
        Path testClasses = Path.of(CanonicalAssetsDefaultRootTest.class
                .getProtectionDomain().getCodeSource().getLocation().toURI());
        return testClasses.getParent().getParent();
    }

    private static Path bundledMasters() throws URISyntaxException {
        return backendDirectory().getParent().resolve("assets/canonical-lodging-images").resolve(LODGING);
    }

    private static Path firstJpeg(Path directory) throws IOException {
        try (Stream<Path> files = Files.list(directory)) {
            return files.filter(p -> p.toString().endsWith(".jpg")).sorted().findFirst().orElseThrow();
        }
    }

    /** The unmodified root expression from src/main/resources/application.properties. */
    private static String mainRootExpression() throws Exception {
        Properties main = new Properties();
        try (var in = Files.newInputStream(backendDirectory().resolve("src/main/resources/application.properties"))) {
            main.load(in);
        }
        String expression = main.getProperty(ROOT_KEY);
        assertThat(expression).isNotBlank();
        return expression;
    }

    /** {@code override} is the controlled value of the env variable; empty means absent, not set to blank. */
    private ConfigurableApplicationContext start(String override, Path userDir) throws Exception {
        SpringApplication application = new SpringApplication(ServletApp.class);
        application.setWebApplicationType(WebApplicationType.SERVLET);
        application.setAdditionalProfiles("dev");
        application.setDefaultProperties(Map.of(ROOT_KEY, mainRootExpression()));
        // Replaces the OS environment source (same name, same relaxed binding) with a controlled one;
        // the variable is included only for the override, so the default branch uses the real fallback.
        application.addInitializers(context -> context.getEnvironment().getPropertySources().replace(
                StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                new SystemEnvironmentPropertySource(
                        StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                        override.isEmpty() ? Map.of() : Map.of(ROOT_ENV, override))));
        return application.run("--server.port=0", "--user.dir=" + userDir);
    }

    private static HttpResponse<byte[]> get(ConfigurableApplicationContext context, String path) throws Exception {
        int port = ((ServletWebServerApplicationContext) context).getWebServer().getPort();
        return HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).build(),
                HttpResponse.BodyHandlers.ofByteArray());
    }

    private void assertServesBundledFile(Path userDir) throws Exception {
        Path jpeg = firstJpeg(bundledMasters());
        try (ConfigurableApplicationContext context = start("", userDir)) {
            HttpResponse<byte[]> response = get(context,
                    "/canonical-lodging-images/" + LODGING + "/" + jpeg.getFileName());
            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(response.headers().firstValue("Content-Type")).hasValueSatisfying(
                    type -> assertThat(type).startsWith("image/jpeg"));
            assertThat(response.body()).isEqualTo(Files.readAllBytes(jpeg));
            assertThat(response.body()[0] & 0xFF).isEqualTo(0xFF);
            assertThat(response.body()[1] & 0xFF).isEqualTo(0xD8);
        }
    }

    @Test
    void servesBundledJpegWhenStartedFromBackendDirectory() throws Exception {
        assertServesBundledFile(backendDirectory());
    }

    @Test
    void servesBundledJpegWhenStartedFromRepositoryRoot() throws Exception {
        assertServesBundledFile(backendDirectory().getParent());
    }

    @Test
    void explicitRootOverridesBundledDefault() throws Exception {
        Path override = Files.createDirectories(tmp.resolve("override"));
        Path bundled = firstJpeg(bundledMasters());
        Path copy = Files.copy(bundled, Files.createDirectories(override.resolve("only-here")).resolve("fixture.jpg"));
        try (ConfigurableApplicationContext context = start(override.toString(), backendDirectory())) {
            HttpResponse<byte[]> served = get(context, "/canonical-lodging-images/only-here/fixture.jpg");
            assertThat(served.statusCode()).isEqualTo(200);
            assertThat(served.headers().firstValue("Content-Type")).hasValueSatisfying(
                    type -> assertThat(type).startsWith("image/jpeg"));
            assertThat(served.body()).isEqualTo(Files.readAllBytes(copy));
            assertThat(get(context, "/canonical-lodging-images/" + LODGING + "/" + bundled.getFileName())
                    .statusCode()).isEqualTo(404);
        }
    }
}
