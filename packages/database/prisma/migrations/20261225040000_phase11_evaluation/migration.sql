-- Phase 11: Persistent evaluation runs, case results, MCP tool traces, and safety violations.

CREATE TABLE `evaluation_runs` (
  `id` CHAR(36) NOT NULL,
  `run_name` VARCHAR(180) NOT NULL,
  `environment` VARCHAR(50) NOT NULL,
  `model` VARCHAR(120) NOT NULL,
  `dataset_version` VARCHAR(50) NOT NULL,
  `status` VARCHAR(30) NOT NULL,
  `total_intents` INT NOT NULL,
  `passed` INT NOT NULL DEFAULT 0,
  `failed` INT NOT NULL DEFAULT 0,
  `errored` INT NOT NULL DEFAULT 0,
  `skipped` INT NOT NULL DEFAULT 0,
  `started_at` DATETIME(0) NOT NULL,
  `completed_at` DATETIME(0) NULL,
  `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
  INDEX `idx_eval_runs_status_started`(`status`, `started_at`),
  INDEX `idx_eval_runs_dataset_version`(`dataset_version`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `evaluation_case_results` (
  `id` CHAR(36) NOT NULL,
  `evaluation_run_id` CHAR(36) NOT NULL,
  `intent_id` INT NOT NULL,
  `category` VARCHAR(60) NOT NULL,
  `status` VARCHAR(20) NOT NULL,
  `expected_outcome` JSON NOT NULL,
  `actual_outcome` JSON NOT NULL,
  `success` BOOLEAN NOT NULL,
  `latency_ms` INT NOT NULL,
  `mcp_call_count` INT NOT NULL,
  `input_tokens` INT NULL,
  `output_tokens` INT NULL,
  `estimated_cost` DECIMAL(12, 6) NULL,
  `failure_reason` TEXT NULL,
  `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
  INDEX `idx_eval_cases_run_intent`(`evaluation_run_id`, `intent_id`),
  INDEX `idx_eval_cases_status`(`status`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_eval_cases_run` FOREIGN KEY (`evaluation_run_id`) REFERENCES `evaluation_runs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `evaluation_tool_traces` (
  `id` CHAR(36) NOT NULL,
  `evaluation_case_result_id` CHAR(36) NOT NULL,
  `tool_name` VARCHAR(80) NOT NULL,
  `sanitized_arguments` JSON NULL,
  `sanitized_result` JSON NULL,
  `execution_time_ms` INT NOT NULL,
  `success` BOOLEAN NOT NULL,
  `error_category` VARCHAR(80) NULL,
  `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
  INDEX `idx_eval_traces_case_id`(`evaluation_case_result_id`),
  INDEX `idx_eval_traces_tool_name`(`tool_name`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_eval_traces_case` FOREIGN KEY (`evaluation_case_result_id`) REFERENCES `evaluation_case_results`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `evaluation_violations` (
  `id` CHAR(36) NOT NULL,
  `evaluation_case_result_id` CHAR(36) NOT NULL,
  `violation_type` VARCHAR(60) NOT NULL,
  `severity` VARCHAR(20) NOT NULL,
  `description` VARCHAR(500) NOT NULL,
  `evidence` JSON NULL,
  `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
  INDEX `idx_eval_violations_case_id`(`evaluation_case_result_id`),
  INDEX `idx_eval_violations_type_severity`(`violation_type`, `severity`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_eval_violations_case` FOREIGN KEY (`evaluation_case_result_id`) REFERENCES `evaluation_case_results`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
