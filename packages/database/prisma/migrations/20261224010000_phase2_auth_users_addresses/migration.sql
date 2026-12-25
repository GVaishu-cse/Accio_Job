-- CreateTable: users
CREATE TABLE `users` (
    `id` CHAR(36) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `full_name` VARCHAR(255) NOT NULL,
    `phone_number` VARCHAR(32) NULL,
    `role` ENUM('USER', 'ADMIN') NOT NULL DEFAULT 'USER',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `email_verified` BOOLEAN NOT NULL DEFAULT false,
    `is_evaluation_user` BOOLEAN NOT NULL DEFAULT false,
    `last_login_at` DATETIME(0) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0) ON UPDATE CURRENT_TIMESTAMP(0),

    UNIQUE INDEX `uq_users_email`(`email`),
    INDEX `idx_users_role`(`role`),
    INDEX `idx_users_is_active`(`is_active`),
    INDEX `idx_users_is_evaluation_user`(`is_evaluation_user`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: user_profiles
CREATE TABLE `user_profiles` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `diet` ENUM('VEG', 'JAIN', 'EGGETARIAN', 'NONVEG') NOT NULL DEFAULT 'VEG',
    `allergens` JSON NOT NULL,
    `preferred_city` VARCHAR(100) NULL,
    `budget` DECIMAL(10, 2) NULL,
    `spice_preference` TINYINT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0) ON UPDATE CURRENT_TIMESTAMP(0),

    UNIQUE INDEX `uq_user_profiles_user_id`(`user_id`),
    INDEX `idx_user_profiles_diet`(`diet`),
    INDEX `idx_user_profiles_preferred_city`(`preferred_city`),
    CONSTRAINT `chk_user_profiles_budget` CHECK (`budget` IS NULL OR `budget` > 0),
    CONSTRAINT `chk_user_profiles_spice_preference` CHECK (`spice_preference` IS NULL OR (`spice_preference` BETWEEN 0 AND 5)),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: addresses
CREATE TABLE `addresses` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `label` ENUM('HOME', 'WORK', 'OTHER') NOT NULL,
    `recipient_name` VARCHAR(255) NOT NULL,
    `phone_number` VARCHAR(32) NOT NULL,
    `address_line_1` VARCHAR(255) NOT NULL,
    `address_line_2` VARCHAR(255) NULL,
    `landmark` VARCHAR(255) NULL,
    `city` VARCHAR(100) NOT NULL,
    `state` VARCHAR(100) NOT NULL,
    `postal_code` VARCHAR(20) NOT NULL,
    `country` VARCHAR(100) NOT NULL DEFAULT 'India',
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0) ON UPDATE CURRENT_TIMESTAMP(0),

    INDEX `idx_addresses_user_id`(`user_id`),
    INDEX `idx_addresses_user_default`(`user_id`, `is_default`),
    CONSTRAINT `chk_addresses_latitude` CHECK (`latitude` IS NULL OR (`latitude` BETWEEN -90 AND 90)),
    CONSTRAINT `chk_addresses_longitude` CHECK (`longitude` IS NULL OR (`longitude` BETWEEN -180 AND 180)),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: refresh_tokens
CREATE TABLE `refresh_tokens` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `expires_at` DATETIME(0) NOT NULL,
    `revoked_at` DATETIME(0) NULL,
    `replaced_by_token_hash` CHAR(64) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `user_agent` VARCHAR(512) NULL,
    `ip_address` VARCHAR(45) NULL,

    UNIQUE INDEX `uq_refresh_tokens_token_hash`(`token_hash`),
    INDEX `idx_refresh_tokens_user_id`(`user_id`),
    INDEX `idx_refresh_tokens_expires_at`(`expires_at`),
    INDEX `idx_refresh_tokens_revoked_at`(`revoked_at`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `user_profiles`
  ADD CONSTRAINT `fk_user_profiles_user`
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `addresses`
  ADD CONSTRAINT `fk_addresses_user`
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens`
  ADD CONSTRAINT `fk_refresh_tokens_user`
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;
