-- ============================================================
-- Development-only extra demo reviews for TuHospedaje (HU #28)
-- Follows V13_9002 without modifying it. Adds three finished, CONFIRMED guest stays with
-- one rating each on the 5th..7th lowest lodging ids (in id order).
-- Applied only on the pristine V13_9002 fixture: the whole database must hold exactly the
-- four demo guest reservations (lowest four lodging ids, CONFIRMED, no notes) and exactly
-- the two demo ratings. Any other activity makes this migration a no-op, and existing
-- reservations and ratings are never updated.

CREATE TEMPORARY TABLE dev_seed_reviews_guard (
    database_name VARCHAR(64) NOT NULL,
    CONSTRAINT chk_dev_seed_reviews_database_name CHECK (
        LOWER(database_name) REGEXP '(^|_)(dev|test)(_|$)'
        AND LOWER(database_name) NOT REGEXP '(^|_)(prod|production|stage|staging|uat)(_|$)'
    )
);
INSERT INTO dev_seed_reviews_guard (database_name) VALUES (DATABASE());
DROP TEMPORARY TABLE dev_seed_reviews_guard;
-- ============================================================

CREATE TEMPORARY TABLE dev_seed_lodging_order (
    slot INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lodging_id BIGINT NOT NULL
);
INSERT INTO dev_seed_lodging_order (lodging_id)
SELECT id FROM lodgings ORDER BY id LIMIT 7;

CREATE TEMPORARY TABLE dev_seed_reviews_gate (
    guest_id BIGINT NOT NULL
);
INSERT INTO dev_seed_reviews_gate (guest_id)
SELECT u.id
FROM users u
WHERE u.email = 'huesped@tuhospedaje.com'
  AND (SELECT COUNT(*) FROM dev_seed_lodging_order) = 7
  AND (SELECT COUNT(*) FROM reservations) = 4
  AND (SELECT COUNT(*) FROM ratings) = 2
  AND (SELECT COUNT(*) FROM reservations r
       JOIN dev_seed_lodging_order o ON o.lodging_id = r.lodging_id AND o.slot <= 4
       WHERE r.user_id = u.id AND r.status = 'CONFIRMED' AND r.notes IS NULL) = 4
  AND (SELECT COUNT(*) FROM ratings g
       JOIN dev_seed_lodging_order o ON o.lodging_id = g.lodging_id
       WHERE g.user_id = u.id
         AND ((o.slot = 1 AND g.score = 5
               AND g.comment = 'Excelente estadía, todo tal como en las fotos.')
           OR (o.slot = 2 AND g.score = 3
               AND g.comment = 'Buena ubicación, pero la limpieza podría mejorar.'))) = 2;

CREATE TEMPORARY TABLE dev_seed_review_stays (
    slot INT NOT NULL PRIMARY KEY,
    in_days INT NOT NULL,
    out_days INT NOT NULL,
    rating_score INT NOT NULL,
    rating_comment TEXT NOT NULL
);
INSERT INTO dev_seed_review_stays (slot, in_days, out_days, rating_score, rating_comment) VALUES
(5, -45, -40, 5, 'Muelle privado y kayaks incluidos: una experiencia inolvidable.'),
(6, -39, -35, 4, 'Muy buen servicio y pileta climatizada, volveríamos.'),
(7, -34, -30, 2, 'La vista es hermosa, pero la calefacción no funcionaba bien.');

INSERT INTO reservations
    (check_in, check_out, total_price, lodging_id, user_id, version,
     guest_email, guest_name, guest_phone, status, created_at)
SELECT CURDATE() + INTERVAL s.in_days DAY,
       CURDATE() + INTERVAL s.out_days DAY,
       (s.out_days - s.in_days) * l.price_per_night,
       l.id, u.id, 0,
       u.email, CONCAT(u.first_name, ' ', u.last_name), '+5491100000000',
       'CONFIRMED',
       TIMESTAMP(CURDATE() + INTERVAL (s.in_days - 7) DAY)
FROM dev_seed_review_stays s
JOIN dev_seed_reviews_gate g
JOIN users u ON u.id = g.guest_id
JOIN dev_seed_lodging_order o ON o.slot = s.slot
JOIN lodgings l ON l.id = o.lodging_id
ORDER BY s.slot;

INSERT INTO ratings (score, comment, created_at, lodging_id, user_id)
SELECT s.rating_score, s.rating_comment,
       TIMESTAMP(CURDATE() + INTERVAL s.out_days DAY), o.lodging_id, g.guest_id
FROM dev_seed_review_stays s
JOIN dev_seed_reviews_gate g
JOIN dev_seed_lodging_order o ON o.slot = s.slot
ORDER BY s.slot;

DROP TEMPORARY TABLE dev_seed_review_stays;
DROP TEMPORARY TABLE dev_seed_reviews_gate;
DROP TEMPORARY TABLE dev_seed_lodging_order;
