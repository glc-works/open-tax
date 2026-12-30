import { cpSync, existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The published package carries its own copy of the schemas, the packs and the
// changelog. Git ignores the copies. Removing them first drops deleted files.
const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(packageRoot, "../..");

for (const name of ["schemas", "packs", "CHANGELOG.md"]) {
  rmSync(join(packageRoot, name), { recursive: true, force: true });
}

cpSync(join(repoRoot, "schemas"), join(packageRoot, "schemas"), { recursive: true });
cpSync(join(repoRoot, "CHANGELOG.md"), join(packageRoot, "CHANGELOG.md"));

const packs = join(repoRoot, "packs");
for (const id of readdirSync(packs)) {
  if (id.startsWith("_") || !existsSync(join(packs, id, "regime.json"))) continue;
  cpSync(join(packs, id), join(packageRoot, "packs", id), { recursive: true });
}
