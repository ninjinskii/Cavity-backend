CREATE DATABASE IF NOT EXISTS cavity CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE cavity;

CREATE TABLE IF NOT EXISTS `account` (
  id int NOT NULL AUTO_INCREMENT,
  email varchar(255) COLLATE utf8mb4_bin NOT NULL,
  password varchar(255) NOT NULL,
  registration_code int,
  reset_token varchar(255),
  session_version varchar(36) NOT NULL,
  last_user varchar(255),
  last_update_time bigint,
  PRIMARY KEY (`id`),
  UNIQUE KEY account_email_key (`email`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `bottle` (
  _id int NOT NULL AUTO_INCREMENT,
  id int NOT NULL,
  account_id int NOT NULL,
  wine_id int NOT NULL,
  vintage int NOT NULL,
  apogee int,
  is_favorite int NOT NULL,
  price float NOT NULL,
  currency varchar(255),
  other_info text NOT NULL,
  buy_location varchar(255) NOT NULL,
  buy_date bigint NOT NULL,
  tasting_taste_comment text NOT NULL,
  bottle_size varchar(255) NOT NULL,
  consumed int NOT NULL,
  tasting_id int,
  selected boolean DEFAULT false NOT NULL,
  pdf_path varchar(255) DEFAULT '' NOT NULL,
  alcohol double,
  storage_location text DEFAULT ('') NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_bottle_account_id (`account_id`),
  UNIQUE KEY bottle_account_id_id_key (`account_id`, `id`),
  CONSTRAINT fk_bottle_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `county` (
  _id int NOT NULL AUTO_INCREMENT,
  id int NOT NULL,
  account_id int NOT NULL,
  name varchar(255) NOT NULL,
  pref_order int NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_county_account_id (`account_id`),
  UNIQUE KEY county_account_id_id_key (`account_id`, `id`),
  CONSTRAINT fk_county_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `f_review` (
  _id int NOT NULL AUTO_INCREMENT,
  account_id int NOT NULL,
  bottle_id int NOT NULL,
  review_id int NOT NULL,
  value int,
  PRIMARY KEY (`_id`),
  KEY idx_f_review_account_id (`account_id`),
  CONSTRAINT fk_f_review_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `friend` (
  _id int NOT NULL AUTO_INCREMENT,
  id int NOT NULL,
  account_id int NOT NULL,
  name varchar(255),
  img_path varchar(255) DEFAULT '' NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_friend_account_id (`account_id`),
  UNIQUE KEY friend_account_id_id_key (`account_id`, `id`),
  CONSTRAINT fk_friend_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `grape` (
  _id int NOT NULL AUTO_INCREMENT,
  id int NOT NULL,
  account_id int NOT NULL,
  name varchar(255) NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_grape_account_id (`account_id`),
  UNIQUE KEY grape_account_id_id_key (`account_id`, `id`),
  CONSTRAINT fk_grape_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `history_entry` (
  _id int NOT NULL AUTO_INCREMENT,
  id int NOT NULL,
  account_id int NOT NULL,
  date bigint NOT NULL,
  bottle_id int NOT NULL,
  tasting_id int,
  comment text NOT NULL,
  type int,
  favorite int,
  PRIMARY KEY (`_id`),
  KEY idx_history_entry_account_id (`account_id`),
  UNIQUE KEY history_entry_account_id_id_key (`account_id`, `id`),
  CONSTRAINT fk_history_entry_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `history_x_friend` (
  _id int NOT NULL AUTO_INCREMENT,
  account_id int NOT NULL,
  history_entry_id int NOT NULL,
  friend_id int NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_history_x_friend_account_id (`account_id`),
  CONSTRAINT fk_history_x_friend_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `q_grape` (
  _id int NOT NULL AUTO_INCREMENT,
  account_id int NOT NULL,
  bottle_id int NOT NULL,
  grape_id int NOT NULL,
  percentage int NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_q_grape_account_id (`account_id`),
  CONSTRAINT fk_q_grape_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `review` (
  _id int NOT NULL AUTO_INCREMENT,
  id int NOT NULL,
  account_id int NOT NULL,
  contest_name varchar(255) NOT NULL,
  type int NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_review_account_id (`account_id`),
  UNIQUE KEY review_account_id_id_key (`account_id`, `id`),
  CONSTRAINT fk_review_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `tasting` (
  _id int NOT NULL AUTO_INCREMENT,
  id int NOT NULL,
  account_id int NOT NULL,
  date bigint NOT NULL,
  is_midday boolean NOT NULL,
  opportunity varchar(255) NOT NULL,
  done boolean NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_tasting_account_id (`account_id`),
  UNIQUE KEY tasting_account_id_id_key (`account_id`, `id`),
  CONSTRAINT fk_tasting_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `tasting_action` (
  _id int NOT NULL AUTO_INCREMENT,
  id int NOT NULL,
  account_id int NOT NULL,
  type varchar(255),
  bottle_id int NOT NULL,
  done int,
  PRIMARY KEY (`_id`),
  KEY idx_tasting_action_account_id (`account_id`),
  UNIQUE KEY tasting_action_account_id_id_key (`account_id`, `id`),
  CONSTRAINT fk_tasting_action_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `tasting_x_friend` (
  _id int NOT NULL AUTO_INCREMENT,
  account_id int NOT NULL,
  tasting_id int NOT NULL,
  friend_id int NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_tasting_x_friend_account_id (`account_id`),
  CONSTRAINT fk_tasting_x_friend_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `tag` (
  _id int NOT NULL AUTO_INCREMENT,
  id int NOT NULL,
  account_id int NOT NULL,
  name text NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_tag_account_id (`account_id`),
  UNIQUE KEY tag_account_id_id_key (`account_id`, `id`),
  CONSTRAINT fk_tag_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `tag_x_bottle` (
  _id int NOT NULL AUTO_INCREMENT,
  account_id int NOT NULL,
  tag_id int NOT NULL,
  bottle_id int NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_tag_x_bottle_account_id (`account_id`),
  CONSTRAINT fk_tag_x_bottle_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `wine` (
  _id int NOT NULL AUTO_INCREMENT,
  id int NOT NULL,
  account_id int NOT NULL,
  name varchar(255) NOT NULL,
  naming varchar(255) NOT NULL,
  color varchar(255) NOT NULL,
  cuvee varchar(255) NOT NULL,
  is_organic int NOT NULL,
  county_id int NOT NULL,
  hidden int NOT NULL,
  img_path varchar(255) DEFAULT '' NOT NULL,
  PRIMARY KEY (`_id`),
  KEY idx_wine_account_id (`account_id`),
  UNIQUE KEY wine_account_id_id_key (`account_id`, `id`),
  CONSTRAINT fk_wine_account FOREIGN KEY (`account_id`) REFERENCES `account` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rate_limit_counter (
  rule varchar(100) NOT NULL,
  scope varchar(32) NOT NULL,
  subject_digest char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  window_start bigint NOT NULL,
  count int NOT NULL,
  expires_at datetime(3) NOT NULL,
  PRIMARY KEY (rule, scope, subject_digest, window_start),
  KEY rate_limit_counter_expires_at_idx (expires_at)
) ENGINE=InnoDB;
