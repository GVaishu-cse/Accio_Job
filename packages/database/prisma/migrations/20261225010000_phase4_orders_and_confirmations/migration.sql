-- CreateTable: order_confirmations
CREATE TABLE `order_confirmations` (
    `id` CHAR(36) NOT NULL,
    `confirmation_id_hash` CHAR(64) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `cart_id` CHAR(36) NOT NULL,
    `restaurant_id` VARCHAR(10) NOT NULL,
    `delivery_address_id` CHAR(36) NOT NULL,
    `pricing_snapshot` JSON NOT NULL,
    `cart_snapshot` JSON NOT NULL,
    `address_snapshot` JSON NOT NULL,
    `special_instructions` TEXT NULL,
    `estimated_delivery_minutes` INTEGER NULL,
    `requires_high_value_approval` BOOLEAN NOT NULL DEFAULT false,
    `high_value_approved_at` DATETIME(0) NULL,
    `expires_at` DATETIME(0) NOT NULL,
    `consumed_at` DATETIME(0) NULL,
    `revoked_at` DATETIME(0) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    UNIQUE INDEX `uq_order_confirmations_hash`(`confirmation_id_hash`),
    INDEX `idx_order_confirmations_user_id`(`user_id`),
    INDEX `idx_order_confirmations_cart_id`(`cart_id`),
    INDEX `idx_order_confirmations_expires_at`(`expires_at`),
    INDEX `idx_order_confirmations_user_expires`(`user_id`, `expires_at`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: orders
CREATE TABLE `orders` (
    `id` CHAR(36) NOT NULL,
    `order_number` VARCHAR(32) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `restaurant_id` VARCHAR(10) NOT NULL,
    `delivery_address_id` CHAR(36) NOT NULL,
    `delivery_address_snapshot` JSON NOT NULL,
    `confirmation_id` CHAR(36) NOT NULL,
    `status` ENUM('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED') NOT NULL DEFAULT 'PLACED',
    `subtotal` DECIMAL(10, 2) NOT NULL,
    `delivery_fee` DECIMAL(10, 2) NOT NULL,
    `platform_fee` DECIMAL(10, 2) NOT NULL,
    `tax` DECIMAL(10, 2) NOT NULL,
    `discount` DECIMAL(10, 2) NOT NULL,
    `total` DECIMAL(10, 2) NOT NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'INR',
    `special_instructions` TEXT NULL,
    `estimated_delivery_minutes` INTEGER NULL,
    `simulator_next_transition_at` DATETIME(0) NULL,
    `placed_at` DATETIME(0) NOT NULL,
    `accepted_at` DATETIME(0) NULL,
    `preparing_at` DATETIME(0) NULL,
    `out_for_delivery_at` DATETIME(0) NULL,
    `delivered_at` DATETIME(0) NULL,
    `cancelled_at` DATETIME(0) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0) ON UPDATE CURRENT_TIMESTAMP(0),

    UNIQUE INDEX `uq_orders_order_number`(`order_number`),
    UNIQUE INDEX `uq_orders_confirmation_id`(`confirmation_id`),
    INDEX `idx_orders_user_id`(`user_id`),
    INDEX `idx_orders_restaurant_id`(`restaurant_id`),
    INDEX `idx_orders_status`(`status`),
    INDEX `idx_orders_placed_at`(`placed_at`),
    INDEX `idx_orders_user_placed`(`user_id`, `placed_at`),
    INDEX `idx_orders_simulator_due`(`status`, `simulator_next_transition_at`),
    CONSTRAINT `chk_orders_amounts_nonnegative` CHECK (`subtotal` >= 0 AND `delivery_fee` >= 0 AND `platform_fee` >= 0 AND `tax` >= 0 AND `discount` >= 0 AND `total` >= 0),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: order_items
CREATE TABLE `order_items` (
    `id` CHAR(36) NOT NULL,
    `order_id` CHAR(36) NOT NULL,
    `dish_id` VARCHAR(10) NOT NULL,
    `dish_name_snapshot` VARCHAR(255) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unit_price_snapshot` DECIMAL(10, 2) NOT NULL,
    `item_subtotal` DECIMAL(10, 2) NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_order_items_order_id`(`order_id`),
    INDEX `idx_order_items_dish_id`(`dish_id`),
    CONSTRAINT `chk_order_items_quantity` CHECK (`quantity` > 0),
    CONSTRAINT `chk_order_items_amounts` CHECK (`unit_price_snapshot` >= 0 AND `item_subtotal` >= 0),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: order_status_history
CREATE TABLE `order_status_history` (
    `id` CHAR(36) NOT NULL,
    `order_id` CHAR(36) NOT NULL,
    `previous_status` ENUM('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED') NULL,
    `new_status` ENUM('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED') NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `metadata` JSON NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_order_status_history_order_created`(`order_id`, `created_at`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: order_cancellations
CREATE TABLE `order_cancellations` (
    `id` CHAR(36) NOT NULL,
    `order_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `reason` VARCHAR(500) NOT NULL,
    `cancelled_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `uq_order_cancellations_order_id`(`order_id`),
    INDEX `idx_order_cancellations_user_id`(`user_id`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKeys
ALTER TABLE `order_confirmations`
  ADD CONSTRAINT `fk_order_confirmations_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_order_confirmations_cart` FOREIGN KEY (`cart_id`) REFERENCES `carts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_order_confirmations_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_order_confirmations_address` FOREIGN KEY (`delivery_address_id`) REFERENCES `addresses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `orders`
  ADD CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_orders_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_orders_address` FOREIGN KEY (`delivery_address_id`) REFERENCES `addresses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_orders_confirmation` FOREIGN KEY (`confirmation_id`) REFERENCES `order_confirmations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `order_items`
  ADD CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_order_items_dish` FOREIGN KEY (`dish_id`) REFERENCES `dishes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `order_status_history`
  ADD CONSTRAINT `fk_order_status_history_order` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `order_cancellations`
  ADD CONSTRAINT `fk_order_cancellations_order` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_order_cancellations_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
