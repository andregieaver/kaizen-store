/**
 * Into the cart (D964): once something is added, the product's picture lifts off the page and flies in an arc into the cart's bag in the
 * header, which gives a small bounce as it lands. Loaded only after a first add (`useFlyAfterAdd()`), so no page carries it before.
 * It plays only where the store keeps it on (the server marks the bag `data-cart-link`, `stores.fly_to_cart`), the bag is in view, and the shopper
 * has not asked for less motion. The picture is the nearest one around the button (the product page's photo, a tile's picture); with none,
 * a dot in the store's accent colour flies instead. A copy flies, above everything and deaf to the pointer, and is gone when it lands.
 */

const BIG_ENOUGH = 64;
const LANDS = 26;

const inView = (element: Element) => {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth;
};

/** The picture nearest the button: the first one in view, big enough to be the product's, in the button's closest surroundings, inside the page's main part. */
function pictureNear(from: Element): HTMLImageElement | null {
  for (let around = from.parentElement; around && around !== document.body; around = around.parentElement) {
    for (const picture of around.querySelectorAll("img")) {
      if (picture.complete && picture.naturalWidth > 0 && picture.getBoundingClientRect().width >= BIG_ENOUGH && inView(picture)) return picture;
    }
    if (around.tagName === "MAIN") break;
  }
  return null;
}

export function flyToCart(from: Element): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bag = [...document.querySelectorAll("[data-cart-link] a")].find(inView);
  if (!bag) return;
  const picture = pictureNear(from);
  const start = (picture ?? from).getBoundingClientRect();
  const size = picture ? { width: start.width, height: start.height } : { width: 18, height: 18 };
  const left = picture ? start.left : start.left + start.width / 2 - 9;
  const top = picture ? start.top : start.top + start.height / 2 - 9;
  const end = bag.getBoundingClientRect();
  const across = end.left + end.width / 2 - (left + size.width / 2);
  const down = end.top + end.height / 2 - (top + size.height / 2);
  const shrink = LANDS / Math.max(size.width, size.height);

  // Across and down on their own curves, so the path is an arc: down dips first, then rises to the bag.
  const outer = document.createElement("div");
  outer.setAttribute("aria-hidden", "true");
  Object.assign(outer.style, { position: "fixed", left: `${left}px`, top: `${top}px`, width: `${size.width}px`, height: `${size.height}px`, zIndex: "2147483000", pointerEvents: "none", margin: "0" });
  const inner = picture ? (document.createElement("img") as HTMLImageElement) : document.createElement("span");
  if (inner instanceof HTMLImageElement && picture) {
    inner.src = picture.currentSrc || picture.src;
    inner.alt = "";
  }
  Object.assign(inner.style, {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit: "cover",
    borderRadius: picture ? "0.75rem" : "50%",
    background: picture ? "" : "var(--accent, currentColor)",
    boxShadow: "0 12px 32px rgb(0 0 0 / 0.25)",
  });
  outer.append(inner);
  document.body.append(outer);

  const duration = 760;
  outer.animate([{ transform: "translateX(0)" }, { transform: `translateX(${across}px)` }], { duration, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" });
  const flight = inner.animate(
    [
      { transform: "translateY(0) scale(1)", opacity: 1, borderRadius: picture ? "0.75rem" : "50%" },
      { offset: 0.2, transform: `translateY(${down > 0 ? -18 : 14}px) scale(${Math.max(shrink, 0.85)})`, opacity: 1 },
      { transform: `translateY(${down}px) scale(${shrink})`, opacity: 0.35, borderRadius: "50%" },
    ],
    { duration, easing: "cubic-bezier(.55,0,.75,.95)", fill: "forwards" },
  );
  const land = () => {
    outer.remove();
    bag.animate([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(.96)" }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" });
  };
  flight.finished.then(land, () => outer.remove());
}
