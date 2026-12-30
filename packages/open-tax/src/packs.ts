// Copyright GLC Works and Open-Tax contributors.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { didYouMean } from "./suggest.js";
import type { Dictionary, PackSummary, PolicyDiff, Regime } from "./types.js";

/** The packs of this repository when run from src, otherwise the copy inside the package. */
export function resolvePacksRoot(moduleUrl: string = import.meta.url): string {
  const here = dirname(fileURLToPath(moduleUrl));
  const inPackage = join(here, "../packs");
  const checkout = join(here, "../../..");
  const inCheckout = existsSync(join(checkout, "schemas", "regime.schema.json"))
    ? join(checkout, "packs")
    : undefined;
  const order = here.endsWith(`${sep}src`) ? [inCheckout, inPackage] : [inPackage, inCheckout];
  const found = order.find((dir) => dir !== undefined && existsSync(dir));
  if (found === undefined) {
    throw new Error("Open-Tax packs were not found. Build the package or run from the repository.");
  }
  return found;
}

/** Parse a JSON file. Accepts a byte-order mark and names the file when it cannot be read. */
export function readJsonFile(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, "")) as unknown;
  } catch (error) {
    throw new Error(`${path}: ${error instanceof Error ? error.message : "could not be read."}`);
  }
}

function packIds(root: string): string[] {
  return readdirSync(root)
    .filter((name) => /^[a-z]{2}(-[a-z0-9]+)?$/.test(name) && existsSync(join(root, name, "regime.json")))
    .sort();
}

/** Folder of a bundled pack, or undefined when there is no pack with that id. */
export function findPackDir(id: string): string | undefined {
  const root = resolvePacksRoot();
  return packIds(root).includes(id) ? join(root, id) : undefined;
}

/** Country packs by name, regional packs as a count: there are too many to list in a message. */
function knownPacks(known: readonly string[]): string {
  const countries = known.filter((pack) => !pack.includes("-"));
  const regions = known.length - countries.length;
  const rest = regions > 0 ? `, and ${regions} regional packs such as ${known.find((pack) => pack.includes("-"))}` : "";
  return `Packs in this version: ${countries.join(", ")}${rest}.`;
}

/** " Did you mean ...? Packs in this version: ..." for messages. */
export function packHint(id: string): string {
  const known = packIds(resolvePacksRoot());
  return `${didYouMean(id, known)} ${knownPacks(known)}`;
}

function requirePackDir(id: string): string {
  if (typeof id !== "string") {
    throw new TypeError(`Expected a pack id, for example "id". ${knownPacks(packIds(resolvePacksRoot()))}`);
  }
  const dir = findPackDir(id);
  if (dir === undefined) throw new RangeError(`Unknown pack "${id}".${packHint(id)}`);
  return dir;
}

function readFolder<T>(dir: string): T[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => readJsonFile(join(dir, name)) as T);
}

/** The jurisdiction packs that ship with this version. */
export function listPacks(): PackSummary[] {
  const root = resolvePacksRoot();
  return packIds(root).map((id) => {
    const path = join(root, id);
    const regime = readJsonFile(join(path, "regime.json")) as Regime;
    return { id, name: regime.jurisdiction.name, currency: regime.currency, path };
  });
}

/** Read a bundled regime, for example `loadPack("id")`. Each call returns a fresh copy. */
export function loadPack(id: string): Regime {
  return readJsonFile(join(requirePackDir(id), "regime.json")) as Regime;
}

/** The change log of a bundled pack, oldest first, for `diffPolicyChanges`. */
export function loadPolicyDiffs(id: string): PolicyDiff[] {
  return readFolder<PolicyDiff>(join(requirePackDir(id), "diffs"));
}

/** The filing, commodity and sector dictionaries of a bundled pack. */
export function loadDictionaries(id: string): Dictionary[] {
  return readFolder<Dictionary>(join(requirePackDir(id), "dictionaries"));
}
