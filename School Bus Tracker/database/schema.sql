CREATE DATABASE IF NOT EXISTS school_bus_tracker
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE school_bus_tracker;
SET FOREIGN_KEY_CHECKS = 0;

-- ===== TENANCY =====
CREATE TABLE tenants (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  region VARCHAR(60) DEFAULT 'default',
  plan VARCHAR(40) DEFAULT 'standard',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE schools (
  id CHAR(36) PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(20) NOT NULL,
  timezone VARCHAR(60) DEFAULT 'UTC',
  missed_boarding_notify TINYINT(1) DEFAULT 0,
  geofence_radius_m INT DEFAULT 80,
  dwell_seconds INT DEFAULT 20,
  stale_threshold_s INT DEFAULT 60,
  delay_threshold_min INT DEFAULT 10,
  quiet_hours_start TIME NULL,
  quiet_hours_end TIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  UNIQUE KEY uq_school_code (tenant_id, code)
);

-- ===== IAM =====
CREATE TABLE roles (
  code VARCHAR(20) PRIMARY KEY,
  name VARCHAR(60) NOT NULL
);
INSERT INTO roles VALUES
  ('SA','School Administrator'),('TA','Transportation Administrator'),
  ('DSP','Dispatcher'),('DRV','Driver'),('PAR','Parent/Guardian'),
  ('ITA','IT Administrator'),('AUD','Auditor'),('SUP','Support Agent');

CREATE TABLE permissions (
  code VARCHAR(60) PRIMARY KEY,
  description VARCHAR(160) NOT NULL
);
INSERT INTO permissions VALUES
  ('bus.view','View buses'),('bus.manage','Create/edit buses'),
  ('driver.view','View drivers'),('driver.manage','Create/edit drivers'),
  ('route.view','View routes'),('route.manage','Create/edit routes'),
  ('student.view','View students'),('student.manage','Create/edit students'),
  ('guardian.view','View guardians'),('guardian.manage','Create/edit guardians'),
  ('trip.view','View trips'),('trip.manage','Start/end trips'),
  ('track.view','View live tracking'),('track.ingest','Ingest GPS'),
  ('attendance.record','Record boarding/alighting'),
  ('incident.view','View incidents'),('incident.manage','Manage incidents'),
  ('alert.ack','Acknowledge alerts'),
  ('report.view','View reports'),('report.export','Export reports'),
  ('audit.view','View audit log'),
  ('user.manage','Manage users'),('role.manage','Manage roles'),
  ('config.manage','Manage system config'),
  ('data.import','Import data'),('data.export','Export data'),
  ('consent.manage','Manage consent'),
  ('school.manage','Manage schools/tenants');

CREATE TABLE role_permissions (
  role_code VARCHAR(20) NOT NULL,
  permission_code VARCHAR(60) NOT NULL,
  PRIMARY KEY (role_code, permission_code),
  FOREIGN KEY (role_code) REFERENCES roles(code) ON DELETE CASCADE,
  FOREIGN KEY (permission_code) REFERENCES permissions(code) ON DELETE CASCADE
);

-- SA: read-mostly + policy oversight
INSERT INTO role_permissions VALUES
  ('SA','bus.view'),('SA','driver.view'),('SA','route.view'),
  ('SA','student.view'),('SA','guardian.view'),('SA','trip.view'),
  ('SA','track.view'),('SA','incident.view'),('SA','incident.manage'),
  ('SA','report.view'),('SA','report.export'),('SA','audit.view'),
  ('SA','alert.ack'),('SA','config.manage');

-- TA: full master data
INSERT INTO role_permissions VALUES
  ('TA','bus.view'),('TA','bus.manage'),('TA','driver.view'),('TA','driver.manage'),
  ('TA','route.view'),('TA','route.manage'),('TA','student.view'),('TA','student.manage'),
  ('TA','guardian.view'),('TA','guardian.manage'),('TA','trip.view'),('TA','track.view'),
  ('TA','incident.view'),('TA','incident.manage'),('TA','report.view'),('TA','report.export'),
  ('TA','config.manage'),('TA','data.import'),('TA','data.export'),
  ('TA','consent.manage'),('TA','alert.ack');

-- DSP: live operations
INSERT INTO role_permissions VALUES
  ('DSP','bus.view'),('DSP','driver.view'),('DSP','route.view'),
  ('DSP','student.view'),('DSP','guardian.view'),('DSP','trip.view'),
  ('DSP','trip.manage'),('DSP','track.view'),('DSP','incident.view'),
  ('DSP','incident.manage'),('DSP','alert.ack'),('DSP','report.view');

-- DRV: trip execution + attendance + SOS
INSERT INTO role_permissions VALUES
  ('DRV','trip.view'),('DRV','trip.manage'),('DRV','track.ingest'),
  ('DRV','attendance.record'),('DRV','incident.manage'),('DRV','student.view');

-- PAR: scoped view only
INSERT INTO role_permissions VALUES
  ('PAR','trip.view'),('PAR','track.view'),('PAR','student.view');

-- ITA: admin
INSERT INTO role_permissions VALUES
  ('ITA','user.manage'),('ITA','role.manage'),('ITA','config.manage'),
  ('ITA','audit.view'),('ITA','report.view'),('ITA','report.export'),
  ('ITA','bus.view'),('ITA','driver.view'),('ITA','trip.view'),
  ('ITA','track.view'),('ITA','school.manage');

-- AUD: compliance read-only
INSERT INTO role_permissions VALUES
  ('AUD','audit.view'),('AUD','report.view'),('AUD','report.export'),
  ('AUD','incident.view'),('AUD','student.view'),('AUD','trip.view'),
  ('AUD','consent.manage');

-- SUP: scoped troubleshooting
INSERT INTO role_permissions VALUES
  ('SUP','bus.view'),('SUP','driver.view'),('SUP','trip.view'),
  ('SUP','track.view'),('SUP','incident.view'),('SUP','report.view'),
  ('SUP','guardian.view');

CREATE TABLE users (
  id CHAR(36) PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  school_id CHAR(36) NULL,
  email VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role_code VARCHAR(20) NOT NULL,
  phone VARCHAR(30) NULL,
  status ENUM('active','suspended','invited') DEFAULT 'active',
  mfa_enabled TINYINT(1) DEFAULT 0,
  failed_attempts INT DEFAULT 0,
  locked_until DATETIME NULL,
  last_login DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE SET NULL,
  FOREIGN KEY (role_code) REFERENCES roles(code),
  UNIQUE KEY uq_user_email (tenant_id, email),
  INDEX idx_users_role (role_code)
);

CREATE TABLE sessions (
  token VARCHAR(128) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  ip VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sessions_expiry (expires_at)
);

-- ===== MASTER DATA =====
CREATE TABLE buses (
  id CHAR(36) PRIMARY KEY,
  school_id CHAR(36) NOT NULL,
  plate_no VARCHAR(20) NOT NULL,
  capacity INT NOT NULL DEFAULT 40,
  model VARCHAR(80) NULL,
  gps_device_id VARCHAR(80) NULL,
  status ENUM('active','maintenance','retired') DEFAULT 'active',
  insurance_expiry DATE NULL,
  inspection_expiry DATE NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  UNIQUE KEY uq_bus_plate (school_id, plate_no)
);

CREATE TABLE drivers (
  id CHAR(36) PRIMARY KEY,
  school_id CHAR(36) NOT NULL,
  user_id CHAR(36) NULL,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NULL,
  license_no VARCHAR(40) NOT NULL,
  license_expiry DATE NOT NULL,
  assigned_bus_id CHAR(36) NULL,
  status ENUM('active','inactive') DEFAULT 'active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_bus_id) REFERENCES buses(id) ON DELETE SET NULL
);

CREATE TABLE routes (
  id CHAR(36) PRIMARY KEY,
  school_id CHAR(36) NOT NULL,
  name VARCHAR(120) NOT NULL,
  direction ENUM('to_school','from_school') DEFAULT 'to_school',
  geofence_radius_m INT DEFAULT 80,
  dwell_seconds INT DEFAULT 20,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
);

CREATE TABLE stops (
  id CHAR(36) PRIMARY KEY,
  route_id CHAR(36) NOT NULL,
  name VARCHAR(120) NOT NULL,
  lat DECIMAL(10,7) NOT NULL,
  lng DECIMAL(10,7) NOT NULL,
  sequence INT NOT NULL,
  scheduled_time TIME NULL,
  FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE,
  INDEX idx_stops_route_seq (route_id, sequence)
);

CREATE TABLE students (
  id CHAR(36) PRIMARY KEY,
  school_id CHAR(36) NOT NULL,
  admission_no VARCHAR(40) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  rfid_tag VARCHAR(80) NULL,
  qr_code VARCHAR(120) NULL,
  status ENUM('active','inactive') DEFAULT 'active',
  consent_granted TINYINT(1) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  UNIQUE KEY uq_student_adm (school_id, admission_no),
  INDEX idx_student_rfid (rfid_tag)
);

CREATE TABLE guardians (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NULL,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(160) NULL,
  notification_opt_in TINYINT(1) DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE student_guardians (
  student_id CHAR(36) NOT NULL,
  guardian_id CHAR(36) NOT NULL,
  authorized_for_pickup TINYINT(1) DEFAULT 1,
  PRIMARY KEY (student_id, guardian_id),
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (guardian_id) REFERENCES guardians(id) ON DELETE CASCADE
);

CREATE TABLE student_assignments (
  id CHAR(36) PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  route_id CHAR(36) NOT NULL,
  stop_id CHAR(36) NOT NULL,
  bus_id CHAR(36) NOT NULL,
  direction ENUM('to_school','from_school') DEFAULT 'to_school',
  effective_from DATE NOT NULL,
  effective_to DATE NULL,
  active TINYINT(1) DEFAULT 1,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE,
  FOREIGN KEY (stop_id) REFERENCES stops(id) ON DELETE CASCADE,
  FOREIGN KEY (bus_id) REFERENCES buses(id) ON DELETE CASCADE,
  INDEX idx_assign_student (student_id, active)
);

CREATE TABLE consent_records (
  id CHAR(36) PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  purpose VARCHAR(80) NOT NULL,
  method VARCHAR(40) NOT NULL,
  granted_by VARCHAR(160) NOT NULL,
  granted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

-- ===== TRIPS & TRACKING =====
CREATE TABLE trips (
  id CHAR(36) PRIMARY KEY,
  school_id CHAR(36) NOT NULL,
  route_id CHAR(36) NOT NULL,
  bus_id CHAR(36) NOT NULL,
  driver_id CHAR(36) NOT NULL,
  service_date DATE NOT NULL,
  status ENUM('scheduled','started','paused','completed','cancelled') DEFAULT 'scheduled',
  started_at DATETIME NULL,
  ended_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  FOREIGN KEY (route_id) REFERENCES routes(id),
  FOREIGN KEY (bus_id) REFERENCES buses(id),
  FOREIGN KEY (driver_id) REFERENCES drivers(id),
  INDEX idx_trips_status (status, service_date)
);

CREATE TABLE location_points (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  trip_id CHAR(36) NOT NULL,
  recorded_at DATETIME NOT NULL,
  lat DECIMAL(10,7) NOT NULL,
  lng DECIMAL(10,7) NOT NULL,
  accuracy DECIMAL(6,2) NULL,
  speed DECIMAL(6,2) NULL,
  source ENUM('device','mobile','manual') DEFAULT 'device',
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE,
  INDEX idx_loc_trip_time (trip_id, recorded_at)
);

CREATE TABLE trip_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  trip_id CHAR(36) NOT NULL,
  type VARCHAR(40) NOT NULL,
  occurred_at DATETIME NOT NULL,
  lat DECIMAL(10,7) NULL,
  lng DECIMAL(10,7) NULL,
  metadata JSON NULL,
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
);

CREATE TABLE geofence_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  trip_id CHAR(36) NOT NULL,
  stop_id CHAR(36) NULL,
  type ENUM('stop_arrival','stop_departure','school_arrival','route_deviation') NOT NULL,
  triggered_at DATETIME NOT NULL,
  dwell_seconds INT NULL,
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE,
  INDEX idx_geo_trip (trip_id, triggered_at)
);

CREATE TABLE attendance_events (
  id CHAR(36) PRIMARY KEY,
  trip_id CHAR(36) NOT NULL,
  student_id CHAR(36) NOT NULL,
  stop_id CHAR(36) NULL,
  event_type ENUM('board','alight') NOT NULL,
  method ENUM('rfid','qr','manual') NOT NULL,
  recorded_at DATETIME NOT NULL,
  recorded_by CHAR(36) NULL,
  override_reason VARCHAR(120) NULL,
  duplicate_flag TINYINT(1) DEFAULT 0,
  synced TINYINT(1) DEFAULT 1,
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES students(id),
  FOREIGN KEY (stop_id) REFERENCES stops(id),
  INDEX idx_att_trip_student (trip_id, student_id)
);

-- ===== INCIDENTS & ALERTS =====
CREATE TABLE incidents (
  id CHAR(36) PRIMARY KEY,
  trip_id CHAR(36) NULL,
  school_id CHAR(36) NOT NULL,
  type VARCHAR(60) NOT NULL,
  severity ENUM('low','medium','high','critical') DEFAULT 'medium',
  status ENUM('open','acknowledged','in_review','closed') DEFAULT 'open',
  description TEXT NULL,
  reported_by CHAR(36) NULL,
  acknowledged_by CHAR(36) NULL,
  acknowledged_at DATETIME NULL,
  closed_at DATETIME NULL,
  close_notes TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE SET NULL,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (acknowledged_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE alerts (
  id CHAR(36) PRIMARY KEY,
  incident_id CHAR(36) NULL,
  trip_id CHAR(36) NULL,
  school_id CHAR(36) NOT NULL,
  type VARCHAR(60) NOT NULL,
  severity ENUM('low','medium','high','critical') DEFAULT 'medium',
  status ENUM('open','acknowledged','closed') DEFAULT 'open',
  message VARCHAR(255) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  acknowledged_by CHAR(36) NULL,
  acknowledged_at DATETIME NULL,
  escalated_at DATETIME NULL,
  escalation_level INT DEFAULT 0,
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE SET NULL,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  INDEX idx_alerts_status (status, severity, created_at)
);

-- ===== NOTIFICATIONS =====
CREATE TABLE notifications (
  id CHAR(36) PRIMARY KEY,
  recipient_user_id CHAR(36) NULL,
  recipient_guardian_id CHAR(36) NULL,
  channel ENUM('push','email','sms','web') NOT NULL,
  event_type VARCHAR(60) NOT NULL,
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  status ENUM('queued','sent','delivered','failed') DEFAULT 'queued',
  attempts INT DEFAULT 0,
  last_error TEXT NULL,
  related_trip_id CHAR(36) NULL,
  related_alert_id CHAR(36) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME NULL,
  FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (recipient_guardian_id) REFERENCES guardians(id) ON DELETE CASCADE,
  INDEX idx_notif_status (status, created_at)
);

CREATE TABLE notification_preferences (
  id CHAR(36) PRIMARY KEY,
  guardian_id CHAR(36) NOT NULL,
  event_type VARCHAR(60) NOT NULL,
  channel ENUM('push','email','sms','web') NOT NULL,
  enabled TINYINT(1) DEFAULT 1,
  FOREIGN KEY (guardian_id) REFERENCES guardians(id) ON DELETE CASCADE,
  UNIQUE KEY uq_np (guardian_id, event_type, channel)
);

-- ===== AUDIT =====
CREATE TABLE audit_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor_user_id CHAR(36) NULL,
  actor_role VARCHAR(20) NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(60) NULL,
  entity_id VARCHAR(64) NULL,
  detail JSON NULL,
  ip VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  occurred_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_actor_time (actor_user_id, occurred_at),
  INDEX idx_audit_entity (entity_type, entity_id)
);

-- ===== BUS DOCUMENTS (BR-11 / FR-12) =====
CREATE TABLE document_expiry_alerts (
  id CHAR(36) PRIMARY KEY,
  entity_type ENUM('driver','bus') NOT NULL,
  entity_id CHAR(36) NOT NULL,
  document_type VARCHAR(60) NOT NULL,
  expiry_date DATE NOT NULL,
  last_notified_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

SET FOREIGN_KEY_CHECKS = 1;