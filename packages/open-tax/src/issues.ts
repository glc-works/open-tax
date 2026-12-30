// Copyright GLC Works and Open-Tax contributors.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import type { IssueLevel, ValidationIssue } from "./types.js";

export function issue(level: IssueLevel, path: string, message: string): ValidationIssue {
  return { level, path, message };
}

const ID_KEYS = ["id", "code", "treatment_id", "instrument_id"];

function idOf(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  for (const key of ID_KEYS) {
    const id = (value as Record<string, unknown>)[key];
    if (typeof id === "string" && id !== "") return id;
  }
  return undefined;
}

/**
 * Replace array positions in a JSON Pointer by the id of the item there:
 * /taxes/0/treatments/3 becomes /taxes/ppn/treatments/ppn-standard. An id used
 * twice in the list keeps its position too, as ppn-standard[3].
 */
export function namePath(data: unknown, pointer: string): string {
  let current: unknown = data;
  const named: string[] = [];
  for (const segment of pointer.split("/").slice(1)) {
    if (Array.isArray(current) && /^\d+$/.test(segment)) {
      const list: unknown[] = current;
      current = list[Number(segment)];
      const id = idOf(current);
      if (id === undefined) named.push(segment);
      else named.push(list.filter((item) => idOf(item) === id).length > 1 ? `${id}[${segment}]` : id);
      continue;
    }
    named.push(segment);
    current =
      typeof current === "object" && current !== null
        ? (current as Record<string, unknown>)[segment.replace(/~1/g, "/").replace(/~0/g, "~")]
        : undefined;
  }
  return `/${named.join("/")}`;
}

/** Put ids in the paths and keep the JSON Pointer. Safe to run twice. */
export function nameIssues(data: unknown, issues: readonly ValidationIssue[]): ValidationIssue[] {
  return issues.map((item) => {
    if (item.pointer !== undefined) return item;
    const path = namePath(data, item.path);
    return path === item.path ? item : { ...item, path, pointer: item.path };
  });
}
