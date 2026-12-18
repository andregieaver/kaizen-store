import {
  cleanRichText,
  richTextIsEmpty,
  type PageBlock,
  type PageColumn,
  type PageContent,
  type PageText,
  type PageTranslation,
  type PanelItem,
} from "./page-content";
import { UNLOCK_BUTTON_MAX, UNLOCK_NEWS_TEXT_MAX, UNLOCK_NOTE_MAX } from "./content-lock";
import { SHOWROOM_STICKER_MAX } from "./showroom-choices";

/**
 * A page's texts in other languages (D55). A page is built once, in its
 * owner's main language; each other language keeps only the texts that
 * differ, by where they are on the page (`title`, `block.{id}.text`, …), so
 * rows, columns, pictures and settings stay one. A text not translated
 * shows in the main language.
 */

/**
 * A text's place on the page, its longest length (a rich text's is checked
 * on its own) and, for the translator, what it is ("Tab title 2").
 */
type Visit = (key: string, value: PageText, max: number, label?: string) => PageText;

/**
 * The block with each of its texts replaced by what `visit` returns for it
 * (D55): every text a block shows, by its place (`block.{id}.{field}`, and
 * `block.{id}.{item}.{field}` for a text in one of its items). A new kind
 * of block lists its texts here, with labels, and translates with no more.
 */
