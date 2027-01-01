import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createZip } from "./zip.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [browser] = process.argv.slice(2);
if (browser !== "firefox" && browser !== "chrome") {
  console.error("usage: zip-browser.mjs firefox|chrome");
  process.exit(1);
}

const archive = resolve(ROOT, "dist", `jambo-${browser}.zip`);
const { entries, bytes } = createZip(resolve(ROOT, "dist", browser), archive);
console.log(`Packaged ${entries} files -> ${archive} (${bytes} bytes)`);
