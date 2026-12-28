import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const kind = process.argv[2];
const extension = kind === "windows" ? ".exe" : kind === "macos" ? ".dmg" : null;
if (!extension) throw new Error("Usage: node checksums.mjs <windows|macos>");

const release = path.resolve("release");
const files = fs
  .readdirSync(release)
  .filter((name) => name.toLowerCase().endsWith(extension))
  .sort();
if (files.length !== 1) {
  throw new Error(`Expected exactly one ${extension} installer, found ${files.length}`);
}

const file = files[0];
const digest = crypto
  .createHash("sha256")
  .update(fs.readFileSync(path.join(release, file)))
  .digest("hex");
fs.writeFileSync(path.join(release, "SHA256SUMS.txt"), `${digest}  ${file}\n`);
console.log(`${digest}  ${file}`);
