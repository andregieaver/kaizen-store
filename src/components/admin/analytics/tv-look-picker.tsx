import { TV_SWATCH, TV_THEMES, type TvTheme } from "@/lib/tv-board";

/**
 * The TV board's five looks as cards to pick from (D1014): each a small picture of the board in its own colours, its name and what it is
 * for. A plain radio group, so it works before the page's scripts and needs no state of its own.
 */
export function TvLookPicker({
  name,
  legend,
  chosen,
  looks,
  idPrefix,
}: {
  name: string;
  legend: string;
  chosen: TvTheme;
  looks: Record<TvTheme, { name: string; what: string }>;
  idPrefix: string;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {TV_THEMES.map((theme) => {
          const id = `${idPrefix}-${theme}`;
          const swatch = TV_SWATCH[theme];
          return (
            <li key={theme} className="overflow-hidden rounded-panel border border-line bg-card has-[:checked]:border-brand has-[:checked]:ring-1 has-[:checked]:ring-ink">
              <label htmlFor={id} className="flex h-full cursor-pointer flex-col gap-2 p-2 text-sm">
                <span aria-hidden className="relative block aspect-video overflow-hidden rounded-md" style={{ background: swatch.bg }}>
                  <span className="absolute top-[14%] left-[8%] h-[9%] w-[34%] rounded-sm" style={{ background: swatch.text, opacity: 0.85 }} />
                  <span className="absolute top-[30%] left-[8%] h-[22%] w-[46%] rounded-sm" style={{ background: swatch.one }} />
                  <span className="absolute right-[8%] bottom-[14%] flex h-[46%] w-[34%] items-end gap-[6%]">
                    {[0.45, 0.7, 0.55, 1].map((h, i) => (
                      <span key={i} className="flex-1 rounded-t-sm" style={{ height: `${h * 100}%`, background: i === 3 ? swatch.two : swatch.one, opacity: i === 3 ? 1 : 0.55 }} />
                    ))}
                  </span>
                  <span className="absolute bottom-[14%] left-[8%] h-[6%] w-[40%] rounded-sm" style={{ background: swatch.text, opacity: 0.35 }} />
                </span>
                <span className="flex items-start gap-2 px-1 pb-1">
                  <input id={id} type="radio" name={name} value={theme} defaultChecked={theme === chosen} className="mt-1" />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{looks[theme].name}</span>
                    <span className="text-xs text-muted">{looks[theme].what}</span>
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
