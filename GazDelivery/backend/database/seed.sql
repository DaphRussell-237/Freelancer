-- Seed data: run after schema.sql. DEMO ONLY password: GazDemo-Change-Me-2027! — CHANGE/DELETE ALL SEEDED ACCOUNTS BEFORE GOING PUBLIC (see docs/GO-PUBLIC.md)
-- Admin: phone 0700000000
INSERT IGNORE INTO users (id, role_id, name, phone, email, password_hash) VALUES
(1, 4, 'Administrator', '0700000000', 'admin@gaz.local', '$2y$10$bLZBY5jWj9WHROPyqrzH.uj4qdMydOJ7eFdsMOfSZ.A4nXmblWLTa'),
(2, 2, 'Station Manager', '0700000001', 'station@gaz.local', '$2y$10$bLZBY5jWj9WHROPyqrzH.uj4qdMydOJ7eFdsMOfSZ.A4nXmblWLTa'),
(3, 1, 'Demo Customer', '0700000002', 'customer@gaz.local', '$2y$10$bLZBY5jWj9WHROPyqrzH.uj4qdMydOJ7eFdsMOfSZ.A4nXmblWLTa'),
(4, 3, 'Demo Rider', '0700000003', 'rider@gaz.local', '$2y$10$bLZBY5jWj9WHROPyqrzH.uj4qdMydOJ7eFdsMOfSZ.A4nXmblWLTa');

INSERT IGNORE INTO stations (id, user_id, name, address, phone, lat, lng, is_approved, is_open) VALUES
(1, 2, 'Central Gas Station', '12 Main Street, Bamenda', '0700000001', 5.96310, 9.23880, 1, 1),
(2, NULL, 'Airport Gas Depot', 'Airport Road, Bamenda', '0700000099', 5.99000, 9.27000, 1, 1);

INSERT IGNORE INTO cylinders (station_id, name, size_kg, price, stock) VALUES
(1, 'Butane 6 kg', 6, 24.00, 40),
(1, 'Butane 13 kg', 13, 39.00, 25),
(1, 'Propane 19 kg', 19, 52.00, 12),
(1, 'Propane 47 kg', 47, 98.00, 5),
(2, 'Butane 6 kg', 6, 25.00, 80),
(2, 'Butane 13 kg', 13, 40.00, 60);