export function mapBlockTexts(b: PageBlock, visit: Visit): PageBlock {
  const key = (field: string) => `block.${b.id}.${field}`;
  const str = (field: string, value: string, max: number, label?: string) => {
    const next = visit(key(field), value, max, label);
    return typeof next === "string" ? next : value;
  };
  switch (b.type) {
    case "richText": {
      const doc = visit(key("doc"), b.doc, 0, "Text");
      return typeof doc === "string" ? b : { ...b, doc };
    }
    case "heading":
      // A dual heading's second part (D425) is translated as its first is.
      return {
        ...b,
        text: str("text", b.text, 300, "Heading"),
        ...(b.second ? { second: str("second", b.second, 300, "Heading's second part") } : {}),
        // The words that take turns with it (D963), each as the second part is.
        ...(b.turns ? { turns: b.turns.map((word, n) => str(`turns.${n}`, word, 60, `Heading's word ${n + 2} taking turns`)) } : {}),
      };
    case "button":
      return { ...b, label: str("label", b.label, 100, "Button text") };
    case "image":
      return {
        ...b,
        caption: str("caption", b.caption, 300, "Caption"),
        image: b.image && { ...b.image, alt: str("alt", b.image.alt, 300, "Description of the picture") },
      };
    case "animation":
      return { ...b, alt: str("alt", b.alt, 300, "Description of the animation") };
    case "beforeAfter":
      // Each picture's description, and the words on it where the owner wrote their own (unset, the visitor's language says them).
      return {
        ...b,
        before: b.before && { ...b.before, alt: str("beforeAlt", b.before.alt, 300, "Description of the before picture") },
        after: b.after && { ...b.after, alt: str("afterAlt", b.after.alt, 300, "Description of the after picture") },
        ...(b.beforeLabel ? { beforeLabel: str("beforeLabel", b.beforeLabel, 40, "Words on the before picture") } : {}),
        ...(b.afterLabel ? { afterLabel: str("afterLabel", b.afterLabel, 40, "Words on the after picture") } : {}),
      };
    case "contentGrid":
      return {
        ...b,
        buttonLabel: str("buttonLabel", b.buttonLabel, 100, "Button text"),
        emptyText: str("emptyText", b.emptyText, 300, "Text when nothing matches"),
        // The items a grid of custom items holds (D155), each text by the item's id; links and numbers are the same in every language.
        // (Items left over from before another source was chosen are not shown and not translated.)
        ...(b.items && b.source.type === "custom" && {
          items: b.items.map((item, index) => {
            const at = `Item ${index + 1}`;
            const slot = (field: string) => `${item.id}.${field}`;
            return {
              ...item,
              title: str(slot("title"), item.title, 200, `${at}: title`),
              text: str(slot("text"), item.text, 600, `${at}: text`),
              badge: str(slot("badge"), item.badge, 40, `${at}: badge`),
              priceText: str(slot("priceText"), item.priceText, 60, `${at}: price text`),
              buttonLabel: str(slot("buttonLabel"), item.buttonLabel, 60, `${at}: button text`),
              picture: item.picture && { ...item.picture, alt: str(slot("alt"), item.picture.alt, 200, `${at}: description of the picture`) },
              // By the line's own id, never its place: taking a line out or moving one must not put its translation on another.
              details: item.details.map((line, n) => ({
                ...line,
                label: str(slot(`detail-${line.id}.label`), line.label, 60, `${at}: detail ${n + 1} label`),
                text: str(slot(`detail-${line.id}.text`), line.text, 120, `${at}: detail ${n + 1}`),
              })),
            };
          }),
        }),
      };
    case "product":
    case "customField":
    case "fieldLoop":
      // Only a heading of the store's own is text to translate; the product's own texts have their languages already,
      // and so have custom fields' (D118).
      return b.heading ? { ...b, heading: str("heading", b.heading, 300, "Heading") } : b;
    case "domainSearch":
      // The names and prices are the registrars' and Kaizena Flow's (D315); the line and the buttons' words are the page's.
      return {
        ...b,
        ...(b.heading !== undefined && { heading: str("heading", b.heading, 160, "Heading") }),
        ...(b.placeholder !== undefined && { placeholder: str("placeholder", b.placeholder, 80, "Placeholder") }),
        buttonLabel: str("buttonLabel", b.buttonLabel, 100, "Button text"),
        ctaLabel: str("ctaLabel", b.ctaLabel, 100, "Free name's button"),
      };
    case "unlock":
      // A lock's email box (D974): only the words the owner wrote; unwritten ones are the visitor's language's already (`t(lang).lock`).
      return {
        ...b,
        ...(b.button !== undefined && { button: str("button", b.button, UNLOCK_BUTTON_MAX, "Button text") }),
        ...(b.note !== undefined && { note: str("note", b.note, UNLOCK_NOTE_MAX, "Line under the box") }),
        ...(b.newsText !== undefined && { newsText: str("newsText", b.newsText, UNLOCK_NEWS_TEXT_MAX, "Newsletter sentence") }),
      };
    case "plans":
    case "extensions":
      // Plans' and extensions' names, lines and prices are the platform's own (`plansIn()`, `extensionsIn()`); only the button's words are the page's.
      return { ...b, buttonLabel: str("buttonLabel", b.buttonLabel, 100, "Button text") };
    case "themeStore":
      // The themes' names and words are the platform's own (D285); only the part's heading and line are the page's.
      return {
        ...b,
        ...(b.heading !== undefined && { heading: str("heading", b.heading, 200, "Heading") }),
        ...(b.text !== undefined && { text: str("text", b.text, 500, "Line under the heading") }),
      };
    case "site":
    case "menu":
    case "search":
    case "storePart":
      // The site's logo, menus and details have their own texts in each language already (D80, D85).
      return b;
    case "separator":
    // Networks' names are theirs in every language.
    case "socialLinks":
      return b;
    case "accordion":
      return { ...b, items: withPanelParts(b.items, mapPanelItems(b.items, visit, key, "Section"), visit, "Section") };
    case "tabs":
      return { ...b, items: withPanelParts(b.items, mapPanelItems(b.items, visit, key, "Tab"), visit, "Tab") };
    case "video":
      return { ...b, title: str("title", b.title, 200, "Video title") };
    case "testimonials":
      // A person's name is theirs in every language; what they said and who they are is translated.
      return {
        ...b,
        items: b.items.map((item, index) => ({
          ...item,
          quote: str(`${item.id}.quote`, item.quote, 1000, `Testimonial ${index + 1}`),
          role: str(`${item.id}.role`, item.role, 100, `Testimonial ${index + 1}: title or place`),
        })),
      };
    case "table":
      return {
        ...b,
        ...(b.caption !== undefined && { caption: str("caption", b.caption, 200, "Table title") }),
        ...(b.sections && { sections: b.sections.map((title, r) => (title ? str(`s${r}`, title, 200, `Section title above row ${r + 1}`) : title)) }),
        rows: b.rows.map((row, r) => row.map((cell, c) => str(`r${r}c${c}`, cell, 500, r === 0 && b.header ? `Column ${c + 1} heading` : `Row ${r + 1}, column ${c + 1}`))),
      };
    case "gallery":
      // Each piece's description (a picture's alt text, a video's title) and caption, by the piece's own id.
      return {
        ...b,
        items: b.items.map((item, index) => ({
          ...item,
          alt: str(`${item.id}.alt`, item.alt, 300, `${item.kind === "image" ? "Picture" : "Video"} ${index + 1}: ${item.kind === "image" ? "description" : "title"}`),
          caption: str(`${item.id}.caption`, item.caption, 300, `${item.kind === "image" ? "Picture" : "Video"} ${index + 1}: caption`),
        })),
      };
    case "brands":
      // A brand's name is its own in every language; only the logos' alternative texts could differ, and they are the names.
      return b;
    case "appPreview": {
      // An app preview's words (D916): its bar, menu and description, and each part's words by the part's id and a line's own.
      const lines = <T extends { id: string; text: string }>(part: string, list: T[], what: string) =>
        list.map((line, at) => ({ ...line, text: str(`${part}.${line.id}`, line.text, 200, `${what} ${at + 1}`) }));
      const parts = b.parts.map((part, index) => {
        const name = `Picture part ${index + 1}`;
        const text = (field: string, value: string, max: number, what: string) => str(`${part.id}.${field}`, value, max, `${name}: ${what}`);
        switch (part.kind) {
          case "title":
            return { ...part, title: text("title", part.title, 200, "title"), aside: text("aside", part.aside, 60, "note") };
          case "briefing":
            return { ...part, title: text("title", part.title, 200, "title") };
          case "checklist":
            return { ...part, title: text("title", part.title, 60, "title"), items: lines(part.id, part.items, `${name}: line`) };
          case "bars":
            return {
              ...part,
              title: text("title", part.title, 60, "title"),
              aside: text("aside", part.aside, 60, "note"),
              captionStart: text("captionStart", part.captionStart, 60, "caption on the left"),
              captionEnd: text("captionEnd", part.captionEnd, 60, "caption on the right"),
            };
          case "pairs":
            return {
              ...part,
              title: text("title", part.title, 60, "title"),
              legendFirst: text("legendFirst", part.legendFirst, 60, "first bar's name"),
              legendSecond: text("legendSecond", part.legendSecond, 60, "second bar's name"),
              caption: text("caption", part.caption, 200, "caption"),
            };
          case "chat":
            return { ...part, title: text("title", part.title, 60, "title"), messages: lines(part.id, part.messages, `${name}: message`) };
          case "rings":
            return { ...part, items: lines(part.id, part.items, `${name}: ring`) };
          case "kanban":
            return { ...part, columns: part.columns.map((column, c) => ({ ...column, cards: lines(`${part.id}.${column.id}`, column.cards, `${name}: column ${c + 1}, card`) })) };
          case "rows":
            return { ...part, title: text("title", part.title, 60, "title"), items: lines(part.id, part.items, `${name}: row`) };
          default:
            return part;
        }
      });
      return {
        ...b,
        bar: str("bar", b.bar, 60, "Picture: the window's bar"),
        sideTitle: str("sideTitle", b.sideTitle, 60, "Picture: the app's name"),
        side: b.side.map((item, at) => ({ ...item, text: str(`side.${item.id}`, item.text, 60, `Picture: menu item ${at + 1}`) })),
        alt: str("alt", b.alt, 300, "Picture: description for screen readers"),
        parts,
      };
    }
    case "cards":
      return {
        ...b,
        allLabel: b.allLabel === undefined ? undefined : str("allLabel", b.allLabel, 40, "Filter: the chip showing all"),
        items: b.items.map((item, index) => ({
          ...item,
          eyebrow: str(`${item.id}.eyebrow`, item.eyebrow, 60, `Card ${index + 1}: small line`),
          title: str(`${item.id}.title`, item.title, 200, `Card ${index + 1}: title`),
          text: str(`${item.id}.text`, item.text, 1000, `Card ${index + 1}: words`),
          points: item.points.map((point, at) => ({ ...point, text: str(`${item.id}.${point.id}`, point.text, 200, `Card ${index + 1}: point ${at + 1}`) })),
          badge: str(`${item.id}.badge`, item.badge, 40, `Card ${index + 1}: badge`),
          group: str(`${item.id}.group`, item.group, 40, `Card ${index + 1}: group`),
          linkLabel: str(`${item.id}.linkLabel`, item.linkLabel, 40, `Card ${index + 1}: link words`),
          picture: item.picture ? { ...item.picture, alt: str(`${item.id}.alt`, item.picture.alt, 300, `Card ${index + 1}: picture description`) } : item.picture,
        })),
      };
    case "timeline":
      return {
        ...b,
        items: b.items.map((item, index) => ({
          ...item,
          date: str(`${item.id}.date`, item.date, 60, `Event ${index + 1}: date`),
          title: str(`${item.id}.title`, item.title, 200, `Event ${index + 1}: title`),
          text: str(`${item.id}.text`, item.text, 1000, `Event ${index + 1}: text`),
        })),
      };
    case "iconList":
      // A line's description is translated only where it is written (D414).
      return {
        ...b,
        items: b.items.map((item, index) => ({
          ...item,
          text: str(`${item.id}.text`, item.text, 300, `Line ${index + 1}`),
          ...(item.description ? { description: str(`${item.id}.description`, item.description, 500, `Line ${index + 1}: description`) } : {}),
        })),
      };
    case "html":
      // The HTML itself is code, the same in every language; its title names the frame.
      return { ...b, title: str("title", b.title, 200, "HTML title") };
    case "emailForm":
      // Where it sends is the same in every language; what it asks and says is translated.
      return {
        ...b,
        subject: str("subject", b.subject, 200, "Email subject"),
        fields: b.fields.map((field, index) => ({
          ...field,
          label: str(`${field.id}.label`, field.label, 200, `Question ${index + 1}`),
          ...(field.placeholder !== undefined && {
            placeholder: str(`${field.id}.placeholder`, field.placeholder, 200, `Question ${index + 1}: hint`),
          }),
          ...(field.options && {
            options: field.options.map((option, n) => str(`${field.id}.option${n}`, option, 200, `Question ${index + 1}: choice ${n + 1}`)),
          }),
        })),
        submitLabel: str("submitLabel", b.submitLabel, 100, "Button text"),
        successMessage: str("successMessage", b.successMessage, 500, "Thank-you message"),
        ...(b.consent !== undefined && { consent: str("consent", b.consent, 500, "Tick box") }),
      };
    case "countdown":
      return { ...b, title: str("title", b.title, 200, "Countdown's words") };
    case "advent":
      // A Christmas calendar's own heading and words (D928); its products' titles are the catalogue's, translated there.
      return { ...b, title: str("title", b.title, 300, "Calendar's heading"), text: str("text", b.text, 300, "Calendar's words") };
    case "stats":
      return {
        ...b,
        items: b.items.map((item, n) => ({
          ...item,
          prefix: str(`${item.id}.prefix`, item.prefix, 10, `Figure ${n + 1}: before it`),
          suffix: str(`${item.id}.suffix`, item.suffix, 20, `Figure ${n + 1}: after it`),
          label: str(`${item.id}.label`, item.label, 120, `Figure ${n + 1}: label`),
        })),
      };
    case "story":
      return {
        ...b,
        steps: b.steps.map((step, n) => ({
          ...step,
          title: str(`${step.id}.title`, step.title, 120, `Story step ${n + 1}: title`),
          text: str(`${step.id}.text`, step.text, 600, `Story step ${n + 1}: words`),
          picture: step.picture ? { ...step.picture, alt: str(`${step.id}.alt`, step.picture.alt, 300, `Story step ${n + 1}: picture description`) } : step.picture,
        })),
      };
    case "ticker":
      return { ...b, items: b.items.map((item, n) => ({ ...item, text: str(`${item.id}.text`, item.text, 120, `Ticker line ${n + 1}`) })) };
    case "spin":
      return { ...b, alt: str("alt", b.alt, 300, "Spin's description") };
    case "spots":
      return {
        ...b,
        image: b.image ? { ...b.image, alt: str("alt", b.image.alt, 300, "Shoppable picture's description") } : b.image,
        spots: b.spots.map((spot, n) => ({
          ...spot,
          title: str(`${spot.id}.title`, spot.title, 80, `Spot ${n + 1}: title`),
          text: str(`${spot.id}.text`, spot.text, 300, `Spot ${n + 1}: words`),
        })),
      };
    // A showroom's own heading and words (D1047); its works' titles are the catalogue's, translated there.
    case "showroom":
      return {
        ...b,
        title: str("title", b.title, 300, "Showroom's heading"),
        text: str("text", b.text, 300, "Showroom's words"),
        ...(b.stickerText ? { stickerText: str("stickerText", b.stickerText, SHOWROOM_STICKER_MAX, "Showroom: the sticker on a sold work") } : {}),
      };
    // Hashtags are the owner's keys to their posts, never translated (D560).
    case "instagram":
      return b;
    // A form's words are the form's own, written per language in the form (D705).
    case "form":
      return b;
    case "newsletter":
      return {
        ...b,
        placeholder: str("placeholder", b.placeholder, 200, "Email field's hint"),
        submitLabel: str("submitLabel", b.submitLabel, 100, "Button text"),
        successMessage: str("successMessage", b.successMessage, 500, "Thank-you message"),
        consent: str("consent", b.consent, 500, "Consent"),
      };
    case "faq":
      return { ...b, items: withPanelParts(b.items, mapPanelItems(b.items, visit, key, "Question", { title: "Question", body: "Answer" }), visit, "Answer") };
    case "dualButton":
      return {
        ...b,
        first: { ...b.first, label: str("first.label", b.first.label, 100, "First button's text") },
        second: { ...b.second, label: str("second.label", b.second.label, 100, "Second button's text") },
      };
    case "columns":
      // A Columns component's columns (D294) keep their places as a row's do (`column.{id}.label`, `block.{id}.…`); their labels say which column.
      return {
        ...b,
        columns: b.columns.map((c, index) => {
          const inColumn: Visit = (k, value, max, label) => visit(k, value, max, `Column ${index + 1}: ${label ?? "text"}`);
          const label = c.link && inColumn(`column.${c.id}.label`, c.link.label, 200, "link's description");
          return {
            ...c,
            ...(c.link && { link: { ...c.link, label: typeof label === "string" ? label : c.link.label } }),
            blocks: c.blocks.map((child) => mapBlockTexts(child, inColumn)),
          };
        }),
      };
  }
}

