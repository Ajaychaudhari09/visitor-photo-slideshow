CREATE DATABASE IF NOT EXISTS lumenwall CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE lumenwall;

CREATE TABLE IF NOT EXISTS visitors (
    id CHAR(36) PRIMARY KEY,
    display_name VARCHAR(40) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    consent_at DATETIME(6) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    last_active_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS photos (
    id CHAR(36) PRIMARY KEY,
    visitor_id CHAR(36) NOT NULL,
    stored_name VARCHAR(80) NOT NULL,
    mime_type VARCHAR(32) NOT NULL,
    width INT NOT NULL,
    height INT NOT NULL,
    hidden TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL,
    deleted_at DATETIME(6) NULL,
    INDEX idx_photos_visitor (visitor_id, deleted_at, hidden, created_at),
    INDEX idx_photos_wall (deleted_at, hidden, created_at),
    CONSTRAINT fk_photos_visitor FOREIGN KEY (visitor_id) REFERENCES visitors(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE visitors
    ADD COLUMN IF NOT EXISTS email VARCHAR(120) NULL UNIQUE,
    ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255) NULL;

CREATE TABLE IF NOT EXISTS photo_ratings (
    id CHAR(36) PRIMARY KEY,
    photo_id CHAR(36) NOT NULL,
    visitor_id CHAR(36) NOT NULL,
    stars TINYINT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    UNIQUE KEY uniq_photo_visitor_rating (photo_id, visitor_id),
    CONSTRAINT fk_rating_photo FOREIGN KEY (photo_id) REFERENCES photos(id) ON DELETE CASCADE,
    CONSTRAINT fk_rating_visitor FOREIGN KEY (visitor_id) REFERENCES visitors(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
