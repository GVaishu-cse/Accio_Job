-- Runs once when the MySQL data volume is initialized.
-- Ensures the primary database uses InnoDB/utf8mb4/utf8mb4_unicode_ci
-- and provisions an isolated test database for integration tests.

ALTER DATABASE `twiggy_genie`
  CHARACTER SET = utf8mb4
  COLLATE = utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS `twiggy_genie_test`
  CHARACTER SET = utf8mb4
  COLLATE = utf8mb4_unicode_ci;

-- Grant the application user access to the dedicated integration test database.
-- (In production, restrict this account to only the production database.)
GRANT ALL PRIVILEGES ON `twiggy_genie_test`.* TO 'twiggy_user'@'%';
FLUSH PRIVILEGES;
