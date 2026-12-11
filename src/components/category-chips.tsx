import Link from "next/link";

/** A row of a store's categories as chips, each to its page: search with nothing found and the store's 404 offer them (code review FF7). */
export function CategoryChips({ base, categories }: { base: string; categories: readonly { id: string; slug: string; name: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {categories.map((category) => (
        <li key={category.id}>
          <Link
            href={`${base}/category/${category.slug}`}
            className="inline-flex min-h-10 items-center rounded-button border border-border px-4 text-sm hover:bg-surface"
          >
            {category.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
