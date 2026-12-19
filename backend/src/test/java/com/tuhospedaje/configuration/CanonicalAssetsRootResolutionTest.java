package com.tuhospedaje.configuration;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

/** Pure resolution rules; the working directory is always an explicit argument. */
class CanonicalAssetsRootResolutionTest {

    @TempDir
    Path tmp;

    private Path repository(Path base) throws IOException {
        Files.createDirectories(base.resolve("backend"));
        Files.createFile(base.resolve("backend/pom.xml"));
        Path assets = base.resolve("assets/canonical-lodging-images");
        Files.createDirectories(assets);
        return assets;
    }

    @Test
    void resolvesBundledAssetsFromRepositoryRoot() throws IOException {
        Path assets = repository(tmp.resolve("repo"));
        assertThat(new CanonicalAssetsProperties(null).resolveRoot(tmp.resolve("repo")))
                .contains(assets);
    }

    @Test
    void resolvesBundledAssetsFromBackendDirectory() throws IOException {
        Path assets = repository(tmp.resolve("repo"));
        assertThat(new CanonicalAssetsProperties(null).resolveRoot(tmp.resolve("repo/backend")))
                .contains(assets);
    }

    @Test
    void blankConfiguredRootFallsBackToDiscovery() throws IOException {
        Path assets = repository(tmp.resolve("repo"));
        assertThat(new CanonicalAssetsProperties(Path.of("")).resolveRoot(tmp.resolve("repo")))
                .contains(assets);
    }

    @Test
    void explicitRootAlwaysWinsOverDiscovery() throws IOException {
        repository(tmp.resolve("repo"));
        Path explicit = Files.createDirectories(tmp.resolve("elsewhere"));
        assertThat(new CanonicalAssetsProperties(explicit).resolveRoot(tmp.resolve("repo")))
                .contains(explicit);
    }

    @Test
    void doesNotServeUnrelatedAncestorDirectories() throws IOException {
        repository(tmp.resolve("ancestor"));
        Path nested = Files.createDirectories(tmp.resolve("ancestor/other/project"));
        Path backendLookalike = Files.createDirectories(tmp.resolve("ancestor/other/backend"));
        CanonicalAssetsProperties unset = new CanonicalAssetsProperties(null);
        assertThat(unset.resolveRoot(nested)).isEmpty();
        assertThat(unset.resolveRoot(backendLookalike)).isEmpty();
        assertThat(unset.resolveRoot(tmp.resolve("ancestor/other"))).isEmpty();
    }

    @Test
    void requiresProjectMarkerNextToAssets() throws IOException {
        Files.createDirectories(tmp.resolve("repo/assets/canonical-lodging-images"));
        Files.createDirectories(tmp.resolve("repo/backend"));
        assertThat(new CanonicalAssetsProperties(null).resolveRoot(tmp.resolve("repo")))
                .isEqualTo(Optional.empty());
        assertThat(new CanonicalAssetsProperties(null).resolveRoot(tmp.resolve("repo/backend")))
                .isEmpty();
    }
}
