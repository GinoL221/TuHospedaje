-- ============================================================
-- Development-only reviewers for TuHospedaje: every seeded lodging ends with two reviews
-- Follows V13_9005 without modifying it. Each account reviews a lodging only once, so three
-- fictitious guests share the reviews, each one backed by a finished CONFIRMED stay.
-- Their password is not a bcrypt hash: nobody can sign in with those accounts.
-- Applied only on the pristine V13_9005 fixture (two accounts, 38 lodgings and the demo
-- guest's seven stays and five reviews). Any other activity makes this migration a no-op,
-- and existing rows are never updated.

CREATE TEMPORARY TABLE dev_more_reviews_guard (
    database_name VARCHAR(64) NOT NULL,
    CONSTRAINT chk_dev_more_reviews_database_name CHECK (
        LOWER(database_name) REGEXP '(^|_)(dev|test)(_|$)'
        AND LOWER(database_name) NOT REGEXP '(^|_)(prod|production|stage|staging|uat)(_|$)'
    )
);
INSERT INTO dev_more_reviews_guard (database_name) VALUES (DATABASE());
DROP TEMPORARY TABLE dev_more_reviews_guard;
-- ============================================================

CREATE TEMPORARY TABLE dev_seed_reviewers (
    slot INT NOT NULL PRIMARY KEY,
    first_name VARCHAR(255) NOT NULL,
    last_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL
);
INSERT INTO dev_seed_reviewers (slot, first_name, last_name, email)
SELECT r.slot, r.first_name, r.last_name, r.email
FROM (
    SELECT 0 AS slot, 'Camila' AS first_name, 'Ortega' AS last_name, 'camila.ortega@example.com' AS email
    UNION ALL SELECT 1, 'Martín', 'Acosta', 'martin.acosta@example.com'
    UNION ALL SELECT 2, 'Julieta', 'Ferreyra', 'julieta.ferreyra@example.com'
) r
WHERE (SELECT COUNT(*) FROM users) = 2
  AND (SELECT COUNT(*) FROM lodgings WHERE id BETWEEN 1 AND 38) = 38
  AND (SELECT COUNT(*) FROM reservations) = 7
  AND (SELECT COUNT(*) FROM ratings) = 5
  AND (SELECT COUNT(*) FROM reservations s
       JOIN users u ON u.id = s.user_id AND u.email = 'huesped@tuhospedaje.com'
       WHERE s.lodging_id BETWEEN 1 AND 7 AND s.status = 'CONFIRMED' AND s.notes IS NULL
         AND s.guest_phone = '+5491100000000') = 7
  AND (SELECT COUNT(*) FROM ratings g
       JOIN users u ON u.id = g.user_id AND u.email = 'huesped@tuhospedaje.com'
       WHERE g.lodging_id IN (1, 2, 5, 6, 7)) = 5;

CREATE TEMPORARY TABLE dev_seed_more_reviews (
    lodging_id BIGINT NOT NULL,
    review_no INT NOT NULL,
    rating_score INT NOT NULL,
    rating_comment TEXT NOT NULL,
    -- 1 to 76, a different position for each stay. Three days apart and three reviewers in
    -- turn, so neither a lodging nor a reviewer ever has overlapping stays.
    stay_no INT AS ((review_no - 1) * 38 + lodging_id) STORED,
    PRIMARY KEY (lodging_id, review_no)
);
INSERT INTO dev_seed_more_reviews (lodging_id, review_no, rating_score, rating_comment) VALUES
(1, 1, 4, 'Muy bien ubicado para recorrer el centro a pie. Se escucha un poco el tránsito de Corrientes.'),
(2, 1, 5, 'La chimenea y el bosque alrededor hacen que no quieras salir. Volveremos en invierno.'),
(3, 1, 5, 'Impecable y a pasos de todo. El balcón es ideal para desayunar.'),
(3, 2, 4, 'Cómodo y bien equipado. A la noche los bares se escuchan un poco.'),
(4, 1, 4, 'Muy buen ambiente y desayuno abundante. Conocimos gente de todos lados.'),
(4, 2, 3, 'Correcto para una noche. Las habitaciones compartidas son algo chicas.'),
(5, 1, 4, 'Despertarse frente al lago no tiene precio. El camino de acceso es de ripio.'),
(6, 1, 5, 'La pileta y el spa son excelentes, y se llega caminando a la plaza.'),
(7, 1, 4, 'El atardecer desde la hamaca es increíble. Conviene ir con auto.'),
(8, 1, 5, 'Vista al mar desde la cama y un desayuno muy completo.'),
(8, 2, 4, 'Lindas habitaciones y personal atento. El spa estaba lleno el fin de semana.'),
(9, 1, 5, 'Vista hermosa al dique y todo muy nuevo. Zona tranquila para caminar.'),
(9, 2, 4, 'Muy cómodo, aunque comer en la zona es caro.'),
(10, 1, 5, 'El personal nos ayudó a organizar las excursiones. Muy buena onda.'),
(10, 2, 4, 'Bien ubicado y con decoración linda. El desayuno es simple.'),
(11, 1, 5, 'La terraza con vista al Paraná es lo mejor del hotel.'),
(11, 2, 4, 'Habitación moderna y silenciosa. Ideal para un viaje de trabajo.'),
(12, 1, 5, 'El hidromasaje mirando las montañas fue lo mejor del viaje.'),
(12, 2, 5, 'Cabaña cálida y muy limpia, a minutos del lago.'),
(13, 1, 4, 'Luminoso y con todo lo necesario para quedarse varios días.'),
(13, 2, 3, 'Buena zona, pero el ascensor no funcionó durante la estadía.'),
(14, 1, 4, 'Desayuno muy completo y vista a la plaza. Muy recomendable.'),
(14, 2, 4, 'Hotel clásico, bien mantenido y con buena atención.'),
(15, 1, 5, 'El desayuno casero y la huerta le dan un toque único.'),
(15, 2, 4, 'Muy tranquilo. Las bicicletas sirven para llegar a la feria.'),
(16, 1, 5, 'Terraza preciosa y bodegas muy cerca. Volveríamos.'),
(16, 2, 4, 'Departamento amplio y elegante. La pileta es compartida, pero estuvo tranquila.'),
(17, 1, 5, 'Ver el canal Beagle desde la habitación es inolvidable.'),
(17, 2, 4, 'Muy buena calefacción y restaurante. Las excursiones se reservan con tiempo.'),
(18, 1, 4, 'Los chicos disfrutaron los kayaks todos los días.'),
(18, 2, 3, 'Lindo lugar, aunque la cocina necesita algún arreglo.'),
(19, 1, 4, 'Muy cerca del subte y del barrio chino. Cómodo y limpio.'),
(19, 2, 4, 'Buen balcón y cocina completa. Volvería sin dudarlo.'),
(20, 1, 5, 'A metros de la playa y con un restaurante excelente.'),
(20, 2, 3, 'La ubicación es ideal, pero la habitación pide una renovación.'),
(21, 1, 5, 'Salir en canoa por el lago Lácar a la mañana fue lo mejor.'),
(21, 2, 5, 'Paz total y senderos que empiezan en la puerta.'),
(22, 1, 4, 'Mucho estilo y a pasos del río. Pichincha tiene de todo para salir a comer.'),
(22, 2, 4, 'Linda terraza. Los fines de semana hay movimiento hasta tarde.'),
(23, 1, 5, 'Dormir rodeados de selva y entrar temprano al parque valió la pena.'),
(23, 2, 4, 'Pileta espectacular. Lleven repelente.'),
(24, 1, 5, 'El jacuzzi con vista al lago después de caminar por el glaciar: perfecto.'),
(24, 2, 5, 'La calefacción radiante es un lujo con el viento de El Calafate.'),
(25, 1, 5, 'Edificio con historia y un departamento hermoso.'),
(25, 2, 4, 'Muy elegante y cerca de los museos. La escalera de entrada es incómoda con valijas.'),
(26, 1, 5, 'Cada habitación cuenta una historia. El patio es precioso.'),
(26, 2, 4, 'Atención muy cálida y buena cocina regional.'),
(27, 1, 4, 'Céntrico, limpio y con una cocina común muy cómoda.'),
(27, 2, 3, 'Bien por el precio. El baño compartido se ocupa a la mañana.'),
(28, 1, 5, 'Los guías nos armaron un recorrido a nuestra medida.'),
(28, 2, 4, 'Muy práctico para esquiar: hay lugar para guardar todo el equipo.'),
(29, 1, 4, 'La terraza y los tours de tango, lo mejor. Ambiente muy lindo.'),
(29, 2, 4, 'A una cuadra de la feria. Los domingos hay mucha gente.'),
(30, 1, 5, 'Las catas y el asado en el patio fueron un gran plan.'),
(30, 2, 4, 'Buen ambiente y pileta para después de las bodegas.'),
(31, 1, 5, 'La villa con pileta propia superó lo que esperábamos.'),
(31, 2, 4, 'Servicio impecable. El todo incluido conviene si se quedan varios días.'),
(32, 1, 5, 'Pasar del spa a las termas sin salir del lugar es un placer.'),
(32, 2, 4, 'Ideal para ir en familia. El fin de semana las piletas se llenan.'),
(33, 1, 5, 'Atardecer en la pileta con los Andes de fondo. Increíble.'),
(33, 2, 5, 'La cata en la bodega propia es imperdible.'),
(34, 1, 5, 'Un clásico que está a la altura de su fama. Las vistas son únicas.'),
(34, 2, 4, 'Servicio de primer nivel. Reserven el spa con anticipación.'),
(35, 1, 5, 'Dormir mirando las estrellas y desconectar de verdad.'),
(35, 2, 4, 'El desayuno artesanal es riquísimo. Avisen que no van a tener señal.'),
(36, 1, 5, 'La carpa es más cómoda que muchos hoteles. La chimenea, un acierto.'),
(36, 2, 4, 'Los guías conocen cada sendero. A la noche refresca mucho.'),
(37, 1, 5, 'El río y las formaciones rocosas son un espectáculo.'),
(37, 2, 3, 'Hermoso entorno, pero el agua caliente tardaba en llegar.'),
(38, 1, 5, 'La cata al atardecer entre los viñedos fue el mejor momento del viaje.'),
(38, 2, 4, 'Domo muy cómodo y desayuno con productos de la finca.');

INSERT INTO users (first_name, last_name, email, password, role)
SELECT first_name, last_name, email, '!', 'USER'
FROM dev_seed_reviewers
ORDER BY slot;

INSERT INTO reservations
    (check_in, check_out, total_price, lodging_id, user_id, version,
     guest_email, guest_name, guest_phone, status, created_at)
SELECT CURDATE() - INTERVAL (46 + 3 * s.stay_no + 2 + MOD(s.lodging_id, 3)) DAY,
       CURDATE() - INTERVAL (46 + 3 * s.stay_no) DAY,
       (2 + MOD(s.lodging_id, 3)) * l.price_per_night,
       l.id, u.id, 0,
       u.email, CONCAT(u.first_name, ' ', u.last_name), '+5491100000000',
       'CONFIRMED',
       TIMESTAMP(CURDATE() - INTERVAL (46 + 3 * s.stay_no + 14) DAY)
FROM dev_seed_more_reviews s
JOIN dev_seed_reviewers r ON r.slot = MOD(s.stay_no, 3)
JOIN users u ON u.email = r.email
JOIN lodgings l ON l.id = s.lodging_id
ORDER BY s.stay_no DESC;

INSERT INTO ratings (score, comment, created_at, lodging_id, user_id)
SELECT s.rating_score, s.rating_comment,
       TIMESTAMP(CURDATE() - INTERVAL (46 + 3 * s.stay_no) DAY), s.lodging_id, u.id
FROM dev_seed_more_reviews s
JOIN dev_seed_reviewers r ON r.slot = MOD(s.stay_no, 3)
JOIN users u ON u.email = r.email
ORDER BY s.stay_no DESC;

DROP TEMPORARY TABLE dev_seed_more_reviews;
DROP TEMPORARY TABLE dev_seed_reviewers;
