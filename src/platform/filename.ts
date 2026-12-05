/** Date-stamped JSON filename from the local date, for exported files. */
export function datedFilename(prefix: string, date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${prefix}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}