/**
 * Titled items' texts (D91): each title and its rich text, by the item's
 * id, labelled "Tab 2: title" or, with `names`, as they are called there
 * ("Question 2", "Answer 2").
 */
function mapPanelItems(
  items: PanelItem[],
  visit: Visit,
  key: (field: string) => string,
  noun: string,
  names?: { title: string; body: string },
): PanelItem[] {
  return items.map((item, index) => {
    const n = index + 1;
    const title = visit(key(`${item.id}.title`), item.title, 200, names ? `${names.title} ${n}` : `${noun} ${n}: title`);
    const body = visit(key(`${item.id}.body`), item.body, 0, names ? `${names.body} ${n}` : `${noun} ${n}: text`);
    return { ...item, title: typeof title === "string" ? title : item.title, body: typeof body === "string" ? item.body : body };
  });
}

/**
 * A panel's components (D208) after its texts: they keep their own places (`block.{id}.…`), and their labels say which panel
 * they are in ("Answer 2: …", "Tab 2: …").
 */
function withPanelParts(source: PanelItem[], mapped: PanelItem[], visit: Visit, noun: string): PanelItem[] {
  return source.map((item, index) =>
    item.blocks?.length
      ? { ...mapped[index], blocks: item.blocks.map((child) => mapBlockTexts(child, (k, value, max, label) => visit(k, value, max, label && `${noun} ${index + 1}: ${label}`))) }
      : mapped[index],
  );
}

