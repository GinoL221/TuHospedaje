-- ============================================================
-- Development-only fix for the demo stay totals of TuHospedaje
-- V13_9002 and V13_9003 stored totals at the original nightly prices and V13_9004 then
-- multiplied those prices by 1000 without touching reservations.
-- A total is rescaled only when it belongs to the seeded demo guest stays and equals
-- nights * current price / 1000, so it was computed from the price before that change.
-- Reservations priced at the current rate, or owned by anyone else, are left as they are.
-- ============================================================

CREATE TEMPORARY TABLE dev_totals_guard (
    database_name VARCHAR(64) NOT NULL,
    CONSTRAINT chk_dev_totals_database_name CHECK (
        LOWER(database_name) REGEXP '(^|_)(dev|test)(_|$)'
        AND LOWER(database_name) NOT REGEXP '(^|_)(prod|production|stage|staging|uat)(_|$)'
    )
);
INSERT INTO dev_totals_guard VALUES (DATABASE());
DROP TEMPORARY TABLE dev_totals_guard;

UPDATE reservations r
JOIN users u ON u.id = r.user_id AND u.email = 'huesped@tuhospedaje.com'
JOIN lodgings l ON l.id = r.lodging_id
SET r.total_price = r.total_price * 1000
WHERE r.guest_email = 'huesped@tuhospedaje.com'
  AND r.guest_phone = '+5491100000000'
  AND r.notes IS NULL
  AND r.total_price * 1000 = DATEDIFF(r.check_out, r.check_in) * l.price_per_night;
