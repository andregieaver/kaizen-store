// What the words of a work say it is made of (D1080): its title and its label, or what its product says of it. Pure: the server asks here which frame suits a work, and the browser
// whether it has strokes and hangs behind glass.

// How such words begin, and how they end, in the languages of most stores here ("Leinwanddruck", "lerretstrykk"). No "impression": painters call their paintings that.
const BEGINS = "photo|foto|poster|plak[aá]t|affiche|juliste|valokuv|gicl[eé]e|litho|litogra|s[eé]rigra|estampe|stampa|tirage|aquatint|akvatint|etching|radier|etsning|woodcut|woodblock|holzschnitt|tresnitt|träsnitt|watercolo|aquarel|akvarel|akwarel|acquerel|acuarel|a[ck]r[yi]l(?:ic)?[ -]?glas|verre acryl";
const ENDS = "prints?|printed|drucke?|trykk|tryk|tryck|druk|tisk";
const FLAT = new RegExp(`(^|[^\\p{L}])(${BEGINS})|(${ENDS})($|[^\\p{L}])`, "iu");
/**
 * Whether a work's title or label says that it was printed, photographed or laid on thinly in water: then it gets no strokes of a brush, however many hues it has. Who
 * buys a print on canvas is not to be shown paint that lies thick.
 */
export const saysFlat = (words: readonly string[]): boolean => words.some((line) => FLAT.test(line));

const THICK = /(^|[^\p{L}])(oils?(?!\p{L}|[ -](?:rig|platform|field|tanker|well|lamp|drum|refiner))|acr[yií]l|akr[yi]l|tempera(?!t|ment|n)|huile|[oó]leo|olio(?!\p{L})|olej|ol[ji]e(?!\p{L})|ol[ji]e(?:m[aå]l|bil[dl]|f[aä]r[gv]|verf|schild|skis|stud)|olja|öljy|öl(?!\p{L})|öl(farb|gem|bild))/iu;
/** Whether they say that it was painted in oil or the like: then it has strokes and varnish though it be all in one hue. */
export const saysPainted = (words: readonly string[]): boolean => !saysFlat(words) && words.some((line) => THICK.test(line));
