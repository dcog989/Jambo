import { t } from "../i18n";
import type { Backup } from "../model/types";
import { parseBackup } from "../model/validate";

const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

export async function readJsonFile(file: File): Promise<unknown> {
  if (file.size > MAX_BACKUP_BYTES) throw new Error(t("backupTooLarge"));
  return JSON.parse(await file.text());
}

export async function readBackupFile(file: File): Promise<Backup> {
  return parseBackup(await readJsonFile(file));
}
