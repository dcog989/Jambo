export interface FocusOptions {
  /** Selects the field's text, so typing replaces it. */
  select?: boolean;
  /** Leaves focus in an open dialog instead of pulling it out. */
  skipInDialog?: boolean;
  /** Leaves a deliberately dimmed control unfocused until the user reaches it. */
  skip?: boolean;
}

/** Focuses an input when it mounts. */
export function focusOnMount(node: HTMLInputElement, options: FocusOptions = {}): void {
  if (options.skip || (options.skipInDialog && document.querySelector("dialog[open]"))) return;
  node.focus();
  if (options.select) node.select();
}
