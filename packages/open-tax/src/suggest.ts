// Copyright GLC Works and Open-Tax contributors.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

function distance(left: string, right: string): number {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= right.length; column += 1) {
      const same = left[row - 1] === right[column - 1];
      current.push(
        Math.min(
          (previous[column] ?? 0) + 1,
          (current[column - 1] ?? 0) + 1,
          (previous[column - 1] ?? 0) + (same ? 0 : 1),
        ),
      );
    }
    previous = current;
  }
  return previous[right.length] ?? 0;
}

/** Known names close to a wrong one: small typing errors first, then names that contain it. */
export function closeMatches(wrong: string, known: Iterable<string>, limit = 3): string[] {
  const wanted = wrong.toLowerCase();
  const allowed = Math.max(2, Math.floor(wanted.length / 4));
  const scored: Array<{ name: string; score: number }> = [];
  for (const name of known) {
    const candidate = name.toLowerCase();
    const steps = distance(wanted, candidate);
    if (steps <= allowed && steps < wanted.length) {
      scored.push({ name, score: steps });
    } else if (wanted.length >= 3 && candidate.includes(wanted)) {
      scored.push({ name, score: allowed + candidate.length - wanted.length });
    }
  }
  scored.sort((left, right) => left.score - right.score || left.name.localeCompare(right.name));
  return scored.slice(0, limit).map((item) => item.name);
}

/** " Did you mean a, b?" or an empty string. */
export function didYouMean(wrong: string, known: Iterable<string>): string {
  const matches = closeMatches(wrong, known);
  return matches.length === 0 ? "" : ` Did you mean ${matches.join(", ")}?`;
}
