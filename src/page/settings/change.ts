import type { Settings } from "../../model/types";

export type SettingsChange = (next: Settings, persist?: boolean) => void;

/** Persists the settings a slider released on; dragging the slider only previews. */
export function commitChange(settings: Settings, onchange: SettingsChange): void {
  onchange({ ...settings });
}
