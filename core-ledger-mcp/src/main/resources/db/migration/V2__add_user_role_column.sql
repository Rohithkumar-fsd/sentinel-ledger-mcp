-- V2__add_user_role_column.sql
ALTER TABLE users
    ADD COLUMN role VARCHAR(30) NOT NULL DEFAULT 'CUSTOMER',
    ADD COLUMN password_hash VARCHAR(255);