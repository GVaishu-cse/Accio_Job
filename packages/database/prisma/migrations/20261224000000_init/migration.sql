-- CreateTable
CREATE TABLE `restaurants` (
    `id` VARCHAR(10) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `city` VARCHAR(100) NOT NULL,
    `cuisine` VARCHAR(150) NOT NULL,
    `description` TEXT NOT NULL,
    `latitude` DECIMAL(10, 7) NOT NULL,
    `longitude` DECIMAL(10, 7) NOT NULL,
    `rating` DECIMAL(3, 2) NOT NULL,
    `open_hours` JSON NOT NULL,
    `is_open` BOOLEAN NOT NULL,
    `price_band` TINYINT NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0) ON UPDATE CURRENT_TIMESTAMP(0),

    INDEX `idx_restaurants_city`(`city`),
    INDEX `idx_restaurants_is_open`(`is_open`),
    INDEX `idx_restaurants_rating`(`rating`),
    INDEX `idx_restaurants_cuisine`(`cuisine`),
    INDEX `idx_restaurants_city_open_rating`(`city`, `is_open`, `rating`),
    CONSTRAINT `chk_restaurants_latitude` CHECK (`latitude` BETWEEN -90 AND 90),
    CONSTRAINT `chk_restaurants_longitude` CHECK (`longitude` BETWEEN -180 AND 180),
    CONSTRAINT `chk_restaurants_rating` CHECK (`rating` BETWEEN 0 AND 5),
    CONSTRAINT `chk_restaurants_price_band` CHECK (`price_band` BETWEEN 1 AND 4),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dishes` (
    `id` VARCHAR(10) NOT NULL,
    `restaurant_id` VARCHAR(10) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `veg_type` ENUM('veg', 'egg', 'nonveg') NOT NULL,
    `jain_friendly` BOOLEAN NOT NULL,
    `spice_level` TINYINT NOT NULL,
    `allergens` JSON NOT NULL,
    `price` DECIMAL(10, 2) NOT NULL,
    `prep_minutes` INTEGER NOT NULL,
    `rating` DECIMAL(3, 2) NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0) ON UPDATE CURRENT_TIMESTAMP(0),

    INDEX `idx_dishes_restaurant_id`(`restaurant_id`),
    INDEX `idx_dishes_veg_type`(`veg_type`),
    INDEX `idx_dishes_jain_friendly`(`jain_friendly`),
    INDEX `idx_dishes_spice_level`(`spice_level`),
    INDEX `idx_dishes_price`(`price`),
    INDEX `idx_dishes_rating`(`rating`),
    INDEX `idx_dishes_restaurant_veg_price`(`restaurant_id`, `veg_type`, `price`),
    CONSTRAINT `chk_dishes_spice_level` CHECK (`spice_level` BETWEEN 0 AND 5),
    CONSTRAINT `chk_dishes_price` CHECK (`price` >= 0),
    CONSTRAINT `chk_dishes_prep_minutes` CHECK (`prep_minutes` > 0),
    CONSTRAINT `chk_dishes_rating` CHECK (`rating` BETWEEN 0 AND 5),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `evaluation_intents` (
    `id` INTEGER NOT NULL,
    `profile` JSON NOT NULL,
    `request_text` TEXT NOT NULL,
    `expected_outcome` JSON NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0) ON UPDATE CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dataset_imports` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `dataset_version` VARCHAR(50) NOT NULL,
    `source_filename` VARCHAR(255) NOT NULL,
    `record_type` VARCHAR(50) NOT NULL,
    `total_records` INTEGER NOT NULL,
    `successful_records` INTEGER NOT NULL,
    `failed_records` INTEGER NOT NULL,
    `status` VARCHAR(30) NOT NULL,
    `checksum` VARCHAR(128) NOT NULL,
    `started_at` DATETIME(0) NOT NULL,
    `completed_at` DATETIME(0) NULL,
    `error_report` JSON NULL,

    INDEX `idx_dataset_imports_version_type_status`(`dataset_version`, `record_type`, `status`),
    INDEX `idx_dataset_imports_checksum`(`checksum`),
    CONSTRAINT `chk_dataset_imports_counts` CHECK (`total_records` >= 0 AND `successful_records` >= 0 AND `failed_records` >= 0),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `dishes` ADD CONSTRAINT `fk_dishes_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
