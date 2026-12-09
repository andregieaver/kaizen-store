import { afterEach, describe, expect, it, vi } from "vitest";

import { allowedCssUrl, cssProblem, pageRootsAsScope, scopedCss, siteCss } from "./custom-css";

afterEach(() => vi.unstubAllEnvs());

describe("owners' CSS (D100)", () => {
  it("takes ordinary CSS: rules, media queries, variables, quoted text, comments", () => {
    const css = `
      /* Headings in the brand's colour */
      :root { --brand: #b4532a; }
      h1, .hero h2 { color: var(--brand); letter-spacing: -0.01em; }
      a[href^="https://"]::after { content: "\\2197"; }
      @media (min-width: 48rem) { .grid { gap: 2rem; } }
      @font-face { font-family: Own; src: url("/fonts/own.woff2") format("woff2"); }
      .hero { background: url(/demo/lamp.svg) center / cover, url(#fade); }
    `;
    expect(cssProblem(css)).toBeNull();
    expect(siteCss(css)).toBe(css.trim());
  });

  it("never lets it out of its <style> or the block it is put in", () => {
    expect(cssProblem("h1{}</style><script>alert(1)</script>")).toMatch(/cannot contain "</);
    expect(cssProblem('p::before { content: "</style>" }')).toMatch(/cannot contain "</);
    expect(cssProblem("} body { display: none } .x {")).toMatch(/} without its {/);
    expect(cssProblem(".x { color: red")).toMatch(/{ is not closed/);
    expect(cssProblem('p { content: "open }')).toMatch(/not closed/);
    expect(cssProblem("/* never closed")).toMatch(/comment/);
    // A word hidden by escapes, as u\\72l( is url(.
    expect(cssProblem(".x { background: u\\72l(https://evil.example/x) }")).toMatch(/Backslashes/);
    expect(siteCss("h1{} </style>")).toBe("");
  });

  it("loads nothing from other sites: no @import, only url() to the site, the media library or data:", () => {
    expect(cssProblem('@import url("https://fonts.example/css");')).toMatch(/@import cannot be used/);
    expect(cssProblem("@IMPORT 'x.css';")).toMatch(/@import/);
    expect(cssProblem("p { background: url(https://tracker.example/p.gif) }")).toMatch(/another site/);
    expect(cssProblem("p { background: URL( 'https://tracker.example/p.gif' ) }")).toMatch(/another site/);
    expect(cssProblem("p { background: url('//tracker.example/p.gif') }")).toMatch(/another site/);
    expect(cssProblem("p { background: url('ht\\74tps://tracker.example/') }")).toMatch(/another site/);
    expect(cssProblem('p { background: image-set("https://tracker.example/a.png" 1x) }')).toMatch(/image-set\(\) cannot/);
    expect(cssProblem('input[value^="a"] { background: url("/log?a") }')).toBeNull();
    expect(cssProblem("p { background: url(data:image/svg+xml;base64,PHN2Zz4=) }")).toBeNull();
    expect(cssProblem("p { background: url('javascript:alert(1)') }")).toMatch(/another site/);
  });

  it("knows the media library's addresses", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    expect(allowedCssUrl("https://project.supabase.co/storage/v1/object/public/product-media/a.webp")).toBe(true);
    expect(allowedCssUrl("https://project.supabase.co/auth/v1/user")).toBe(false);
    expect(allowedCssUrl("pictures/a.png")).toBe(true);
  });

  it("keeps the canvas's copy inside the canvas", () => {
    expect(scopedCss("h1 { color: red; }", "[data-custom-css]")).toBe("@scope ([data-custom-css]) {\nh1 { color: red; }\n}");
    expect(scopedCss("} h1 {", "[data-custom-css]")).toBe("");
    expect(cssProblem("x".repeat(50_001))).toMatch(/under 50,000/);
  });

  it("starts a rule that starts at the page's root at the canvas instead, as heavy as on the site", () => {
    const box = ":where(:scope)";
    expect(pageRootsAsScope("body .kz-btn{color:#0c0d12!important}")).toBe(`${box}:is(*,body) .kz-btn{color:#0c0d12!important}`);
    expect(pageRootsAsScope("body{background:#000}")).toBe(`${box}:is(*,body){background:#000}`);
    expect(pageRootsAsScope(":root{--x:1}html{--y:2}")).toBe(`${box}:is(*,:root){--x:1}${box}:is(*,html){--y:2}`);
    // The theme's own selector, and the colour sets under it: the canvas carries `data-store-theme`.
    expect(pageRootsAsScope("html:root[data-store-theme],html:root[data-store-theme] :is(.kz-on-dark,.kz-on-light){--background:#000}")).toBe(
      `${box}:is(*,html:root)[data-store-theme],${box}:is(*,html:root)[data-store-theme] :is(.kz-on-dark,.kz-on-light){--background:#000}`,
    );
    expect(pageRootsAsScope('html[data-color-mode="dark"] body.home > main{x:y}')).toBe(`${box}:is(*,html body)[data-color-mode="dark"].home > main{x:y}`);
    expect(pageRootsAsScope("html>body p{x:y}")).toBe(`${box}:is(*,html>body) p{x:y}`);
    expect(pageRootsAsScope("body:has(.open) .menu, h1{x:y}")).toBe(`${box}:is(*,body):has(.open) .menu, h1{x:y}`);
  });

  it("leaves every other rule, the declarations, keyframes and quoted text as they are", () => {
    const untouched = [
      "h1 body{x:y}",
      ".body{x:y}",
      "bodywork-x{x:y}",
      "html-frame p{x:y}",
      ":is(body) p{x:y}",
      "a::after{content:\"body{\"}",
      "@keyframes body{from{opacity:0}to{opacity:1}}",
      "@font-face{font-family:Own;src:url(/fonts/body.woff2)}",
      "@scope (.card){body{x:y}}",
      ".hero{background:url(/body{x}.png)}",
      "/* body { } */ h1{x:y}",
      "@layer base, page;",
    ];
    for (const css of untouched) expect(pageRootsAsScope(css)).toBe(css);
    // Inside groups the rules are read in turn; a rule's own nested rules are left alone.
    expect(pageRootsAsScope("@media (min-width:48rem){@supports (display:grid){body .grid{gap:2rem}}}")).toBe(
      "@media (min-width:48rem){@supports (display:grid){:where(:scope):is(*,body) .grid{gap:2rem}}}",
    );
    expect(pageRootsAsScope(".card{color:red;& body{x:y}}body{x:y}")).toBe(".card{color:red;& body{x:y}}:where(:scope):is(*,body){x:y}");
  });

  it("draws the page's root rules on the canvas, inside its scope and with its width queries", () => {
    expect(scopedCss("@media (min-width: 600px) { body .a { x: y } }", "[data-custom-css]", "kz-page")).toBe(
      "@scope ([data-custom-css]) {\n@container kz-page (min-width: 600px) { :where(:scope):is(*,body) .a { x: y } }\n}",
    );
  });
});
