// Gives every workspace package the version and publishConfig of the root package.json.
//
// The CI release jobs (common-ci-configuration, templates/npm_projects.gitlab-ci.yml)
// write the release version to the root package.json only, then pack the packages one
// by one. pnpm resolves a "workspace:*" dependency to the version it finds in the
// sibling's package.json at that moment, so every sibling has to carry the release
// version before the first package is packed. Each package runs this as its `prepack`
// script: whichever package is packed first updates all of them.
import { readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const packagesDir = join(rootDir, "packages");
const readJson = file => JSON.parse(readFileSync(file, "utf8"));

const root = readJson(join(rootDir, "package.json"));
if (typeof root.version !== "string" || root.version === "") {
  console.error("sync-workspace-versions: the root package.json has no version");
  process.exit(1);
}

for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const manifestPath = join(packagesDir, entry.name, "package.json");
  const before = readFileSync(manifestPath, "utf8");
  const manifest = JSON.parse(before);
  manifest.version = root.version;
  manifest.publishConfig = {
    ...manifest.publishConfig,
    registry: root.publishConfig?.registry ?? null,
    tag: root.publishConfig?.tag ?? null,
  };
  const after = JSON.stringify(manifest, null, 2) + "\n";
  if (after === before) continue;
  // Written through a rename, so that a package packed at the same time never reads half a file.
  const temporaryPath = `${manifestPath}.${process.pid}.tmp`;
  writeFileSync(temporaryPath, after);
  renameSync(temporaryPath, manifestPath);
  console.log(`${manifest.name}: version ${manifest.version}`);
}