/**
 * The page with each text replaced by what `visit` returns for it. Every
 * text is visited, even an empty one, so a language can have words where
 * the main one has none (a search title, say).
 */
export function mapTexts(content: PageContent, visit: Visit): PageContent {
  const str = (key: string, value: string, max: number) => {
    const next = visit(key, value, max);
    return typeof next === "string" ? next : value;
  };
  const column = (c: PageColumn): PageColumn => ({
    ...c,
    ...(c.link && { link: { ...c.link, label: str(`column.${c.id}.label`, c.link.label, 200) } }),
    blocks: c.blocks.map((b) => mapBlockTexts(b, visit)),
  });
  return {
    ...content,
    title: str("title", content.title, 200),
    // Visited even when empty, so another language can have one; never stored as an empty text.
    excerpt: str("excerpt", content.excerpt ?? "", 300) || undefined,
    seo: { title: str("seo.title", content.seo.title, 70), description: str("seo.description", content.seo.description, 160) },
    thumbnail: content.thumbnail && { ...content.thumbnail, alt: str("thumbnail.alt", content.thumbnail.alt, 300) },
    rows: content.rows.map((row) => ({ ...row, columns: row.columns.map(column) })),
  };
}

/** What each text of the page is, by its place, as the translator names it ("Title", "Heading", "Tab 2: text"). */
export function pageTextLabels(content: PageContent): Map<string, string> {
  const labels = new Map<string, string>([
    ["title", "Title"],
    ["excerpt", "Excerpt"],
    ["seo.title", "Search title"],
    ["seo.description", "Search description"],
    ["thumbnail.alt", "Description of the picture"],
  ]);
  mapTexts(content, (key, value, _max, label) => {
    if (label) labels.set(key, label);
    return value;
  });
  return labels;
}

