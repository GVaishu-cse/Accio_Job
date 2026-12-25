-- Phase 10: Persistent in-app order lifecycle notifications with unique event_key idempotency.

CREATE TABLE `notifications` (
  `id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `order_id` CHAR(36) NOT NULL,
  `type` ENUM(
    'ORDER_PLACED',
    'ORDER_ACCEPTED',
    'ORDER_PREPARING',
    'ORDER_OUT_FOR_DELIVERY',
    'ORDER_DELIVERED',
    'ORDER_CANCELLED'
  ) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `message` VARCHAR(500) NOT NULL,
  `is_read` BOOLEAN NOT NULL DEFAULT false,
  `event_key` VARCHAR(128) NOT NULL,
  `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
  `read_at` DATETIME(0) NULL,
  UNIQUE INDEX `uq_notifications_event_key`(`event_key`),
  INDEX `idx_notifications_user_read_created`(`user_id`, `is_read`, `created_at`),
  INDEX `idx_notifications_order_id`(`order_id`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_notifications_order` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
