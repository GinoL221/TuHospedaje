package com.tuhospedaje.configuration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Path;

/**
 * Serves the canonical masters in the local {@code dev} profile, from the
 * configured root or the bundled repository directory (see
 * {@link CanonicalAssetsProperties#resolveRoot(Path)}).
 *
 * <p>Spring's resource handler resolves paths below the configured directory
 * and applies its normal resource/path traversal checks. The handler is not
 * enabled in production, where canonical assets must not be exposed from a
 * developer workstation filesystem.</p>
 */
@Configuration(proxyBeanMethods = false)
@Profile("dev")
public final class CanonicalAssetsWebConfiguration implements WebMvcConfigurer {

    private static final Logger log = LoggerFactory.getLogger(CanonicalAssetsWebConfiguration.class);

    private final CanonicalAssetsProperties properties;
    private final Environment environment;

    public CanonicalAssetsWebConfiguration(CanonicalAssetsProperties properties, Environment environment) {
        this.properties = properties;
        this.environment = environment;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        Path cwd = Path.of(environment.getProperty("user.dir", "."));
        Path root = properties.resolveRoot(cwd).orElse(null);
        if (root == null) {
            log.warn("Canonical lodging images are not served: set tuhospedaje.canonical-assets.root "
                    + "or start from the repository root or backend/");
            return;
        }
        String location = root.toAbsolutePath().normalize().toUri().toString();
        if (!location.endsWith("/")) {
            location += "/";
        }
        registry.addResourceHandler("/canonical-lodging-images/**")
                .addResourceLocations(location)
                .setCachePeriod(3600);
    }
}
