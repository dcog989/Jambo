import { t } from "../i18n";
import type { Backup } from "../model/types";
import { parseBackup } from "../model/validate";

const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

export async function readJsonFile(file: File): Promise<unknown> {
  if (file.size > MAX_BACKUP_BYTES) throw new Error(t("backupTooLarge"));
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
