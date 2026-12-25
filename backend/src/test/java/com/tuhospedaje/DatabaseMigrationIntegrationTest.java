package com.tuhospedaje;

import com.tuhospedaje.configuration.JwtSecretValidationTest;
import com.tuhospedaje.configuration.TestcontainersConfiguration;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.testcontainers.mariadb.MariaDBContainer;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class DatabaseMigrationIntegrationTest {

    private static final String WILDCARD_HOST = "%";
    private static final String TEMPORARY_DDL_DML_PRIVILEGES =
            "SELECT, INSERT, UPDATE, DELETE, CREATE, CREATE TEMPORARY TABLES, ALTER, DROP, INDEX, REFERENCES";
    private static final String DEV_ADMIN_PASSWORD = "local-dev-admin-password";
    private final String validDevAdminPasswordHash = new BCryptPasswordEncoder(14).encode(DEV_ADMIN_PASSWORD);
    private static final String DEV_GUEST_PASSWORD = "local-dev-guest-password";
    private final String validDevGuestPasswordHash = new BCryptPasswordEncoder(10).encode(DEV_GUEST_PASSWORD);

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private MariaDBContainer mariadbContainer;

    @TempDir
    private Path isolatedConfigRoot;

    private Set<String> copiedConfigurationArtifacts = Set.of();

    @Test
    void migratesAnEmptyDatabaseThroughFlywayAndDoesNotLoadDemoData() {
        Integer historyTableCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM information_schema.tables
                WHERE table_schema = DATABASE() AND table_name = 'flyway_schema_history'
                """, Integer.class);

        Integer userCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Integer.class);
        Integer lodgingCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodgings", Integer.class);

        assertThat(historyTableCount).isEqualTo(1);
        assertThat(userCount).isZero();
        assertThat(lodgingCount).isZero();
    }

    @Test
    void startsTheActualDefaultProfileWithoutDemoData() {
        assertActualProfileStartupHasNoDemoData();
    }

    @Test
    void startsTheActualProductionProfileWithoutDemoData() {
        assertActualProfileStartupHasNoDemoData("prod");
    }

    @Test
    void keepsTheExplicitProductionProfileWhenInjectedLocalEnvSelectsDevelopment() throws IOException {
        ProbeDatabase probe = createProbeDatabase("dev_profile_env_probe");
        Path testOwnedEnvironmentFile = writeTestOwnedEnvironmentFile(probe);
        Path isolatedConfigDirectory = createIsolatedProductionConfigDirectory(testOwnedEnvironmentFile,
                IsolationFailurePoint.NONE);
        try {
            assertThat(Files.readString(isolatedConfigDirectory.resolve("application.properties")))
                    .contains("spring.config.import=optional:" + testOwnedEnvironmentFile.toUri() + "[.properties]");

            try (ConfigurableApplicationContext context = startIsolatedProfileContext(
                    isolatedConfigDirectory, probe)) {
                assertThat(context.getEnvironment().getProperty("spring.profiles.active")).isEqualTo("dev");
            }

            try (ConfigurableApplicationContext context = new SpringApplicationBuilder(BackendApplication.class)
                    .properties(
                            "spring.main.web-application-type=none",
                            "spring.config.location=" + isolatedConfigDirectory.toUri()
                    )
                    .initializers(applicationContext -> applicationContext.getEnvironment().getPropertySources().addFirst(
                            testOwnedRequiredProperties()))
                    .run(
                            "--spring.profiles.active=prod",
                            "--spring.datasource.url=" + probe.jdbcUrl(),
                            "--spring.datasource.username=" + probe.username(),
                            "--spring.datasource.password=" + probe.password()
                    )) {
                JdbcTemplate probeJdbcTemplate = context.getBean(JdbcTemplate.class);
                assertThat(context.getEnvironment().getActiveProfiles()).containsExactly("prod");
                assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Integer.class)).isZero();
                assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodgings", Integer.class)).isZero();
            }
        } finally {
            dropProbeDatabase(probe);
            Files.deleteIfExists(testOwnedEnvironmentFile);
        }
    }

    @Test
    void createsACompleteSanitizedProductionConfigurationCopy() throws IOException {
        Path isolatedConfigDirectory = createIsolatedProductionConfigDirectory();
        Path mainResourcesDirectory = Path.of("src/main/resources").toAbsolutePath();

        assertThat(applicationPropertyFileNames(isolatedConfigDirectory))
                .isEqualTo(applicationPropertyFileNames(mainResourcesDirectory));
        assertThat(Files.readAllBytes(isolatedConfigDirectory.resolve("application-dev.properties")))
                .isEqualTo(Files.readAllBytes(mainResourcesDirectory.resolve("application-dev.properties")));
        assertThat(Files.readAllBytes(isolatedConfigDirectory.resolve("application-prod.properties")))
                .isEqualTo(Files.readAllBytes(mainResourcesDirectory.resolve("application-prod.properties")));

        String sourceBaseConfiguration = Files.readString(mainResourcesDirectory.resolve("application.properties"));
        String isolatedBaseConfiguration = Files.readString(isolatedConfigDirectory.resolve("application.properties"));
        assertThat(sourceBaseConfiguration.lines()
                .filter(line -> line.startsWith("spring.config.import="))
                .count()).isEqualTo(1);
        assertThat(isolatedBaseConfiguration).doesNotContain("spring.config.import=");
        assertThat(isolatedBaseConfiguration).isEqualTo(sourceBaseConfiguration.replace(
                "spring.config.import=optional:file:.env[.properties]\n", ""));
    }

    @Test
    void keepsDevelopmentAndDefaultProfileStartupsSchemaOnly() {
        assertActualDevelopmentProfileStartupHasNoDemoData();
        assertActualProfileStartupHasNoDemoData();
    }

    @Test
    void loadsCanonicalDemoDataOnlyWithExplicitSeedOptIn() {
        runExplicitDevelopmentSeedProbe(createProbeDatabase("explicit_dev_seed_probe"), IsolationFailurePoint.NONE);
    }

    @Test
    void cleansExplicitSeedProbeAfterSuccessfulSeedRun() {
        ProbeDatabase probe = createProbeDatabase("explicit_dev_seed_probe");
        runExplicitDevelopmentSeedProbe(probe, IsolationFailurePoint.NONE);

        assertThat(probeArtifactsExist(probe)).isFalse();
    }

    @Test
    void cleansExplicitSeedProbeWhenIsolationPreparationFails() {
        ProbeDatabase probe = createProbeDatabase("failed_isolation_seed_probe");
        ProbeDatabase unrelatedProbe = createProbeDatabase("unrelated_cleanup_sentinel");
        String originalAmbientProfile = System.getProperty("spring.profiles.active");
        System.setProperty("spring.profiles.active", "ambient-profile-sentinel");
        try {
            assertThatThrownBy(() -> runExplicitDevelopmentSeedProbe(
                    probe, IsolationFailurePoint.AFTER_BASE_CONFIG_COPY))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessage("Forced isolated configuration preparation failure");

            assertThat(copiedConfigurationArtifacts)
                    .containsExactly("application.properties");
            assertThat(probeArtifactsExist(probe)).isFalse();
            assertThat(probeArtifactsExist(unrelatedProbe)).isTrue();
            assertThat(System.getProperty("spring.profiles.active")).isEqualTo("ambient-profile-sentinel");
            assertThat(isolatedConfigRoot).isEmptyDirectory();
        } finally {
            restoreSystemProperty("spring.profiles.active", originalAmbientProfile);
            dropProbeDatabase(probe);
            dropProbeDatabase(unrelatedProbe);
        }
    }

    private void runExplicitDevelopmentSeedProbe(ProbeDatabase probe, IsolationFailurePoint failurePoint) {
        try {
            Path isolatedConfigDirectory = createIsolatedProductionConfigDirectory(failurePoint);
            try (ConfigurableApplicationContext context = new SpringApplicationBuilder(BackendApplication.class)
                .profiles("dev")
                .properties(
                        "spring.main.web-application-type=none",
                        "spring.config.location=" + isolatedConfigDirectory.toUri()
                )
                .run(
                        "--app.jwt.secret=" + JwtSecretValidationTest.VALID_TEST_SECRET,
                        "--spring.datasource.url=" + probe.jdbcUrl(),
                        "--spring.datasource.username=" + probe.username(),
                        "--spring.datasource.password=" + probe.password(),
                        "--spring.flyway.locations=classpath:db/migration,classpath:db/dev",
                        "--spring.flyway.placeholders.dev_admin_password_hash=" + validDevAdminPasswordHash(),
                        "--spring.flyway.placeholders.dev_guest_password_hash=" + validDevGuestPasswordHash,
                        "--tuhospedaje.email.welcome.public-base-url=https://app.test"
                )) {
            JdbcTemplate probeJdbcTemplate = context.getBean(JdbcTemplate.class);
            assertThat(context.getEnvironment().getActiveProfiles()).containsExactly("dev");
assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM flyway_schema_history", Integer.class)).isEqualTo(20);
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM categories", Integer.class)).isEqualTo(6);
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM features", Integer.class)).isEqualTo(8);
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM policies", Integer.class)).isEqualTo(6);
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Integer.class)).isEqualTo(5);
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodgings", Integer.class)).isEqualTo(38);
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodging_images", Integer.class)).isEqualTo(190);
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodging_features", Integer.class)).isEqualTo(154);
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodging_policies", Integer.class)).isEqualTo(161);
            assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM categories WHERE id = 6 AND name = 'Glamping'", Integer.class)).isEqualTo(1);
            assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM features WHERE id = 8 AND name = 'Cocina equipada'", Integer.class)).isEqualTo(1);
            assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM policies WHERE id = 6 AND name = 'Fiestas'", Integer.class)).isEqualTo(1);
            assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM users WHERE id = 1 AND email = 'admin@tuhospedaje.com' AND role = 'ADMIN'",
                    Integer.class)).isEqualTo(1);
            assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT password FROM users WHERE id = 1", String.class)).isEqualTo(validDevAdminPasswordHash());
            assertThat(new BCryptPasswordEncoder().matches(
                    validDevAdminPassword(),
                    probeJdbcTemplate.queryForObject("SELECT password FROM users WHERE id = 1", String.class)))
                    .isTrue();
            assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM users WHERE email = 'huesped@tuhospedaje.com' AND role = 'USER' AND enabled = TRUE",
                    Integer.class)).isEqualTo(1);
            assertThat(new BCryptPasswordEncoder().matches(
                    DEV_GUEST_PASSWORD,
                    probeJdbcTemplate.queryForObject(
                            "SELECT password FROM users WHERE email = 'huesped@tuhospedaje.com'", String.class)))
                    .isTrue();
            assertCanonicalSeedManifest(probeJdbcTemplate);
            assertDemoStaysForRatingAndCalendar(probeJdbcTemplate);
            assertTwoReviewsPerLodgingFromFinishedStays(probeJdbcTemplate);
            }
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void skipsDemoStaysWhenExistingReservationUsesSameNotesText() {
        assertDemoStaysSkippedForExistingActivity("huesped@tuhospedaje.com",
                "Demo: estadía finalizada y valorada");
    }

    @Test
    void skipsDemoStaysWhenAnotherUserAlreadyHasReservations() {
        assertDemoStaysSkippedForExistingActivity("admin@tuhospedaje.com", null);
    }

    private void assertDemoStaysSkippedForExistingActivity(String ownerEmail, String notes) {
        ProbeDatabase probe = createProbeDatabase("dev_existing_volume_probe");
        try {
            Flyway.configure()
                    .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                    .locations("classpath:db/migration", "classpath:db/dev")
                    .placeholders(Map.of(
                            "dev_admin_password_hash", validDevAdminPasswordHash(),
                            "dev_guest_password_hash", validDevGuestPasswordHash))
                    .target("13")
                    .load()
                    .migrate();
            JdbcTemplate template = jdbcTemplateFor(probe);
            template.update("""
                    INSERT INTO reservations (check_in, check_out, total_price, lodging_id, user_id, version,
                                              guest_email, guest_name, guest_phone, status, notes)
                    SELECT DATE '2030-01-10', DATE '2030-01-12', 10.00, 1, id, 0,
                           email, 'Existing', '+5400000000', 'CONFIRMED', ?
                    FROM users WHERE email = ?
                    """, notes, ownerEmail);
            List<String> appliedChecksums = template.queryForList(
                    "SELECT CONCAT(version, ':', checksum) FROM flyway_schema_history WHERE version IS NOT NULL ORDER BY installed_rank",
                    String.class);

            configuredDevSeedFlyway(probe, validDevAdminPasswordHash()).migrate();

            assertThat(template.queryForObject("SELECT COUNT(*) FROM reservations", Integer.class)).isEqualTo(1);
            assertThat(template.queryForObject("SELECT COUNT(*) FROM ratings", Integer.class)).isZero();
            assertThat(template.queryForList(
                    "SELECT CONCAT(version, ':', checksum) FROM flyway_schema_history WHERE version IS NOT NULL AND version NOT IN ('13.9002', '13.9003', '13.9004', '13.9005', '13.9006') ORDER BY installed_rank",
                    String.class)).isEqualTo(appliedChecksums);
            assertThat(template.queryForObject(
                    "SELECT COUNT(*) FROM flyway_schema_history WHERE version IN ('13.9002', '13.9003', '13.9004', '13.9005', '13.9006') AND success = 1",
                    Integer.class)).isEqualTo(5);
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void addsDemoReviewsOnlyOnPristineDemoStaysAndKeepsExistingRows() {
        ProbeDatabase probe = createProbeDatabase("dev_demo_reviews_probe");
        try {
            migrateDevSeedTo(probe, "13.9002");
            JdbcTemplate template = jdbcTemplateFor(probe);
            List<String> before = template.queryForList(
                    "SELECT CONCAT_WS('|', id, lodging_id, check_in, check_out, total_price, created_at) FROM reservations ORDER BY id",
                    String.class);
            List<String> ratingsBefore = template.queryForList(
                    "SELECT CONCAT_WS('|', id, lodging_id, score, comment, created_at) FROM ratings ORDER BY id", String.class);
            assertThat(before).hasSize(4);

            migrateDevSeedTo(probe, "13.9004");

            assertThat(template.queryForList(
                    "SELECT CONCAT_WS('|', id, lodging_id, check_in, check_out, total_price, created_at) FROM reservations ORDER BY id LIMIT 4",
                    String.class)).isEqualTo(before);
            assertThat(template.queryForList(
                    "SELECT CONCAT_WS('|', id, lodging_id, score, comment, created_at) FROM ratings ORDER BY id LIMIT 2",
                    String.class)).isEqualTo(ratingsBefore);
            assertThat(template.queryForObject("SELECT COUNT(*) FROM reservations", Integer.class)).isEqualTo(7);
            assertThat(template.queryForObject("SELECT COUNT(*) FROM ratings", Integer.class)).isEqualTo(5);
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void skipsDemoReviewsWhenDemoStaysHaveExtraActivity() {
        ProbeDatabase probe = createProbeDatabase("dev_demo_reviews_skip_probe");
        try {
            migrateDevSeedTo(probe, "13.9002");
            JdbcTemplate template = jdbcTemplateFor(probe);
            template.update("""
                    INSERT INTO reservations (check_in, check_out, total_price, lodging_id, user_id, version,
                                              guest_email, guest_name, guest_phone, status)
                    SELECT DATE '2030-01-10', DATE '2030-01-12', 10.00, 9, id, 0,
                           email, 'Extra', '+5400000000', 'CONFIRMED'
                    FROM users WHERE email = 'admin@tuhospedaje.com'
                    """);

            configuredDevSeedFlyway(probe, validDevAdminPasswordHash()).migrate();

            assertThat(template.queryForObject("SELECT COUNT(*) FROM reservations", Integer.class)).isEqualTo(5);
            assertThat(template.queryForObject("SELECT COUNT(*) FROM ratings", Integer.class)).isEqualTo(2);
            assertThat(template.queryForObject(
                    "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '13.9003' AND success = 1",
                    Integer.class)).isEqualTo(1);
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void skipsAdditionalReviewersWhenTheDemoHasExtraActivity() {
        ProbeDatabase probe = createProbeDatabase("dev_demo_more_reviews_skip_probe");
        try {
            migrateDevSeedTo(probe, "13.9005");
            JdbcTemplate template = jdbcTemplateFor(probe);
            template.update("""
                    INSERT INTO ratings (score, comment, created_at, lodging_id, user_id)
                    SELECT 4, 'Mine', NOW(), 3, id FROM users WHERE email = 'huesped@tuhospedaje.com'
                    """);

            configuredDevSeedFlyway(probe, validDevAdminPasswordHash()).migrate();

            assertThat(template.queryForObject("SELECT COUNT(*) FROM users", Integer.class)).isEqualTo(2);
            assertThat(template.queryForObject("SELECT COUNT(*) FROM reservations", Integer.class)).isEqualTo(7);
            assertThat(template.queryForObject("SELECT COUNT(*) FROM ratings", Integer.class)).isEqualTo(6);
            assertThat(template.queryForObject(
                    "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '13.9006' AND success = 1",
                    Integer.class)).isEqualTo(1);
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void updatesOnlyUneditedOriginalDemoPricesAndPreservesReservations() {
        ProbeDatabase probe = createProbeDatabase("dev_demo_prices_probe");
        try {
            migrateDevSeedTo(probe, "13.9003");
            JdbcTemplate template = jdbcTemplateFor(probe);
            template.update("UPDATE lodgings SET version = 1 WHERE id = 1");
            template.update("UPDATE lodgings SET price_per_night = 123.45 WHERE id = 2");
            template.update("UPDATE lodgings SET name = 'Changed identity' WHERE id = 3");
            template.update("UPDATE lodgings SET email = 'changed@example.com' WHERE id = 4");
            template.update("""
                    INSERT INTO lodgings (id, name, address, city, country, phone_number, email, price_per_night, max_guests, version)
                    VALUES (100, 'Added', 'Address', 'City', 'Argentina', '+54000000000', 'added@example.com', 150.00, 2, 0)
                    """);
            List<Map<String, Object>> before = template.queryForList("SELECT * FROM lodgings ORDER BY id");
            List<Map<String, Object>> reservations = template.queryForList("SELECT * FROM reservations ORDER BY id");
            List<Map<String, Object>> ratings = template.queryForList("SELECT * FROM ratings ORDER BY id");
            List<String> history = template.queryForList("SELECT CONCAT(version, ':', checksum) FROM flyway_schema_history WHERE version IS NOT NULL ORDER BY installed_rank", String.class);

            migrateDevSeedTo(probe, "13.9004");

            List<Map<String, Object>> after = template.queryForList("SELECT * FROM lodgings ORDER BY id");
            assertThat(after).hasSize(39);
            for (int i = 0; i < before.size(); i++) {
                Map<String, Object> expected = new java.util.LinkedHashMap<>(before.get(i));
                if (i >= 4 && i < 38) {
                    expected.put("price_per_night", ((BigDecimal) expected.get("price_per_night")).multiply(new BigDecimal("1000")));
                }
                assertThat(after.get(i)).as("lodging %s", i + 1).isEqualTo(expected);
            }
            assertThat(template.queryForList("SELECT * FROM reservations ORDER BY id")).isEqualTo(reservations);
            assertThat(template.queryForList("SELECT * FROM ratings ORDER BY id")).isEqualTo(ratings);
            assertThat(template.queryForList("SELECT CONCAT(version, ':', checksum) FROM flyway_schema_history WHERE version IS NOT NULL AND version <> '13.9004' ORDER BY installed_rank", String.class)).isEqualTo(history);
            assertThat(template.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE version = '13.9004' AND success = 1", Integer.class)).isEqualTo(1);
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void rescalesOnlySeededTotalsLeftAtTheOldNightlyPrice() {
        ProbeDatabase probe = createProbeDatabase("dev_demo_totals_probe");
        try {
            migrateDevSeedTo(probe, "13.9004");
            JdbcTemplate template = jdbcTemplateFor(probe);
            String mismatched = "SELECT COUNT(*) FROM reservations r JOIN lodgings l ON l.id = r.lodging_id"
                    + " WHERE r.total_price <> DATEDIFF(r.check_out, r.check_in) * l.price_per_night";
            assertThat(template.queryForObject(mismatched, Integer.class)).isEqualTo(7);
            Long lastSeeded = template.queryForObject("SELECT MAX(id) FROM reservations", Long.class);
            // Same guest and lodging, neither one computed from the old price.
            template.update("""
                    INSERT INTO reservations (check_in, check_out, total_price, lodging_id, user_id, version,
                                              guest_email, guest_name, guest_phone, status)
                    SELECT DATE '2030-01-10', DATE '2030-01-12', t.total, 1, u.id, 0,
                           u.email, 'Huésped Demo', '+5491100000000', 'CONFIRMED'
                    FROM users u
                    JOIN (SELECT 300000.00 AS total UNION ALL SELECT 999.00) t
                    WHERE u.email = 'huesped@tuhospedaje.com'
                    """);
            // An old-price total that does not belong to the seed.
            template.update("""
                    INSERT INTO reservations (check_in, check_out, total_price, lodging_id, user_id, version,
                                              guest_email, guest_name, guest_phone, status)
                    SELECT DATE '2030-02-10', DATE '2030-02-12', 300.00, 1, id, 0,
                           email, 'Someone else', '+5400000000', 'CONFIRMED'
                    FROM users WHERE email = 'admin@tuhospedaje.com'
                    """);
            String others = "SELECT * FROM reservations WHERE id > " + lastSeeded + " ORDER BY id";
            List<Map<String, Object>> untouched = template.queryForList(others);

            configuredDevSeedFlyway(probe, validDevAdminPasswordHash()).migrate();

            assertThat(template.queryForObject(mismatched + " AND r.id <= " + lastSeeded, Integer.class)).isZero();
            assertThat(template.queryForList(others)).isEqualTo(untouched);
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void leavesOriginalPricesUnchangedWithoutSuccessfulSeedHistory() throws SQLException {
        ProbeDatabase probe = createProbeDatabase("dev_prices_no_seed_probe");
        try {
            prepareOriginalPriceProbe(probe);
            JdbcTemplate template = jdbcTemplateFor(probe);
            List<Map<String, Object>> before = template.queryForList("SELECT * FROM lodgings ORDER BY id");
            assertThat(before).hasSize(1);
            assertThat(template.queryForObject("SELECT price_per_night FROM lodgings WHERE id = 1", BigDecimal.class))
                    .isEqualByComparingTo("150.00");
            assertThat(template.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE version = '1.9000' AND success = 1", Integer.class)).isZero();

            executeDemoPricesScript(probe);

            assertThat(template.queryForList("SELECT * FROM lodgings ORDER BY id")).isEqualTo(before);
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void rejectsDemoPricesOnMixedProductionAndStagingSchemasBeforeWrites() throws SQLException {
        for (String prefix : List.of("dev_prod_prices_probe", "staging_dev_prices_probe")) {
            ProbeDatabase probe = createProbeDatabase(prefix);
            try {
                prepareOriginalPriceProbe(probe);
                JdbcTemplate template = jdbcTemplateFor(probe);
                template.update("""
                        INSERT INTO flyway_schema_history
                            (installed_rank, version, description, type, script, installed_by, execution_time, success)
                        VALUES (100, '1.9000', 'dev demo data', 'SQL', 'V1_9000__dev_demo_data.sql', 'test', 0, 1)
                        """);
                List<Map<String, Object>> before = template.queryForList("SELECT * FROM lodgings ORDER BY id");
                assertThat(before).hasSize(1);
                assertThat(template.queryForObject("SELECT price_per_night FROM lodgings WHERE id = 1", BigDecimal.class))
                        .isEqualByComparingTo("150.00");
                assertThat(template.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE version = '1.9000' AND script = 'V1_9000__dev_demo_data.sql' AND success = 1", Integer.class)).isEqualTo(1);

                assertThatThrownBy(() -> executeDemoPricesScript(probe))
                        .hasStackTraceContaining("chk_dev_prices_database_name");
                assertThat(template.queryForList("SELECT * FROM lodgings ORDER BY id")).isEqualTo(before);
            } finally {
                dropProbeDatabase(probe);
            }
        }
    }

    private void prepareOriginalPriceProbe(ProbeDatabase probe) {
        Flyway.configure().dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                .locations("classpath:db/migration").load().migrate();
        jdbcTemplateFor(probe).update("""
                INSERT INTO lodgings (id, name, address, city, country, phone_number, email, price_per_night, max_guests, version)
                VALUES (1, 'Hotel Buenos Aires Centro', 'Address', 'City', 'Argentina', '+54000000000',
                        'centro@hotelba.com', 150.00, 2, 0)
                """);
    }

    private void executeDemoPricesScript(ProbeDatabase probe) throws SQLException {
        try (Connection connection = DriverManager.getConnection(probe.jdbcUrl(), probe.username(), probe.password())) {
            ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/dev/V13_9004__dev_demo_prices.sql"));
        }
    }

    private void migrateDevSeedTo(ProbeDatabase probe, String target) {
        Flyway.configure()
                .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                .locations("classpath:db/migration", "classpath:db/dev")
                .placeholders(Map.of(
                        "dev_admin_password_hash", validDevAdminPasswordHash(),
                        "dev_guest_password_hash", validDevGuestPasswordHash))
                .target(target)
                .load()
                .migrate();
    }

    private void assertDemoStaysForRatingAndCalendar(JdbcTemplate template) {
        String guest = "(SELECT id FROM users WHERE email = 'huesped@tuhospedaje.com')";
        assertThat(template.queryForObject(
                "SELECT COUNT(*) FROM reservations WHERE user_id = " + guest + " AND status = 'CONFIRMED' AND notes IS NULL",
                Integer.class)).isEqualTo(7);
        // Same predicate as RatingServiceImpl.isEligible: CONFIRMED and check_out before today.
        assertThat(template.queryForList(
                "SELECT l.name FROM reservations r JOIN lodgings l ON l.id = r.lodging_id"
                        + " WHERE r.user_id = " + guest + " AND r.status = 'CONFIRMED' AND r.check_out < CURDATE() - INTERVAL 2 DAY"
                        + " AND NOT EXISTS (SELECT 1 FROM ratings g WHERE g.user_id = r.user_id AND g.lodging_id = r.lodging_id)",
                String.class)).as("finished stay pending rating").containsExactly("Departamento Palermo Soho");
        assertThat(template.queryForList(
                "SELECT CONCAT(l.name, '|', g.score, '|', g.comment) FROM ratings g"
                        + " JOIN lodgings l ON l.id = g.lodging_id"
                        + " JOIN reservations r ON r.user_id = g.user_id AND r.lodging_id = g.lodging_id"
                        + " WHERE g.user_id = " + guest + " AND r.status = 'CONFIRMED' AND r.check_out < CURDATE() - INTERVAL 2 DAY"
                        + " ORDER BY g.score DESC, g.lodging_id",
                String.class)).as("five rated finished stays").containsExactly(
                "Hotel Buenos Aires Centro|5|Excelente estadía, todo tal como en las fotos.",
                "Cabaña del Lago|5|Muelle privado y kayaks incluidos: una experiencia inolvidable.",
                "Hotel Internacional|4|Muy buen servicio y pileta climatizada, volveríamos.",
                "Cabaña Los Arrayanes|3|Buena ubicación, pero la limpieza podría mejorar.",
                "Cabaña El Mirador|2|La vista es hermosa, pero la calefacción no funcionaba bien.");
        assertThat(template.queryForList(
                "SELECT l.name FROM reservations r JOIN lodgings l ON l.id = r.lodging_id"
                        + " WHERE r.status = 'CONFIRMED' AND r.check_in > CURDATE() + INTERVAL 2 DAY",
                String.class)).as("future occupied calendar days").containsExactly("Hostel Córdoba Backpackers");
        assertThat(template.queryForObject(
                "SELECT COUNT(*) FROM reservations WHERE check_out <= check_in", Integer.class)).isZero();
    }

    @Test
    void rejectsExplicitSeedOnNonDevelopmentAndMixedProductionDatabasesBeforeWrites() {
        for (String databaseName : new String[]{"customer_database", "dev_prod_seed_probe"}) {
            ProbeDatabase probe = createProbeDatabase(databaseName);
            try {
                assertThatThrownBy(() -> configuredDevSeedFlyway(probe, validDevAdminPasswordHash()).migrate())
                        .hasMessageContaining("chk_dev_seed_database_name");
                assertSeedOwnedTablesAreEmpty(jdbcTemplateFor(probe));
            } finally {
                dropProbeDatabase(probe);
            }
        }
    }

    @Test
    void rejectsWeakAndMalformedBcryptHashesBeforeWrites() {
        for (String invalidHash : new String[]{
                "$2a$09$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
                "$2x$14$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
        }) {
            ProbeDatabase probe = createProbeDatabase("dev_invalid_hash_probe");
            try {
                assertThatThrownBy(() -> configuredDevSeedFlyway(probe, invalidHash).migrate())
                        .hasMessageContaining("chk_dev_seed_bcrypt_hash");
                assertSeedOwnedTablesAreEmpty(jdbcTemplateFor(probe));
            } finally {
                dropProbeDatabase(probe);
            }
        }
    }

    @Test
    void rejectsMissingOrMalformedGuestBcryptHashWithoutInsertingTheGuest() {
        for (String invalidGuestHash : new String[]{
                "",
                "$2a$09$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
        }) {
            ProbeDatabase probe = createProbeDatabase("dev_invalid_guest_hash_probe");
            try {
                assertThatThrownBy(() -> configuredDevSeedFlyway(
                        probe, validDevAdminPasswordHash(), invalidGuestHash).migrate())
                        .hasMessageContaining("chk_dev_seed_guest_bcrypt_hash");
                assertThat(jdbcTemplateFor(probe).queryForObject(
                        "SELECT COUNT(*) FROM users WHERE role = 'USER'", Integer.class)).isZero();
            } finally {
                dropProbeDatabase(probe);
            }
        }
    }

    @Test
    void rejectsExplicitSeedOptInWithoutAnAdminPasswordHash() {
        ProbeDatabase probe = createProbeDatabase("missing_dev_seed_hash_probe");
        try {
            Flyway flyway = configuredDevSeedFlyway(probe, "");

            assertThatThrownBy(flyway::migrate)
                    .hasMessageContaining("chk_dev_seed_bcrypt_hash");

            JdbcTemplate probeJdbcTemplate = jdbcTemplateFor(probe);
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Integer.class)).isZero();
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodgings", Integer.class)).isZero();
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void rejectsSeedCollisionDuringPreflightBeforePersistentWrites() {
        ProbeDatabase probe = createProbeDatabase("dev_seed_collision_probe");
        try {
            Flyway.configure()
                    .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                    .locations("classpath:db/migration")
                    .load()
                    .migrate();
            JdbcTemplate probeJdbcTemplate = jdbcTemplateFor(probe);
            probeJdbcTemplate.update("""
                    INSERT INTO lodgings
                        (id, name, description, address, city, country, phone_number, email,
                         category_id, price_per_night, max_guests)
                    VALUES (1, 'Existing lodging', 'Not demo data', 'Existing address', 'Existing city',
                            'Argentina', '+54000000000', 'existing@example.com', NULL, 99.00, 2)
                    """);

            assertThatThrownBy(() -> configuredDevSeedFlyway(probe, validDevAdminPasswordHash()).migrate())
                    .hasMessageContaining("chk_dev_seed_tables_empty");

            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM categories", Integer.class)).isZero();
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM features", Integer.class)).isZero();
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM policies", Integer.class)).isZero();
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Integer.class)).isZero();
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodgings", Integer.class)).isEqualTo(1);
            assertThat(probeJdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodging_images", Integer.class)).isZero();
            assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM lodging_images WHERE lodging_id = 1", Integer.class)).isZero();
            assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM lodging_features WHERE lodging_id = 1", Integer.class)).isZero();
            assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM lodging_policies WHERE lodging_id = 1", Integer.class)).isZero();
            assertThat(probeJdbcTemplate.queryForObject(
                    "SELECT name FROM lodgings WHERE id = 1", String.class)).isEqualTo("Existing lodging");

        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void migratesAndValidatesTheProductionChainInAnIndependentSecondMariaDbContainer() {
        try (MariaDBContainer independentContainer = new MariaDBContainer("mariadb:10.11")
                .withDatabaseName("independent_v1_probe")
                .withUsername("test")
                .withPassword("test")) {
            independentContainer.start();

            Flyway flyway = Flyway.configure()
                    .dataSource(
                            independentContainer.getJdbcUrl(),
                            independentContainer.getUsername(),
                            independentContainer.getPassword())
                    .locations("classpath:db/migration")
                    .load();

            assertThat(flyway.migrate().migrationsExecuted).isEqualTo(13);

            JdbcTemplate independentJdbcTemplate = new JdbcTemplate(
                    new org.springframework.jdbc.datasource.DriverManagerDataSource(
                            independentContainer.getJdbcUrl(),
                            independentContainer.getUsername(),
                            independentContainer.getPassword()));
            assertThat(independentJdbcTemplate.queryForObject("""
                    SELECT COUNT(*)
                    FROM information_schema.columns
                    WHERE table_schema = DATABASE()
                      AND table_name = 'users'
                      AND column_name IN ('password_changed_at', 'token_version')
                    """, Integer.class)).isEqualTo(2);
            assertThat(independentJdbcTemplate.queryForObject("""
                    SELECT COUNT(*)
                    FROM information_schema.columns
                    WHERE table_schema = DATABASE()
                      AND table_name = 'lodgings'
                      AND column_name IN ('price_per_night', 'max_guests')
                      AND is_nullable = 'NO'
                    """, Integer.class)).isEqualTo(2);
            assertThat(independentJdbcTemplate.queryForList("""
                    SELECT column_name
                    FROM information_schema.statistics
                    WHERE table_schema = DATABASE()
                      AND table_name = 'users'
                      AND index_name = 'IX_users_role_enabled_id'
                    ORDER BY seq_in_index
                    """, String.class)).containsExactly("role", "enabled", "id");
            assertThat(independentJdbcTemplate.queryForObject("""
                    SELECT COUNT(*)
                    FROM information_schema.tables
                    WHERE table_schema = DATABASE() AND table_name = 'admin_invariant_lock'
                    """, Integer.class)).isEqualTo(1);
            assertThat(independentJdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM admin_invariant_lock WHERE id = 1", Integer.class)).isEqualTo(1);

            try (ConfigurableApplicationContext context = new SpringApplicationBuilder(BackendApplication.class)
                    .properties("spring.main.web-application-type=none")
                    .initializers(applicationContext -> applicationContext.getEnvironment().getPropertySources().addFirst(
                            new MapPropertySource("independent-v1-testcontainer", Map.of(
                                    "spring.datasource.url", independentContainer.getJdbcUrl(),
                                    "spring.datasource.username", independentContainer.getUsername(),
                                    "spring.datasource.password", independentContainer.getPassword()
                            ))))
                    .run()) {
                assertThat(context.isActive()).isTrue();
            }
        }
    }

    @Test
    void backfillsMissingPriceAndCapacityBeforeRequiringBothColumns() {
        ProbeDatabase probe = createProbeDatabase("lodging_required_fields_probe");
        try {
            Flyway.configure()
                    .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                    .locations("classpath:db/migration")
                    .target("2")
                    .load()
                    .migrate();
            JdbcTemplate template = jdbcTemplateFor(probe);
            template.update("""
                    INSERT INTO lodgings
                        (name, address, city, country, phone_number, email, price_per_night, max_guests)
                    VALUES
                        ('Both missing', 'Address 1', 'City', 'Argentina', '+54000000001',
                         'both-missing@example.com', NULL, NULL),
                        ('Capacity missing', 'Address 2', 'City', 'Argentina', '+54000000002',
                         'capacity-missing@example.com', 250.75, NULL),
                        ('Price missing', 'Address 3', 'City', 'Argentina', '+54000000003',
                         'price-missing@example.com', NULL, 6),
                        ('Both valid', 'Address 4', 'City', 'Argentina', '+54000000004',
                         'both-valid@example.com', 45000.50, 5)
                    """);

            assertThat(Flyway.configure()
                    .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                    .locations("classpath:db/migration")
                    .load()
                    .migrate().migrationsExecuted).isEqualTo(11);

            assertLodgingPriceAndCapacity(template, "both-missing@example.com", "190.00", 4);
            assertLodgingPriceAndCapacity(template, "capacity-missing@example.com", "250.75", 4);
            assertLodgingPriceAndCapacity(template, "price-missing@example.com", "190.00", 6);
            assertLodgingPriceAndCapacity(template, "both-valid@example.com", "45000.50", 5);
            assertThat(template.queryForObject("""
                    SELECT COUNT(*)
                    FROM information_schema.columns
                    WHERE table_schema = DATABASE()
                      AND table_name = 'lodgings'
                      AND column_name IN ('price_per_night', 'max_guests')
                      AND is_nullable = 'NO'
                      AND column_default IS NULL
                    """, Integer.class)).isEqualTo(2);

            assertThatThrownBy(() -> template.update("""
                    INSERT INTO lodgings
                        (name, address, city, country, phone_number, email, price_per_night, max_guests)
                    VALUES ('Null price', 'Address 5', 'City', 'Argentina', '+54000000005',
                            'null-price@example.com', NULL, 4)
                    """)).isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> template.update("""
                    INSERT INTO lodgings
                        (name, address, city, country, phone_number, email, price_per_night, max_guests)
                    VALUES ('Null capacity', 'Address 6', 'City', 'Argentina', '+54000000006',
                            'null-capacity@example.com', 190.00, NULL)
                    """)).isInstanceOf(DataIntegrityViolationException.class);
        } finally {
            dropProbeDatabase(probe);
        }
    }

    private void assertLodgingPriceAndCapacity(JdbcTemplate template, String email, String price, int maxGuests) {
        Map<String, Object> row = template.queryForMap(
                "SELECT price_per_night, max_guests FROM lodgings WHERE email = ?", email);
        assertThat((BigDecimal) row.get("price_per_night")).isEqualByComparingTo(price);
        assertThat(((Number) row.get("max_guests")).intValue()).isEqualTo(maxGuests);
    }

    @Test
    void retriesV2AfterEnabledColumnWasCommittedByPartialDdl() {
        ProbeDatabase probe = createProbeDatabase("partial_v2_probe");
        try {
            Flyway.configure()
                    .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                    .locations("classpath:db/migration")
                    .target("1")
                    .load()
                    .migrate();
            JdbcTemplate template = jdbcTemplateFor(probe);
            template.execute("ALTER TABLE users ADD COLUMN enabled BOOLEAN NOT NULL DEFAULT TRUE");

            int migrationsExecuted = Flyway.configure()
                    .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                    .locations("classpath:db/migration")
                    .target("2")
                    .load()
                    .migrate().migrationsExecuted;

            assertThat(migrationsExecuted).isEqualTo(1);
            assertThat(template.queryForObject("""
                    SELECT COUNT(*) FROM information_schema.columns
                    WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'enabled'
                      AND data_type = 'tinyint' AND is_nullable = 'NO' AND column_default = '1'
                    """, Integer.class)).isEqualTo(1);
            assertThat(template.queryForObject("""
                    SELECT COUNT(*) FROM information_schema.tables
                    WHERE table_schema = DATABASE()
                      AND table_name IN ('refresh_token_families', 'refresh_tokens', 'session_security_events')
                    """, Integer.class)).isEqualTo(3);
            assertThat(template.queryForObject(
                    "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '2' AND success = 1",
                    Integer.class)).isEqualTo(1);
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void retriesV2AfterEachRefreshSessionTableWasCommittedByPartialDdl() {
        String[] v2Statements = loadV2Statements();

        for (int completedStatementCount : List.of(2, 3, 4)) {
            ProbeDatabase probe = createProbeDatabase("partial_v2_table_probe");
            try {
                Flyway.configure()
                        .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                        .locations("classpath:db/migration")
                        .target("1")
                        .load()
                        .migrate();

                JdbcTemplate template = jdbcTemplateFor(probe);
                for (int statementIndex = 0; statementIndex < completedStatementCount; statementIndex++) {
                    template.execute(v2Statements[statementIndex]);
                }

                int migrationsExecuted = Flyway.configure()
                        .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                        .locations("classpath:db/migration")
                        .target("2")
                        .load()
                        .migrate().migrationsExecuted;

                assertThat(migrationsExecuted).isEqualTo(1);
                assertThat(template.queryForObject("""
                        SELECT COUNT(*) FROM information_schema.tables
                        WHERE table_schema = DATABASE()
                          AND table_name IN ('refresh_token_families', 'refresh_tokens', 'session_security_events')
                        """, Integer.class)).isEqualTo(3);
                assertThat(template.queryForObject(
                        "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '2' AND success = 1",
                        Integer.class)).isEqualTo(1);
            } finally {
                dropProbeDatabase(probe);
            }
        }
    }

    @Test
    void rejectsAnAppliedMigrationWhoseChecksumChanges(@TempDir Path migrationsDirectory) throws IOException {
        Path migration = migrationsDirectory.resolve("V1__checksum_probe.sql");
        Files.writeString(migration, "CREATE TABLE checksum_probe (id INT PRIMARY KEY);\n");

        ProbeDatabase probe = createProbeDatabase("checksum_probe");
        try {
            Flyway firstRun = Flyway.configure()
                    .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                    .locations("filesystem:" + migrationsDirectory)
                    .table("checksum_probe_history")
                    .load();
            firstRun.migrate();

            Files.writeString(migration, "CREATE TABLE checksum_probe (id BIGINT PRIMARY KEY);\n");

            assertThatThrownBy(() -> firstRun.validate())
                    .hasMessageContaining("checksum");
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void grantsEachProbeAccountAccessOnlyToItsTemporarySchema() {
        ProbeDatabase probe = createProbeDatabase("privilege_probe");
        try {
            assertProbeAccountHasOnlyItsSchemaPrivileges(probe);
        } finally {
            dropProbeDatabase(probe);
        }
    }

    @Test
    void rejectsStartupWhenTheMigratedSchemaDriftsFromHibernateMappings() {
        ProbeDatabase probe = createProbeDatabase("mapping_drift_probe");
        try {
            Flyway.configure()
                    .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                    .locations("classpath:db/migration")
                    .load()
                    .migrate();
            executeAsContainerRoot("ALTER TABLE `" + probe.schema() + "`.`users` DROP COLUMN `first_name`");

            assertThatThrownBy(() -> new SpringApplicationBuilder(BackendApplication.class)
                    .properties("spring.main.web-application-type=none")
                    .run(
                            "--spring.datasource.url=" + probe.jdbcUrl(),
                            "--spring.datasource.username=" + probe.username(),
                            "--spring.datasource.password=" + probe.password(),
                            "--spring.flyway.user=" + probe.username(),
                            "--spring.flyway.password=" + probe.password()
                    ))
                    .hasStackTraceContaining("first_name");
        } finally {
            dropProbeDatabase(probe);
        }
    }

    private void assertActualProfileStartupHasNoDemoData(String... profiles) {
        String databaseName = profiles.length == 0 ? "default_profile_probe" : "prod_profile_probe";
        String probeSuffix = UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String probeUsername = "profile_" + probeSuffix;
        String probePassword = UUID.randomUUID().toString();
        try (MariaDBContainer profileContainer = new MariaDBContainer("mariadb:10.11")
                .withDatabaseName(databaseName)
                .withUsername(probeUsername)
                .withPassword(probePassword)) {
            profileContainer.start();

            Path isolatedConfigDirectory = createIsolatedProductionConfigDirectory();
            try (ConfigurableApplicationContext context = new SpringApplicationBuilder(BackendApplication.class)
                    .profiles(profiles)
                    .properties(
                            "spring.main.web-application-type=none",
                            "spring.config.location=" + isolatedConfigDirectory.toUri()
                    )
                    .initializers(applicationContext -> applicationContext.getEnvironment().getPropertySources().addFirst(
                            new MapPropertySource("actual-profile-testcontainer", Map.of(
                                    "app.jwt.secret", "dGVzdHNlY3JldDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDEyMzQ1Njc4OTA=",
                                    "app.cors.allowed-origins", "http://localhost:5173",
                                    // PR1/WU2 flips app.session.refresh.enabled=true in application.properties,
                                    // so the actual default/prod profile now needs an environment-backed key
                                    // ring too (mirrors SESSION_ACTIVE_KEY_ID/SESSION_REFRESH_KEY, which have no
                                    // fallback in production — see .env.example), exactly like app.jwt.secret above.
                                    "app.session.key-ring.active-key-id", "test-actual-profile-rt1",
                                    "app.session.key-ring.key-entries[0].id", "test-actual-profile-rt1",
                                    "app.session.key-ring.key-entries[0].secret", "test-actual-profile-refresh-key-not-for-production",
                                    // Welcome public base URL has no production fallback.
                                    "tuhospedaje.email.welcome.public-base-url", "https://app.test"
                            ))))
                    .run(
                            "--spring.datasource.url=" + profileContainer.getJdbcUrl(),
                            "--spring.datasource.username=" + probeUsername,
                            "--spring.datasource.password=" + probePassword,
                            "--spring.flyway.user=" + probeUsername,
                            "--spring.flyway.password=" + probePassword
                    )) {
                JdbcTemplate profileJdbcTemplate = context.getBean(JdbcTemplate.class);

                assertThat(context.getEnvironment().getActiveProfiles()).containsExactly(profiles);
                assertThat(context.getEnvironment().getProperty("spring.flyway.locations"))
                        .isEqualTo("classpath:db/migration");
                assertThat(context.getEnvironment().getProperty("spring.jpa.hibernate.ddl-auto")).isEqualTo("validate");
                assertThat(context.getEnvironment().getProperty("spring.sql.init.mode")).isEqualTo("never");
                assertThat(profileJdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Integer.class)).isZero();
                assertThat(profileJdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodgings", Integer.class)).isZero();
            }
        }
    }

    private void assertActualDevelopmentProfileStartupHasNoDemoData() {
        String probeSuffix = UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String probeUsername = "dev_profile_" + probeSuffix;
        String probePassword = UUID.randomUUID().toString();
        try (MariaDBContainer profileContainer = new MariaDBContainer("mariadb:10.11")
                .withDatabaseName("dev_profile_probe")
                .withUsername(probeUsername)
                .withPassword(probePassword)) {
            profileContainer.start();

            Path isolatedConfigDirectory = createIsolatedProductionConfigDirectory();
            try (ConfigurableApplicationContext context = new SpringApplicationBuilder(BackendApplication.class)
                    .profiles("dev")
                    .properties(
                            "spring.main.web-application-type=none",
                            "spring.config.location=" + isolatedConfigDirectory.toUri()
                    )
                    .run(
                            "--app.jwt.secret=" + JwtSecretValidationTest.VALID_TEST_SECRET,
                            "--spring.datasource.url=" + profileContainer.getJdbcUrl(),
                            "--spring.datasource.username=" + probeUsername,
                            "--spring.datasource.password=" + probePassword,
                            "--tuhospedaje.email.welcome.public-base-url=https://app.test"
                    )) {
                JdbcTemplate profileJdbcTemplate = context.getBean(JdbcTemplate.class);

                assertThat(context.getEnvironment().getActiveProfiles()).containsExactly("dev");
                assertThat(context.getEnvironment().getProperty("spring.flyway.locations"))
                        .isEqualTo("classpath:db/migration");
                assertThat(profileJdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Integer.class)).isZero();
                assertThat(profileJdbcTemplate.queryForObject("SELECT COUNT(*) FROM lodgings", Integer.class)).isZero();
            }
        }
    }

    private Flyway configuredDevSeedFlyway(ProbeDatabase probe, String adminPasswordHash) {
        return configuredDevSeedFlyway(probe, adminPasswordHash, validDevGuestPasswordHash);
    }

    private Flyway configuredDevSeedFlyway(ProbeDatabase probe, String adminPasswordHash, String guestPasswordHash) {
        return Flyway.configure()
                .dataSource(probe.jdbcUrl(), probe.username(), probe.password())
                .locations("classpath:db/migration", "classpath:db/dev")
                .placeholders(Map.of(
                        "dev_admin_password_hash", adminPasswordHash,
                        "dev_guest_password_hash", guestPasswordHash))
                .outOfOrder(true)
                .load();
    }

    private Path createIsolatedProductionConfigDirectory() {
        return createIsolatedProductionConfigDirectory(IsolationFailurePoint.NONE);
    }

    private Path createIsolatedProductionConfigDirectory(IsolationFailurePoint failurePoint) {
        return createIsolatedProductionConfigDirectory(null, failurePoint);
    }

    private Path createIsolatedProductionConfigDirectory(Path environmentFile, IsolationFailurePoint failurePoint) {
        Path isolatedConfigDirectory = null;
        try {
            Path mainResourcesDirectory = Path.of("src/main/resources").toAbsolutePath();
            Set<String> sourceFileNames = applicationPropertyFileNames(mainResourcesDirectory);
            if (!sourceFileNames.contains("application.properties")) {
                throw new IllegalStateException("Missing base production application.properties");
            }

            isolatedConfigDirectory = Files.createDirectory(
                    isolatedConfigRoot.resolve("production-config-" + UUID.randomUUID()));
            Path baseConfiguration = mainResourcesDirectory.resolve("application.properties");
            Files.write(
                    isolatedConfigDirectory.resolve("application.properties"),
                    rewriteLocalEnvironmentImport(Files.readAllBytes(baseConfiguration), environmentFile));
            copiedConfigurationArtifacts = Set.of("application.properties");

            if (failurePoint == IsolationFailurePoint.AFTER_BASE_CONFIG_COPY) {
                throw new IllegalStateException("Forced isolated configuration preparation failure");
            }

            try (Stream<Path> sourceFiles = Files.list(mainResourcesDirectory)) {
                for (Path sourceFile : sourceFiles
                        .filter(Files::isRegularFile)
                        .filter(path -> path.getFileName().toString().startsWith("application"))
                        .filter(path -> path.getFileName().toString().endsWith(".properties"))
                        .filter(path -> !path.getFileName().toString().equals("application.properties"))
                        .toList()) {
                    byte[] sourceBytes = Files.readAllBytes(sourceFile);
                    Files.write(isolatedConfigDirectory.resolve(sourceFile.getFileName()), sourceBytes);
                }
            }

            if (!applicationPropertyFileNames(isolatedConfigDirectory).equals(sourceFileNames)) {
                throw new IllegalStateException("Isolated configuration file set differs from production resources");
            }
            verifyIsolatedConfigCopy(mainResourcesDirectory, isolatedConfigDirectory);
            return isolatedConfigDirectory;
        } catch (IOException exception) {
            deleteIsolatedTree(isolatedConfigDirectory);
            throw new IllegalStateException("Unable to prepare isolated production configuration", exception);
        } catch (RuntimeException exception) {
            deleteIsolatedTree(isolatedConfigDirectory);
            throw exception;
        }
    }

    private Set<String> applicationPropertyFileNames(Path directory) throws IOException {
        try (Stream<Path> files = Files.list(directory)) {
            return files
                    .filter(Files::isRegularFile)
                    .map(path -> path.getFileName().toString())
                    .filter(name -> name.startsWith("application") && name.endsWith(".properties"))
                    .collect(Collectors.toUnmodifiableSet());
        }
    }

    private byte[] rewriteLocalEnvironmentImport(byte[] sourceBytes, Path environmentFile) {
        String source = new String(sourceBytes, StandardCharsets.UTF_8);
        String importLine = "spring.config.import=optional:file:.env[.properties]\n";
        long importDeclarationCount = source.lines()
                .filter(line -> line.startsWith("spring.config.import="))
                .count();
        if (importDeclarationCount != 1 || !source.contains(importLine)) {
            throw new IllegalStateException("Production base configuration does not contain exactly one supported import");
        }

        String replacement = environmentFile == null
                ? ""
                : "spring.config.import=optional:" + environmentFile.toUri() + "[.properties]\n";
        String rewritten = source.replace(importLine, replacement);
        if (rewritten.lines().filter(line -> line.startsWith("spring.config.import=")).count()
                != (environmentFile == null ? 0 : 1)) {
            throw new IllegalStateException("Isolated configuration import differs from expected test-owned input");
        }
        return rewritten.getBytes(StandardCharsets.UTF_8);
    }

    private Path writeTestOwnedEnvironmentFile(ProbeDatabase probe) throws IOException {
        Path environmentFile = Files.createTempFile(isolatedConfigRoot, "profile-input-", ".env");
        Files.writeString(environmentFile, """
                spring.profiles.active=dev
                DB_USERNAME=%s
                DB_PASSWORD=%s
                DB_MIGRATION_USERNAME=%s
                DB_MIGRATION_PASSWORD=%s
                """.formatted(probe.username(), probe.password(), probe.username(), probe.password()));
        return environmentFile;
    }

    private ConfigurableApplicationContext startIsolatedProfileContext(
            Path isolatedConfigDirectory, ProbeDatabase probe) {
        return new SpringApplicationBuilder(BackendApplication.class)
                .properties(
                        "spring.main.web-application-type=none",
                        "spring.config.location=" + isolatedConfigDirectory.toUri()
                )
                .initializers(applicationContext -> applicationContext.getEnvironment().getPropertySources().addFirst(
                        testOwnedRequiredProperties()))
                .run(
                        "--spring.datasource.url=" + probe.jdbcUrl(),
                        "--spring.datasource.username=" + probe.username(),
                        "--spring.datasource.password=" + probe.password()
                );
    }

    private MapPropertySource testOwnedRequiredProperties() {
        return new MapPropertySource("test-owned-profile-input", Map.of(
                "app.jwt.secret", "dGVzdHNlY3JldDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDEyMzQ1Njc4OTA=",
                "app.cors.allowed-origins", "http://localhost:5173",
                "app.session.key-ring.active-key-id", "test-profile-input-rt1",
                "app.session.key-ring.key-entries[0].id", "test-profile-input-rt1",
                "app.session.key-ring.key-entries[0].secret", "test-profile-input-refresh-key-not-for-production",
                "tuhospedaje.email.welcome.public-base-url", "https://app.test"
        ));
    }

    private void deleteIsolatedTree(Path directory) {
        if (directory == null || Files.notExists(directory)) {
            return;
        }
        try (Stream<Path> paths = Files.walk(directory)) {
            paths.sorted(Comparator.reverseOrder()).forEach(path -> {
                try {
                    Files.deleteIfExists(path);
                } catch (IOException exception) {
                    throw new IllegalStateException("Unable to delete isolated configuration", exception);
                }
            });
        } catch (IOException exception) {
            throw new IllegalStateException("Unable to inspect isolated configuration", exception);
        }
    }

    private void restoreSystemProperty(String propertyName, String originalValue) {
        if (originalValue == null) {
            System.clearProperty(propertyName);
        } else {
            System.setProperty(propertyName, originalValue);
        }
    }

    private void verifyIsolatedConfigCopy(Path sourceDirectory, Path isolatedDirectory) throws IOException {
        for (String fileName : applicationPropertyFileNames(sourceDirectory)) {
            if (fileName.equals("application.properties")) {
                continue;
            }
            if (!Arrays.equals(
                    Files.readAllBytes(sourceDirectory.resolve(fileName)),
                    Files.readAllBytes(isolatedDirectory.resolve(fileName)))) {
                throw new IllegalStateException("Profile configuration copy differs for " + fileName);
            }
        }
    }

    private JdbcTemplate jdbcTemplateFor(ProbeDatabase probe) {
        return new JdbcTemplate(new org.springframework.jdbc.datasource.DriverManagerDataSource(
                probe.jdbcUrl(), probe.username(), probe.password()));
    }

    private String validDevAdminPasswordHash() {
        return validDevAdminPasswordHash;
    }

    private String validDevAdminPassword() {
        return DEV_ADMIN_PASSWORD;
    }

    private void assertSeedOwnedTablesAreEmpty(JdbcTemplate template) {
        for (String table : new String[]{
                "lodging_images", "lodging_features", "lodging_policies", "lodgings",
                "users", "categories", "features", "policies"
        }) {
            assertThat(template.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class))
                    .as(table)
                    .isZero();
        }
    }

    private void assertTwoReviewsPerLodgingFromFinishedStays(JdbcTemplate template) {
        assertThat(template.queryForList(
                "SELECT COUNT(g.id) FROM lodgings l LEFT JOIN ratings g ON g.lodging_id = l.id GROUP BY l.id",
                Integer.class)).as("reviews per lodging").hasSize(38).containsOnly(2);
        assertThat(template.queryForObject("SELECT COUNT(*) FROM reservations", Integer.class)).isEqualTo(78);
        assertThat(template.queryForObject("""
                SELECT COUNT(*) FROM ratings g WHERE NOT EXISTS (
                    SELECT 1 FROM reservations r
                    WHERE r.user_id = g.user_id AND r.lodging_id = g.lodging_id
                      AND r.status = 'CONFIRMED' AND r.check_out < CURDATE() - INTERVAL 2 DAY)
                """, Integer.class)).as("reviews without a finished stay").isZero();
        assertThat(template.queryForObject("""
                SELECT COUNT(*) FROM reservations a JOIN reservations b ON a.id < b.id
                 AND a.check_in < b.check_out AND b.check_in < a.check_out
                 AND (a.lodging_id = b.lodging_id OR a.user_id = b.user_id)
                """, Integer.class)).as("overlapping stays of a lodging or a guest").isZero();
        assertThat(template.queryForObject("""
                SELECT COUNT(*) FROM reservations r JOIN lodgings l ON l.id = r.lodging_id
                WHERE r.total_price <> DATEDIFF(r.check_out, r.check_in) * l.price_per_night
                """, Integer.class)).as("totals that do not match the nightly price").isZero();
        assertThat(template.queryForList(
                "SELECT CONCAT(role, '|', password) FROM users WHERE email LIKE '%@example.com'", String.class))
                .as("reviewers nobody can sign in as").containsExactly("USER|!", "USER|!", "USER|!");
    }

    private void assertCanonicalSeedManifest(JdbcTemplate template) {
        Properties manifest = loadSeedManifest();
        assertProjectionHash(template, manifest, "categories", """
                SELECT id, name, description, icon FROM categories ORDER BY id
                """);
        assertProjectionHash(template, manifest, "features", """
                SELECT id, name, icon FROM features ORDER BY id
                """);
        assertProjectionHash(template, manifest, "policies", """
                SELECT id, name, description, icon FROM policies ORDER BY id
                """);
        assertProjectionHash(template, manifest, "users", """
                SELECT id, first_name, last_name, email, '<bcrypt>', role, image_url FROM users ORDER BY id
                """);
        assertProjectionHash(template, manifest, "lodgings", """
                SELECT id, name, description, address, city, country, phone_number, email,
                       category_id, price_per_night, max_guests, version
                FROM lodgings ORDER BY id
                """);
        assertProjectionHash(template, manifest, "lodging_images", """
                SELECT id, image_url, title, lodging_id FROM lodging_images ORDER BY id
                """);
        assertProjectionHash(template, manifest, "lodging_features", """
                SELECT lodging_id, feature_id FROM lodging_features ORDER BY lodging_id, feature_id
                """);
        assertProjectionHash(template, manifest, "lodging_policies", """
                SELECT lodging_id, policy_id FROM lodging_policies ORDER BY lodging_id, policy_id
                """);
    }

    private void assertProjectionHash(JdbcTemplate template, Properties manifest, String table, String query) {
        List<String> rows = template.query(query, (resultSet, rowNumber) -> {
            int columnCount = resultSet.getMetaData().getColumnCount();
            String[] values = new String[columnCount];
            for (int column = 1; column <= columnCount; column++) {
                values[column - 1] = resultSet.getString(column);
                if (values[column - 1] == null) {
                    values[column - 1] = "␀";
                }
            }
            return String.join("\u001f", values);
        });

        assertThat(sha256(String.join("\n", rows)))
                .as("canonical projection for " + table)
                .isEqualTo(manifest.getProperty(table));
    }

    private Properties loadSeedManifest() {
        Properties manifest = new Properties();
        try (InputStream input = getClass().getResourceAsStream("/fixtures/dev-seed-manifest.properties")) {
            if (input == null) {
                throw new IllegalStateException("Missing canonical dev seed manifest");
            }
            manifest.load(input);
            return manifest;
        } catch (IOException exception) {
            throw new IllegalStateException("Failed to load canonical dev seed manifest", exception);
        }
    }

    private String[] loadV2Statements() {
        try (InputStream input = getClass().getResourceAsStream("/db/migration/V2__refresh_session_families.sql")) {
            if (input == null) {
                throw new IllegalStateException("Missing V2 migration");
            }
            return new String(input.readAllBytes(), StandardCharsets.UTF_8).trim().split(";\\s*");
        } catch (IOException exception) {
            throw new IllegalStateException("Failed to load V2 migration", exception);
        }
    }

    private String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    private ProbeDatabase createProbeDatabase(String schemaPrefix) {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String schema = schemaPrefix + "_" + suffix;
        String username = "probe_" + suffix;
        String password = UUID.randomUUID().toString();
        ProbeDatabase probe = new ProbeDatabase(schema, username, password, jdbcUrlFor(schema));
        try {
            executeAsContainerRoot("CREATE DATABASE `" + schema + "`");
            executeAsContainerRoot("CREATE USER '" + username + "'@'" + WILDCARD_HOST
                    + "' IDENTIFIED BY '" + password + "'");
            executeAsContainerRoot("GRANT " + TEMPORARY_DDL_DML_PRIVILEGES + " ON `" + schema + "`.* TO '"
                    + username + "'@'" + WILDCARD_HOST + "'");
            return probe;
        } catch (RuntimeException exception) {
            dropProbeDatabase(probe);
            throw exception;
        }
    }

    private void dropProbeDatabase(ProbeDatabase probe) {
        executeAsContainerRoot("DROP DATABASE IF EXISTS `" + probe.schema() + "`");
        executeAsContainerRoot("DROP USER IF EXISTS '" + probe.username() + "'@'" + WILDCARD_HOST + "'");
    }

    private boolean probeArtifactsExist(ProbeDatabase probe) {
        try (Connection connection = DriverManager.getConnection(
                mariadbContainer.getJdbcUrl(),
                "root",
                mariadbContainer.getEnvMap().get("MYSQL_ROOT_PASSWORD")
        ); var statement = connection.prepareStatement("""
                SELECT
                    (SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name = ?) +
                    (SELECT COUNT(*) FROM mysql.user WHERE user = ? AND host = ?)
                """)) {
            statement.setString(1, probe.schema());
            statement.setString(2, probe.username());
            statement.setString(3, WILDCARD_HOST);
            try (var resultSet = statement.executeQuery()) {
                resultSet.next();
                return resultSet.getInt(1) > 0;
            }
        } catch (SQLException exception) {
            throw new IllegalStateException("Failed to inspect temporary test artifacts", exception);
        }
    }

    private String jdbcUrlFor(String schema) {
        String containerUrl = mariadbContainer.getJdbcUrl();
        int databaseStart = containerUrl.lastIndexOf('/') + 1;
        int parametersStart = containerUrl.indexOf('?', databaseStart);
        String parameters = parametersStart < 0 ? "" : containerUrl.substring(parametersStart);
        return containerUrl.substring(0, databaseStart) + schema + parameters;
    }

    private void assertProbeAccountHasOnlyItsSchemaPrivileges(ProbeDatabase probe) {
        try (Connection connection = DriverManager.getConnection(probe.jdbcUrl(), probe.username(), probe.password());
             var statement = connection.createStatement()) {
            statement.execute("CREATE TABLE privilege_check (id INT PRIMARY KEY)");
            statement.execute("DROP TABLE privilege_check");
        } catch (SQLException exception) {
            throw new IllegalStateException("Probe account cannot use its dedicated schema", exception);
        }

        try (Connection connection = DriverManager.getConnection(
                mariadbContainer.getJdbcUrl(),
                "root",
                mariadbContainer.getEnvMap().get("MYSQL_ROOT_PASSWORD")
        ); var statement = connection.prepareStatement("""
                SELECT COUNT(*)
                FROM information_schema.schema_privileges
                WHERE grantee = ?
                  AND table_schema <> ?
                """)) {
            statement.setString(1, "'" + probe.username() + "'@'%'");
            statement.setString(2, probe.schema());
            try (var resultSet = statement.executeQuery()) {
                resultSet.next();
                assertThat(resultSet.getInt(1)).isZero();
            }
        } catch (SQLException exception) {
            throw new IllegalStateException("Failed to inspect temporary test-account privileges", exception);
        }
    }

    private void executeAsContainerRoot(String sql) {
        try (Connection connection = DriverManager.getConnection(
                mariadbContainer.getJdbcUrl(),
                "root",
                mariadbContainer.getEnvMap().get("MYSQL_ROOT_PASSWORD")
        ); var statement = connection.createStatement()) {
            statement.execute(sql);
        } catch (SQLException exception) {
            throw new IllegalStateException("Failed to provision the checksum test schema", exception);
        }
    }

    private record ProbeDatabase(String schema, String username, String password, String jdbcUrl) {
    }

    private enum IsolationFailurePoint {
        NONE,
        AFTER_BASE_CONFIG_COPY
    }
}
