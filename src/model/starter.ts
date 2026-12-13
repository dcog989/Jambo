import backup from "./starter.json";
import type { Backup } from "./types";
import { parseBackup } from "./validate";

/** The bundled page a fresh install starts from. */
export function starterBackup(): Backup {
  return parseBackup(backup);
}
