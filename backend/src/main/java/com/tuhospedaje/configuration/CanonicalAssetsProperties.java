package com.tuhospedaje.configuration;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

/**
 * Root directory for local-only canonical lodging assets.
 *
 * <p>The property is intentionally a filesystem path rather than a classpath
 * resource. An explicitly configured root always wins. When it is unset, the
 * bundled {@code assets/canonical-lodging-images} directory is discovered only
 * from the repository root or {@code backend/}, and only when that checkout
 * is recognised by {@code backend/pom.xml}; no other ancestor is searched.</p>
 */
@ConfigurationProperties(prefix = "tuhospedaje.canonical-assets")
public record CanonicalAssetsProperties(Path root) {

    private static final String BACKEND = "backend";
    private static final Path BUNDLED = Path.of("assets", "canonical-lodging-images");

    public Optional<Path> resolveRoot(Path workingDirectory) {
        if (root != null && !root.toString().isBlank()) {
            return Optional.of(root);
        }
        Path cwd = workingDirectory.toAbsolutePath().normalize();
        Path parent = cwd.getParent();
        Optional<Path> fromRoot = bundledUnder(cwd);
        if (fromRoot.isPresent() || parent == null || cwd.getFileName() == null
                || !BACKEND.equals(cwd.getFileName().toString())) {
            return fromRoot;
        }
        return bundledUnder(parent);
    }

    private static Optional<Path> bundledUnder(Path repository) {
        Path assets = repository.resolve(BUNDLED);
        return Files.isRegularFile(repository.resolve(BACKEND).resolve("pom.xml")) && Files.isDirectory(assets)
                ? Optional.of(assets) : Optional.empty();
    }
}
