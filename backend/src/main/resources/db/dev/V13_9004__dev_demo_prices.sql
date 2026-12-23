-- Explicit dev-only illustrative ARS prices; never alter reservations or edited rows.
CREATE TEMPORARY TABLE dev_prices_guard (
    database_name VARCHAR(64) NOT NULL,
    CONSTRAINT chk_dev_prices_database_name CHECK (
        LOWER(database_name) REGEXP '(^|_)(dev|test)(_|$)'
        AND LOWER(database_name) NOT REGEXP '(^|_)(prod|production|stage|staging|uat)(_|$)'
    )
);
INSERT INTO dev_prices_guard VALUES (DATABASE());
DROP TEMPORARY TABLE dev_prices_guard;

CREATE TEMPORARY TABLE dev_prices_fixture (
    id BIGINT PRIMARY KEY, name VARCHAR(255) NOT NULL, email VARCHAR(255) NOT NULL,
    original_price DECIMAL(12,2) NOT NULL, demo_price DECIMAL(12,2) NOT NULL
);
INSERT INTO dev_prices_fixture VALUES
(1, 'Hotel Buenos Aires Centro', 'centro@hotelba.com', 150.00, 150000.00),
(2, 'Cabaña Los Arrayanes', 'arrayanes@cabanas.com', 200.00, 200000.00),
(3, 'Departamento Palermo Soho', 'palermo@departamento.com', 180.00, 180000.00),
(4, 'Hostel Córdoba Backpackers', 'backpackers@hostelcba.com', 50.00, 50000.00),
(5, 'Cabaña del Lago', 'lago@cabanas.com', 250.00, 250000.00),
(6, 'Hotel Internacional', 'internacional@hotelmza.com', 220.00, 220000.00),
(7, 'Cabaña El Mirador', 'mirador@cabanas.com', 180.00, 180000.00),
(8, 'Hotel Mar del Plata', 'mdp@hotelmardelplata.com', 280.00, 280000.00),
(9, 'Departamento Puerto Madero', 'puertomadero@departamento.com', 320.00, 320000.00),
(10, 'Hostel Salta Andino', 'salta@hostelandino.com', 45.00, 45000.00),
(11, 'Hotel Riviera Rosario', 'riviera@hotelrosario.com', 170.00, 170000.00),
(12, 'Cabaña Los Cipreses', 'cipreses@cabanas.com', 230.00, 230000.00),
(13, 'Departamento Nueva Córdoba', 'nuevacba@departamento.com', 140.00, 140000.00),
(14, 'Gran Hotel Tucumán', 'gran@hoteltucuman.com', 160.00, 160000.00),
(15, 'Cabaña El Bolsón', 'elbolson@cabanas.com', 190.00, 190000.00),
(16, 'Departamento Chacras de Coria', 'chacras@departamento.com', 165.00, 165000.00),
(17, 'Hotel del Glaciar', 'glaciar@hotelushaia.com', 310.00, 310000.00),
(18, 'Cabaña La Cumbrecita', 'cumbrecita@cabanas.com', 175.00, 175000.00),
(19, 'Departamento Belgrano', 'belgrano@departamento.com', 200.00, 200000.00),
(20, 'Hotel La Perla', 'laperla@hotelmdp.com', 260.00, 260000.00),
(21, 'Cabaña Lacar', 'lacar@cabanas.com', 245.00, 245000.00),
(22, 'Departamento Pichincha', 'pichincha@departamento.com', 135.00, 135000.00),
(23, 'Hotel Cataratas Iguazú', 'cataratas@hoteliguazu.com', 280.00, 280000.00),
(24, 'Cabaña Los Glaciares', 'glaciares@cabanas.com', 295.00, 295000.00),
(25, 'Departamento Recoleta', 'recoleta@departamento.com', 240.00, 240000.00),
(26, 'Hotel Legado Mítico', 'legado@hotelsalta.com', 290.00, 290000.00),
(27, 'Hostel La Plata Centro', 'laplata@hostelcentro.com', 40.00, 40000.00),
(28, 'Hostel Patagónico', 'patagonico@hostelbar.com', 55.00, 55000.00),
(29, 'Hostel San Telmo', 'santelmo@hostel.com', 48.00, 48000.00),
(30, 'Hostel Las Viñas', 'lasvinias@hostel.com', 42.00, 42000.00),
(31, 'Resort Iguazú Grand', 'grand@resortiguazu.com', 450.00, 450000.00),
(32, 'Resort Termas Federación', 'termas@resortfederacion.com', 320.00, 320000.00),
(33, 'Resort Valle de Uco', 'valleuco@resort.com', 380.00, 380000.00),
(34, 'Resort Llao Llao', 'reservas@llaollao.com', 520.00, 520000.00),
(35, 'Glamping Bosques del Sur', 'bosques@glamping.com', 280.00, 280000.00),
(36, 'Glamping Cerro Chapelco', 'chapelco@glamping.com', 240.00, 240000.00),
(37, 'Glamping Valle Encantado', 'valle@glamping.com', 210.00, 210000.00),
(38, 'Glamping Viñas del Sur', 'vinas@glamping.com', 260.00, 260000.00);

UPDATE lodgings l
JOIN dev_prices_fixture f ON f.id = l.id
SET l.price_per_night = f.demo_price
WHERE BINARY l.name = BINARY f.name
  AND BINARY l.email = BINARY f.email
  AND l.price_per_night = f.original_price
  AND l.version = 0
  AND EXISTS (SELECT 1 FROM flyway_schema_history
              WHERE version = '1.9000' AND script = 'V1_9000__dev_demo_data.sql' AND success = 1);
DROP TEMPORARY TABLE dev_prices_fixture;