/** A block's texts for the translator: each text's place, what it is, its longest length and value. */
export function blockTextFields(block: PageBlock): { key: string; label: string; max: number; value: PageText }[] {
  const fields: { key: string; label: string; max: number; value: PageText }[] = [];
  mapBlockTexts(block, (key, value, max, label) => {
    fields.push({ key, label: label ?? key, max, value });
    return value;
  });
  return fields;
}

/** The block with one of its texts (by its place) set to `value`. */
export function setBlockText(block: PageBlock, key: string, value: PageText): PageBlock {
  return mapBlockTexts(block, (k, current) => (k === key ? value : current));
}

/** Every text of the page by its place, with its longest length (0 for rich text). */
export function pageTexts(content: PageContent): Map<string, { value: PageText; max: number }> {
  const texts = new Map<string, { value: PageText; max: number }>();
  mapTexts(content, (key, value, max) => {
    texts.set(key, { value, max });
    return value;
  });
  return texts;
}

const same = (a: PageText, b: PageText) => (typeof a === "string" ? a === b : JSON.stringify(a) === JSON.stringify(b));

const isEmpty = (value: PageText) => (typeof value === "string" ? value.trim() === "" : richTextIsEmpty(value));

/**
 * The page as it reads in `locale`: its texts in that language where they
 * are translated, else as written. The main language (or one without a
 * translation) gets the page as it is.
 */
