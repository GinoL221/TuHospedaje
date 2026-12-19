-- ============================================================
-- Development-only demo stays and ratings for TuHospedaje (HU #28)
-- Runs only with the explicit db/dev opt-in. Version 13.9002 sorts after the last
-- production schema (V13), so reservations already has its final columns, and it is
-- additive for volumes that already applied V1_9000/V1_9001.
-- Dates are relative to CURDATE() so finished stays stay finished (RatingServiceImpl
-- requires CONFIRMED and check_out before today). Offsets keep a >= 3 day margin
-- because the application clock is UTC and MariaDB may use another time zone.
-- Existing activity is never touched: the seed is applied only when reservations AND
-- ratings are both empty in the whole database, the demo guest exists and at least
-- four lodgings exist. Otherwise the migration is a no-op.
-- Lodgings are the four lowest ids, in id order. Ratings are bound to the same
-- temporary fixture as the reservations, never to free text.

CREATE TEMPORARY TABLE dev_seed_stays_guard (
    database_name VARCHAR(64) NOT NULL,
    CONSTRAINT chk_dev_seed_stays_database_name CHECK (
        LOWER(database_name) REGEXP '(^|_)(dev|test)(_|$)'
        AND LOWER(database_name) NOT REGEXP '(^|_)(prod|production|stage|staging|uat)(_|$)'
    )
);
INSERT INTO dev_seed_stays_guard (database_name) VALUES (DATABASE());
DROP TEMPORARY TABLE dev_seed_stays_guard;
-- ============================================================

CREATE TEMPORARY TABLE dev_seed_gate (
    guest_id BIGINT NOT NULL
);
INSERT INTO dev_seed_gate (guest_id)
SELECT u.id
FROM users u
WHERE u.email = 'huesped@tuhospedaje.com'
  AND NOT EXISTS (SELECT 1 FROM reservations)
  AND NOT EXISTS (SELECT 1 FROM ratings)
  AND (SELECT COUNT(*) FROM lodgings) >= 4;

CREATE TEMPORARY TABLE dev_seed_stays (
    slot INT NOT NULL PRIMARY KEY,
    lodging_id BIGINT NULL,
    in_days INT NOT NULL,
    out_days INT NOT NULL,
    rating_score INT NULL,
    rating_comment TEXT NULL
);
INSERT INTO dev_seed_stays (slot, in_days, out_days, rating_score, rating_comment) VALUES
(1, -20, -15, 5, 'Excelente estadía, todo tal como en las fotos.'),
(2, -14, -11, 3, 'Buena ubicación, pero la limpieza podría mejorar.'),
(3, -10, -6, NULL, NULL),
(4, 10, 14, NULL, NULL);

CREATE TEMPORARY TABLE dev_seed_lodging_order (
    slot INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lodging_id BIGINT NOT NULL
);
INSERT INTO dev_seed_lodging_order (lodging_id)
SELECT id FROM lodgings ORDER BY id LIMIT 4;

UPDATE dev_seed_stays s
JOIN dev_seed_lodging_order o ON o.slot = s.slot
SET s.lodging_id = o.lodging_id;

INSERT INTO reservations
    (check_in, check_out, total_price, lodging_id, user_id, version,
     guest_email, guest_name, guest_phone, status, created_at)
SELECT CURDATE() + INTERVAL s.in_days DAY,
       CURDATE() + INTERVAL s.out_days DAY,
       (s.out_days - s.in_days) * l.price_per_night,
       l.id, u.id, 0,
       u.email, CONCAT(u.first_name, ' ', u.last_name), '+5491100000000',
       'CONFIRMED',
       TIMESTAMP(CURDATE() + INTERVAL (LEAST(s.in_days, 0) - 7) DAY)
FROM dev_seed_stays s
JOIN dev_seed_gate g
JOIN users u ON u.id = g.guest_id
JOIN lodgings l ON l.id = s.lodging_id
ORDER BY s.slot;

INSERT INTO ratings (score, comment, created_at, lodging_id, user_id)
SELECT s.rating_score, s.rating_comment,
       TIMESTAMP(CURDATE() + INTERVAL s.out_days DAY), s.lodging_id, g.guest_id
FROM dev_seed_stays s
JOIN dev_seed_gate g
WHERE s.rating_score IS NOT NULL
ORDER BY s.slot;

DROP TEMPORARY TABLE dev_seed_lodging_order;
DROP TEMPORARY TABLE dev_seed_stays;
DROP TEMPORARY TABLE dev_seed_gate;
