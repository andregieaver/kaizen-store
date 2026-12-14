"use client";

import type { BuilderMessages } from "@/lib/admin-messages/builder.en";
import { differenceLine } from "@/lib/version-difference-words";
import type { PageDifference } from "@/lib/version-compare";

import { useAdminText } from "./admin-text";

type DifferenceWords = Pick<BuilderMessages, "differences" | "blockNames">;

/** The differences between two versions of a page in words (D358), one line each, from `compareVersions()`: the `builderVersions` cut's words. */
export function VersionDifferences({ differences }: { differences: PageDifference[] }) {
  return <DifferenceList differences={differences} all={useAdminText("builderVersions")} />;
}

/**
 * The same list in the page editor, with the words of `builder` it is handed already: the cut is not handed there as well, so the editor's
 * words carry its two groups once (D974's fix of the builder's words budget).
 */
export function DifferenceList({ differences, all }: { differences: PageDifference[]; all: DifferenceWords }) {
  if (differences.length === 0) return <p className="text-sm text-muted">{all.differences.none}</p>;
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5 text-sm" data-version-differences>
      {differences.map((d, i) => (
        <li key={i} className="break-words">
          {differenceLine(d, all)}
        </li>
      ))}
    </ul>
  );
}