export function localizePage(content: PageContent, locale: string | null | undefined): PageContent {
  const translation = locale ? content.translations?.[locale] : undefined;
  if (!translation) return content;
  return mapTexts(content, (key, value) => translation[key] ?? value);
}

/**
 * The title `localizePage(content, locale).title` gives, from a page index's entry: the locale's own title, or the page's (a locale
 * without a translated title falls back to it).
 */
export function indexTitle(entry: { title: string; titles: Record<string, string> }, locale: string | null | undefined): string {
  return (locale && entry.titles[locale]) || entry.title;
}

/**
 * A translation from a copy of the page edited in another language: the
 * texts that differ from the page's own. Only texts count; anything else
 * changed in the copy is ignored.
 */
export function translationOf(content: PageContent, edited: PageContent): PageTranslation {
  const own = pageTexts(content);
  const translation: PageTranslation = {};
  for (const [key, { value }] of pageTexts(edited)) {
    const base = own.get(key);
    if (!base || same(base.value, value)) continue;
    if (isEmpty(value)) continue;
    translation[key] = value;
  }
  return translation;
}

/** The page with `locale`'s translation set (or removed when it has no texts). */
export function withTranslation(content: PageContent, locale: string, translation: PageTranslation): PageContent {
  const translations = Object.fromEntries(
    Object.entries({ ...content.translations, [locale]: translation }).filter(([, texts]) => Object.keys(texts).length > 0),
  );
  const next: PageContent = { ...content, translations };
  if (Object.keys(translations).length === 0) delete next.translations;
  return next;
}

