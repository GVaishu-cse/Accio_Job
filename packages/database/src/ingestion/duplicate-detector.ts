import type { DuplicateRecord } from "./types.js";

export interface DuplicateDetectionResult<T> {
  uniqueRecords: T[];
  duplicates: DuplicateRecord[];
  hasDuplicates: boolean;
}

/**
 * Detects duplicate IDs within a parsed record list without silently dropping
 * information about conflicting indices.
 */
export function detectDuplicateIds<T extends { id: string | number }>(
  records: readonly T[],
  recordType: "restaurant" | "dish" | "intent",
): DuplicateDetectionResult<T> {
  const indicesById = new Map<string, number[]>();
  const uniqueRecords: T[] = [];

  for (let i = 0; i < records.length; i += 1) {
    const record = records[i];
    if (!record) continue;
    const key = String(record.id);
    const existing = indicesById.get(key);
    if (existing) {
      existing.push(i);
    } else {
      indicesById.set(key, [i]);
      uniqueRecords.push(record);
    }
  }

  const duplicates: DuplicateRecord[] = [];
  for (const [id, indices] of indicesById.entries()) {
    if (indices.length > 1) {
      duplicates.push({ recordType, id, indices });
    }
  }

  return {
    uniqueRecords,
    duplicates,
    hasDuplicates: duplicates.length > 0,
  };
}
