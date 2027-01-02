-- GazDelivery database schema (MySQL 8 / MariaDB)
CREATE DATABASE IF NOT EXISTS gazdelivery CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE gazdelivery;

CREATE TABLE IF NOT EXISTS roles (
  id TINYINT PRIMARY KEY,
  name VARCHAR(20) NOT NULL UNIQUE
) ENGINE=InnoDB;
INSERT IGNORE INTO roles VALUES (1,'customer'),(2,'station'),(3,'rider'),(4,'admin');

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id TINYINT NOT NULL,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(190) NULL,
  password_hash VARCHAR(255) NOT NULL,
  is_online TINYINT(1) NOT NULL DEFAULT 0,           -- riders
  current_lat DECIMAL(10,7) NULL,                     -- riders / station location
  current_lng DECIMAL(10,7) NULL,
  fcm_token VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_phone (phone),
  KEY idx_users_role (role_id),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,                          -- station owner account
  name VARCHAR(160) NOT NULL,
  address VARCHAR(255) NOT NULL DEFAULT '',
  phone VARCHAR(30) NOT NULL DEFAULT '',
  lat DECIMAL(10,7) NOT NULL,
  lng DECIMAL(10,7) NOT NULL,
  is_approved TINYINT(1) NOT NULL DEFAULT 0,          -- admin approves
  is_open TINYINT(1) NOT NULL DEFAULT 1,
  rating_avg DECIMAL(3,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_stations_geo (lat,lng),
  CONSTRAINT fk_stations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cylinders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  station_id INT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,                          -- e.g. Butane 6 kg
  size_kg DECIMAL(5,1) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  stock INT NOT NULL DEFAULT 0,
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_cyl_station FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE,
  KEY idx_cyl_station (station_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_id INT UNSIGNED NOT NULL,
  station_id INT UNSIGNED NOT NULL,
  rider_id INT UNSIGNED NULL,
  status ENUM('pending','accepted','rejected','assigned','picked_up','on_the_way','delivered','cancelled') NOT NULL DEFAULT 'pending',
  items_json JSON NOT NULL,                           -- [{cylinder_id,name,qty,price}]
  subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
  delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  total DECIMAL(10,2) NOT NULL DEFAULT 0,
  pay_method ENUM('mtn_momo','orange_money','cash') NOT NULL DEFAULT 'cash',
  pay_status ENUM('unpaid','pending','paid','failed','refunded') NOT NULL DEFAULT 'unpaid',
  pay_ref VARCHAR(80) NULL,
  customer_lat DECIMAL(10,7) NULL,
  customer_lng DECIMAL(10,7) NULL,
  address VARCHAR(255) NOT NULL DEFAULT '',
  note VARCHAR(255) NULL,
  client_key VARCHAR(80) NULL,                        -- idempotency
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_orders_clientkey (client_key),
  KEY idx_orders_customer (customer_id),
  KEY idx_orders_station (station_id),
  KEY idx_orders_rider (rider_id),
  KEY idx_orders_status (status),
  CONSTRAINT fk_ord_customer FOREIGN KEY (customer_id) REFERENCES users(id),
  CONSTRAINT fk_ord_station FOREIGN KEY (station_id) REFERENCES stations(id),
  CONSTRAINT fk_ord_rider FOREIGN KEY (rider_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- rider location history (real-time tracking trail)
CREATE TABLE IF NOT EXISTS rider_locations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rider_id INT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NULL,
  lat DECIMAL(10,7) NOT NULL,
  lng DECIMAL(10,7) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_rl_rider_time (rider_id, created_at),
  CONSTRAINT fk_rl_rider FOREIGN KEY (rider_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reviews (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_id INT UNSIGNED NOT NULL,
  station_id INT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NULL,
  rider_id INT UNSIGNED NULL,
  rating TINYINT NOT NULL,
  comment VARCHAR(500) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rev_customer FOREIGN KEY (customer_id) REFERENCES users(id),
  CONSTRAINT fk_rev_station FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE,
  CONSTRAINT fk_rev_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_rev_rider FOREIGN KEY (rider_id) REFERENCES users(id) ON DELETE SET NULL,
  CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS complaints (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NULL,
  subject VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  status ENUM('open','in_progress','resolved','closed') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_comp_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_comp_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  provider ENUM('mtn_momo','orange_money','cash') NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  phone VARCHAR(30) NOT NULL DEFAULT '',
  provider_ref VARCHAR(120) NULL,
  status ENUM('pending','paid','failed','refunded') NOT NULL DEFAULT 'pending',
  raw_response TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;