/** How much of the page a language has: translated texts out of those written in the main language. */
export function translationProgress(content: PageContent, locale: string): { done: number; of: number } {
  const translation = content.translations?.[locale] ?? {};
  let of = 0;
  let done = 0;
  for (const [key, { value }] of pageTexts(content)) {
    if (isEmpty(value)) continue;
    of += 1;
    if (key in translation) done += 1;
  }
  return { done, of };
}

/**
 * A page's translations as they may be saved: only the owner's other
 * languages, only texts the page has, rich text cleaned as the page's own
 * is, and nothing that repeats the main language.
 */
export function cleanTranslations(
  content: PageContent,
  languages: readonly { locale: string; name: string }[],
): { ok: true; content: PageContent } | { ok: false; problems: string[] } {
  const texts = pageTexts(content);
  const problems: string[] = [];
  let next: PageContent = { ...content };
  delete next.translations;
  for (const { locale, name } of languages) {
    const raw = content.translations?.[locale];
    if (!raw) continue;
    const translation: PageTranslation = {};
    for (const [key, { value: own, max }] of texts) {
      const value = raw[key];
      if (value === undefined) continue;
      if (typeof own === "string") {
        if (typeof value !== "string") continue;
        const text = value.trim();
        if (text.length > max) problems.push(`Keep each text under ${max} characters (${name}).`);
        else if (text !== "" && text !== own) translation[key] = text;
      } else {
        const cleaned = cleanRichText(value);
        if (!cleaned.ok) problems.push(`${cleaned.problem} (${name})`);
        else if (!richTextIsEmpty(cleaned.doc) && !same(cleaned.doc, own)) translation[key] = cleaned.doc;
      }
    }
    next = withTranslation(next, locale, translation);
  }
  return problems.length > 0 ? { ok: false, problems: [...new Set(problems)] } : { ok: true, content: next };
}

/** A language a page can be written in, with its name in English for the admin. */
export type PageLanguage = { locale: string; name: string };

/**
 * An owner's languages from its markets' locales, in the markets' order
 * (the store's own country first), each once: the first is the page's main
 * language, the others its translations.
 */
export function pageLanguages(locales: readonly string[]): PageLanguage[] {
  const names = new Intl.DisplayNames(["en"], { type: "language" });
  const unique = [...new Set(locales)];
  const language = (locale: string) => locale.split("-")[0];
  // "Swedish", unless two of the locales share a language: then "German (Austria)".
  const name = (locale: string) =>
    unique.filter((l) => language(l) === language(locale)).length > 1 ? names.of(locale) : names.of(language(locale));
  return unique.map((locale) => ({ locale, name: name(locale) ?? locale }));
}
