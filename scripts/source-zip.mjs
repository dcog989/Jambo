import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { writeZip } from "./zip.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_FILE = resolve(ROOT, "dist", "jambo-source.zip");

// AMO reviews the source that produced the uploaded build, so the working tree
// wins over HEAD; ignored files (dist, node_modules) stay out.
function workingTreeFiles(root) {
  const output = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
  });
  return [...new Set(output.split("\0").filter(Boolean))].map((name) => ({
    path: resolve(root, name),
    name,
  }));
}

/**
 * @param {string} [outFile]
 * @returns {{ entries: number, bytes: number }}
 */
export function createSourceZip(outFile = OUT_FILE) {
  mkdirSync(dirname(outFile), { recursive: true });
  return writeZip(workingTreeFiles(ROOT), outFile);
}

if (!existsSync(resolve(ROOT, ".git"))) {
  console.log("Skipping source archive: no .git directory (building from a source archive).");
} else {
  const { entries, bytes } = createSourceZip();
  console.log(`Packaged ${entries} source files -> ${OUT_FILE} (${bytes} bytes)`);
}
