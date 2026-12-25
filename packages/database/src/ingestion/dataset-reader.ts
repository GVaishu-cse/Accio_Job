import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { DatasetFileChecksums } from "./types.js";

export interface RawDatasetFiles {
  originalDir: string;
  restaurantsJsonText: string;
  restaurantsCsvText: string;
  dishesJsonText: string;
  dishesCsvText: string;
  intentsJsonText: string;
  readmeMdText: string | null;
  checksums: DatasetFileChecksums;
}

export function sha256Hex(content: string | Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

function readRequiredUtf8(filePath: string): { text: string; raw: Buffer } {
  if (!existsSync(filePath)) {
    throw new Error(`Required dataset file not found: ${filePath}`);
  }
  const raw = readFileSync(filePath);
  return { text: raw.toString("utf8"), raw };
}

/**
 * Reads all original Twiggy Genie v1 dataset files without modifying them,
 * computing SHA-256 checksums for reproducibility and drift detection.
 */
export function readOriginalDataset(originalDir: string): RawDatasetFiles {
  const rJson = readRequiredUtf8(path.join(originalDir, "restaurants.json"));
  const rCsv = readRequiredUtf8(path.join(originalDir, "restaurants.csv"));
  const dJson = readRequiredUtf8(path.join(originalDir, "dishes.json"));
  const dCsv = readRequiredUtf8(path.join(originalDir, "dishes.csv"));
  const iJson = readRequiredUtf8(path.join(originalDir, "intents.json"));

  const readmePath = path.join(originalDir, "README.md");
  let readmeMdText: string | null = null;
  let readmeChecksum: string | null = null;
  if (existsSync(readmePath)) {
    const rawReadme = readFileSync(readmePath);
    readmeMdText = rawReadme.toString("utf8");
    readmeChecksum = sha256Hex(rawReadme);
  }

  return {
    originalDir,
    restaurantsJsonText: rJson.text,
    restaurantsCsvText: rCsv.text,
    dishesJsonText: dJson.text,
    dishesCsvText: dCsv.text,
    intentsJsonText: iJson.text,
    readmeMdText,
    checksums: {
      restaurantsJson: sha256Hex(rJson.raw),
      restaurantsCsv: sha256Hex(rCsv.raw),
      dishesJson: sha256Hex(dJson.raw),
      dishesCsv: sha256Hex(dCsv.raw),
      intentsJson: sha256Hex(iJson.raw),
      readmeMd: readmeChecksum,
    },
  };
}

/**
 * Parses an RFC-4180 compliant CSV string into an array of header-keyed objects.
 * Handles quoted fields, embedded commas, escaped double quotes (""), CRLF and LF.
 */
export function parseCsvRecords(csvText: string): Array<Record<string, string>> {
  const text = csvText.startsWith("\uFEFF") ? csvText.slice(1) : csvText;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        const next = text[i + 1];
        if (next === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\r") {
      if (text[i + 1] === "\n") {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    throw new Error("Malformed CSV: unterminated quoted field.");
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // Drop trailing blank lines.
  while (rows.length > 0) {
    const last = rows[rows.length - 1];
    if (last && last.length === 1 && last[0] === "") {
      rows.pop();
    } else {
      break;
    }
  }

  const headerRow = rows[0];
  if (!headerRow) return [];
  const headers = headerRow.map((h) => h.trim());

  const records: Array<Record<string, string>> = [];
  for (let r = 1; r < rows.length; r += 1) {
    const current = rows[r];
    if (!current) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (key !== undefined) {
        obj[key] = current[c] ?? "";
      }
    }
    records.push(obj);
  }
  return records;
}

export function parseJsonArray(jsonText: string, label: string): unknown[] {
  const parsed: unknown = JSON.parse(jsonText);
  if (!Array.isArray(parsed)) {
    throw new Error(`Expected ${label} to be a JSON array.`);
  }
  return parsed;
}
