import { t } from "../i18n";
import type { Backup } from "../model/types";
import { parseBackup } from "../model/validate";

const MEBIBYTE = 1024 * 1024;

/**
 * Export and import share one cap, so a file this app writes is always one it reads.
 * 5,000 links with a full-size custom icon each (ICON_SVG_MAX_BYTES) is about 26 MiB.
 */
export const MAX_BACKUP_BYTES = 32 * MEBIBYTE;

export class BackupTooLargeError extends Error {
  constructor() {
    super(t("backupTooLarge", [String(MAX_BACKUP_BYTES / MEBIBYTE)]));
    this.name = "BackupTooLargeError";
  }
}

export function assertBackupSize(bytes: number): void {
  if (bytes > MAX_BACKUP_BYTES) throw new BackupTooLargeError();
}

export async function readJsonFile(file: File): Promise<unknown> {
  assertBackupSize(file.size);
  const text = await file.text();
  try {
    return JSON.parse(text);
  } catch {
    // The parser's own message is technical jargon; the file is not a backup either way.
    throw new Error(t("couldNotReadBackup"));
  }
}

export async function readBackupFile(file: File): Promise<Backup> {
  return parseBackup(await readJsonFile(file));
}
