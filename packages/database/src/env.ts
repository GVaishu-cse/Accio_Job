import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Resolves the monorepo root by walking upward until pnpm-workspace.yaml is found.
 */
export function getWorkspaceRoot(): string {
  let current = __dirname;
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(path.join(current, "pnpm-workspace.yaml"))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(__dirname, "../../..");
}

let envLoaded = false;

/**
 * Loads .env from the workspace root (and package root if present) without
 * overriding variables already set in the process environment.
 */
export function loadEnv(): void {
  if (envLoaded) return;
  envLoaded = true;

  const root = getWorkspaceRoot();
  const candidates = [
    path.join(root, ".env"),
    path.join(root, "packages", "database", ".env"),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      dotenv.config({ path: candidate, override: false });
    }
  }
}

export interface DatasetPaths {
  originalDir: string;
  processedDir: string;
  evaluationDir: string;
}

export function getDatasetPaths(): DatasetPaths {
  loadEnv();
  const root = getWorkspaceRoot();
  return {
    originalDir: process.env.DATASET_ORIGINAL_DIR
      ? path.resolve(root, process.env.DATASET_ORIGINAL_DIR)
      : path.join(root, "datasets", "original"),
    processedDir: process.env.DATASET_PROCESSED_DIR
      ? path.resolve(root, process.env.DATASET_PROCESSED_DIR)
      : path.join(root, "datasets", "processed"),
    evaluationDir: process.env.DATASET_EVALUATION_DIR
      ? path.resolve(root, process.env.DATASET_EVALUATION_DIR)
      : path.join(root, "datasets", "evaluation"),
  };
}

export function getDatasetVersion(): string {
  loadEnv();
  return process.env.DATASET_VERSION?.trim() || "v1.0.0";
}

export function redactDatabaseUrl(url: string | undefined): string {
  if (!url) return "<not set>";
  try {
    const parsed = new URL(url);
    if (parsed.password) {
      parsed.password = "***";
    }
    return parsed.toString();
  } catch {
    return "<invalid url>";
  }
}
