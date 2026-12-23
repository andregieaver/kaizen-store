import { SHOWROOM_STICKER_RED } from "./showroom-choices";

/**
 * A showroom's stylesheet (D1047), drawn once a page beside the showroom that needs it (`ShowroomSection`: React 19 hoists a `<style>`
 * with `href` and `precedence`), so no other page carries it and the site's global stylesheet stays as it was.
 *
 * Two parts. The still picture on the page (`.kfs`): a wall in the room's own colours with the first works hung on it, as many as the
 * page is wide (`@container`), their frames and the lamps' pools as the look says (`--kfs-*`, set by `ShowroomStill`), over a band of the
 * floor; under it the heading, the words and Enter, in the page's own fonts and the theme's button. The room over the page
 * (`dialog.kfs-room`): the 3D picture edge to edge, and over it dark glass that reads on any wall: Leave and the cart at the top, the
 * work's label at the foot of a phone and as a card beside the work on a wide screen. Inside the room the theme's accent is the glass's
 * light ink, so the store's own button (filled or outlined) reads on it. A visitor who asks for less motion gets no moving grain and no
 * fades. A work that is sold has a red sticker with the owner's words (D1052): under it on the still picture, in its label in the room.
 * A showroom with dates its works can be bought between says them under its words (`.kfs-dates`, D1053).
 */
export const SHOWROOM_CSS = `
.kfs{container-type:inline-size;width:100%;display:flex;flex-direction:column;gap:1.5rem}
.kfs-still{display:block;width:100%;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:inherit;border-radius:var(--kfs-radius,.75rem);overflow:hidden;-webkit-tap-highlight-color:transparent}
button.kfs-still{cursor:pointer}
.kfs-wall{--kfs-h:clamp(6.5rem,27cqi,17rem);box-sizing:content-box;height:var(--kfs-h);display:flex;align-items:center;justify-content:center;gap:clamp(1rem,5.5cqi,4rem);
padding:clamp(1.75rem,7.5cqi,5rem) clamp(1rem,5cqi,3.5rem) clamp(1.5rem,6cqi,4rem);overflow:hidden;
background:linear-gradient(rgb(0 0 0/.09),rgb(0 0 0/0) 26%,rgb(0 0 0/0) 80%,rgb(0 0 0/.06)),var(--kfs-wall)}
.kfs-spot{position:relative;flex:0 1 auto;min-width:0;display:none;line-height:0}
.kfs-spot:nth-child(-n+2){display:block}
@container (min-width:30rem){.kfs-spot:nth-child(3){display:block}}
@container (min-width:46rem){.kfs-spot:nth-child(4){display:block}}
@container (min-width:62rem){.kfs-spot:nth-child(5){display:block}}
.kfs-spot::before{content:"";position:absolute;left:50%;top:44%;width:max(260%,14rem);aspect-ratio:1/1.05;transform:translate(-50%,-50%);border-radius:50%;
background:radial-gradient(closest-side,var(--kfs-lamp),transparent);opacity:calc(var(--kfs-pool,0)*.38);mix-blend-mode:screen;pointer-events:none}
.kfs-spot img{position:relative;display:block;box-sizing:border-box;width:auto;height:auto;max-width:100%;max-height:var(--kfs-h);
border:max(3px,.5cqi) solid var(--kfs-frame);background:var(--kfs-frame);box-shadow:0 .08rem .18rem rgb(0 0 0/.32),0 1rem 1.7rem -.45rem rgb(0 0 0/.42)}
.kfs-still[data-mount] .kfs-spot img{padding:max(5px,1.1cqi);background:#f6f3ec}
.kfs-still .kfs-spot[data-bare] img{padding:0;border:0}
.kfs-sticker,.kfs-body>.kfs-sold{box-sizing:border-box;max-width:100%;border-radius:999px;background:${SHOWROOM_STICKER_RED};color:#fff;font-weight:600;line-height:1.2;letter-spacing:.06em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kfs-sticker{position:absolute;z-index:1;inset-inline-end:0;top:calc(100% + .4rem);padding:.24em .7em;font-size:clamp(.56rem,1.5cqi,.72rem);box-shadow:0 .06rem .16rem rgb(0 0 0/.3)}
.kfs-spot[data-drawn]{flex-basis:var(--kfs-h)}
.kfs-spot[data-drawn] img{margin-inline:auto}
.kfs-floor{display:block;height:clamp(1.5rem,6cqi,4rem);background:linear-gradient(var(--kfs-far),var(--kfs-floor) 70%);box-shadow:inset 0 2px 0 rgb(0 0 0/.16)}
.kfs-words{display:flex;flex-direction:column;align-items:center;gap:.55rem;text-align:center}
.kfs-count{margin:0;font-size:.72em;font-weight:500;letter-spacing:.2em;text-transform:uppercase;opacity:.72}
.kfs-title{margin:0;font-size:clamp(1.6em,1.15em + 2.6cqi,2.6em);line-height:1.1;text-wrap:balance}
.kfs-text{margin:0;max-width:40rem;opacity:.86;text-wrap:pretty}
.kfs-dates{margin:.15rem 0 0;max-width:40rem;font-size:.92em;font-weight:500;text-wrap:balance}
.kfs-enter{margin-top:.6rem;min-height:3rem;padding:.7rem 1.8rem;font-weight:500;cursor:pointer}
.kfs-enter[aria-busy=true]{opacity:.7;cursor:progress}
.kfs-note{margin:.2rem 0 0;max-width:40rem;font-size:.92em}
.kfs-note:empty{display:none}
.kfs-list{margin:2.5rem 0 1rem;font-size:1.3em;line-height:1.2}
.kfs-aslist{min-height:2.75rem;padding:.4rem .6rem;border:0;background:none;color:inherit;font:inherit;font-size:.92em;text-decoration:underline;text-underline-offset:.2em;cursor:pointer}
.kfs-under{display:none}
.kfs[data-list=shown]~.kfs-under{display:block}

html:has(dialog.kfs-room[open]){overflow:hidden}
dialog.kfs-room{--kfs-ink:#efe8dd;--kfs-soft:#b9afa1;--kfs-line:rgba(239,232,221,.18);
--accent:#efe8dd;--accent-foreground:#1c1916;--color-accent:#efe8dd;--color-accent-foreground:#1c1916;--foreground:#efe8dd;--color-foreground:#efe8dd;--muted:#b9afa1;--color-muted:#b9afa1;--border:rgba(239,232,221,.18);--color-border:rgba(239,232,221,.18);
position:fixed;inset:0;width:100vw;max-width:none;height:100vh;height:100dvh;max-height:none;margin:0;padding:0;border:0;overflow:hidden;
background:#14120f;color:var(--kfs-ink);color-scheme:dark;font-size:1rem;line-height:1.5;text-align:left;letter-spacing:normal;text-transform:none}
dialog.kfs-room::backdrop{background:#14120f}
.kfs-room :focus-visible{outline:2px solid #f1c9a8;outline-offset:3px}
.kfs-stage{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab;outline:none}
.kfs-stage:focus-visible{outline:none}
.kfs-lens{position:absolute;inset:0;z-index:1;pointer-events:none;overflow:hidden;transition:opacity .5s ease,visibility .5s}
.kfs-lens[data-gone]{opacity:0;visibility:hidden}
.kfs-lens::before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 78% 78% at 50% 50%,rgba(14,10,7,0) 52%,rgba(14,10,7,.08) 78%,rgba(14,10,7,.22) 100%)}
.kfs-grain{position:absolute;inset:-128px;background-repeat:repeat;animation:kfs-grain .9s steps(1,end) infinite}
@keyframes kfs-grain{0%{transform:translate(0,0)}12%{transform:translate(-61px,37px)}25%{transform:translate(43px,-89px)}37%{transform:translate(-17px,71px)}50%{transform:translate(97px,23px)}62%{transform:translate(-83px,-53px)}75%{transform:translate(29px,101px)}87%{transform:translate(-109px,-11px)}}
.kfs-veil{position:absolute;inset:0;z-index:2;display:grid;place-items:center;padding:2rem;text-align:center;background:#14120f;transition:opacity .7s ease}
.kfs-veil p{margin:0;font-size:.74rem;letter-spacing:.24em;text-transform:uppercase;color:var(--kfs-soft)}
.kfs-veil[data-gone]{opacity:0;pointer-events:none}
.kfs-glass{background:rgba(28,25,22,.68);color:var(--kfs-ink);border:1px solid var(--kfs-line);-webkit-backdrop-filter:blur(16px) saturate(1.25);backdrop-filter:blur(16px) saturate(1.25)}
.kfs-chip{display:inline-flex;align-items:center;gap:.5rem;min-height:44px;padding:.5rem 1rem;border-radius:999px;cursor:pointer;font-family:inherit;font-size:.68rem;font-weight:500;line-height:1;letter-spacing:.16em;text-transform:uppercase;text-decoration:none}
.kfs-chip:hover{background:rgba(46,41,36,.82)}
.kfs-chip b{display:inline-grid;place-items:center;min-width:1.5rem;height:1.5rem;padding:0 .4rem;border-radius:999px;background:var(--kfs-ink);color:#1c1916;font-weight:600;letter-spacing:0;font-variant-numeric:tabular-nums}
.kfs-top{position:absolute;z-index:4;top:0;left:0;right:0;display:flex;align-items:center;justify-content:space-between;gap:.5rem;
padding:calc(.7rem + env(safe-area-inset-top)) calc(.75rem + env(safe-area-inset-right)) 0 calc(.75rem + env(safe-area-inset-left));pointer-events:none}
.kfs-top>*{pointer-events:auto}
.kfs-hint,.kfs-toast{position:absolute;left:50%;top:calc(4.6rem + env(safe-area-inset-top));width:max-content;max-width:calc(100% - 2rem);margin:0;border-radius:999px;text-align:center;pointer-events:none}
.kfs-hint{z-index:3;transform:translateX(-50%);padding:.55rem 1rem;font-size:.86rem;transition:opacity .6s}
.kfs-hint[data-gone]{opacity:0}
.kfs-toast{z-index:7;transform:translate(-50%,-8px);padding:.6rem 1.05rem;font-size:.9rem;opacity:0;transition:opacity .25s,transform .25s}
.kfs-toast[data-on]{opacity:1;transform:translate(-50%,0)}
.kfs-label{position:absolute;z-index:4;left:0;right:0;bottom:0;display:grid;grid-template-columns:48px minmax(0,1fr) 48px;align-items:center;gap:.25rem;
padding:.9rem calc(.4rem + env(safe-area-inset-right)) calc(.95rem + env(safe-area-inset-bottom)) calc(.4rem + env(safe-area-inset-left));border-width:1px 0 0;border-radius:18px 18px 0 0}
.kfs-step{width:48px;height:48px;display:grid;place-items:center;padding:0;border:0;border-radius:999px;background:transparent;color:var(--kfs-ink);cursor:pointer}
.kfs-step:hover{background:rgba(239,232,221,.12)}
.kfs-step svg{width:22px;height:22px}
.kfs-body{min-width:0;text-align:center}
.kfs-body>p{margin:0}
.kfs-of{font-size:.64rem;font-weight:500;line-height:1;letter-spacing:.22em;text-transform:uppercase;color:var(--kfs-soft)}
.kfs-body h2{margin:.45rem 0 0;font-size:1.62rem;font-weight:600;line-height:1.1;letter-spacing:normal;text-transform:none;text-wrap:balance}
.kfs-meta{margin-top:.25rem;font-size:.88rem;color:var(--kfs-soft)}
.kfs-price{margin-top:.15rem;font-size:1.02rem;font-variant-numeric:tabular-nums}
.kfs-price p{margin:0}
.kfs-stock{margin-top:.15rem;font-size:.86rem;color:var(--kfs-soft)}
.kfs-body>.kfs-sold{display:inline-block;margin-top:.5rem;padding:.3em .85em;font-size:.74rem;vertical-align:top}
.kfs-acts{margin-top:.7rem;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.3rem 1rem}
.kfs-acts form{align-items:center}
.kfs-acts form>div{justify-content:center}
.kfs-acts form p:empty{display:none}
.kfs-acts a:not(.kfs-go){color:inherit}
.kfs-go{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:.6rem 1.3rem;font-size:.875rem;font-weight:500;text-decoration:none;cursor:pointer}
.kfs-link{padding:.6rem .1rem;border:0;background:none;color:var(--kfs-ink);font:inherit;font-size:.86rem;text-decoration:underline;text-underline-offset:.22em;text-decoration-color:rgba(239,232,221,.4);cursor:pointer}
.kfs-link:hover{text-decoration-color:currentColor}
.kfs-set{margin-top:.8rem;padding-top:.8rem;border-top:1px solid rgba(239,232,221,.18)}
.kfs-set p{margin:0}
.kfs-set-said{font-size:.86rem;color:var(--kfs-soft)}
.kfs-set-title{font-size:1.08rem;font-weight:600;line-height:1.25;text-wrap:balance}
.kfs-set-title a{color:inherit;text-decoration:underline 1px rgba(239,232,221,.4);text-underline-offset:.2em}
.kfs-set-title a:hover{text-decoration-color:currentColor}
.kfs-set-facts{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:center;gap:0 .8rem;font-size:.88rem;color:var(--kfs-soft)}
.kfs-set-facts .kfs-price{color:var(--kfs-ink)}
.kfs-set form,.kfs-set .kfs-go{margin-top:.6rem;align-items:center}
.kfs-set form>div{justify-content:center}
.kfs-set form p:empty{display:none}
.kfs-set[data-set=too] form button{background:transparent;color:var(--kfs-ink);box-shadow:inset 0 0 0 1px rgba(239,232,221,.55)}
.kfs-set[data-set=too] form button:hover{background:rgba(239,232,221,.12)}
@media (min-width:900px) and (min-aspect-ratio:1/1){
.kfs-label{left:calc(1.25rem + env(safe-area-inset-left));right:auto;bottom:calc(1.25rem + env(safe-area-inset-bottom));width:23rem;grid-template-columns:minmax(0,1fr) 48px 48px;gap:0 .25rem;align-items:start;padding:1.25rem 1rem 1.2rem 1.4rem;border-width:1px;border-radius:18px}
.kfs-body{grid-column:1/-1;grid-row:1;text-align:left}
.kfs-of{display:flex;align-items:center;min-height:2.3rem;padding-right:6.4rem}
.kfs-body h2{margin-top:.3rem}
.kfs-label .kfs-step{position:relative;z-index:1;grid-row:1;margin-top:-.35rem}
.kfs-label .kfs-step[data-step=previous]{grid-column:2;justify-self:end}
.kfs-label .kfs-step[data-step=next]{grid-column:3}
.kfs-body h2{font-size:1.9rem}
.kfs-acts{justify-content:flex-start}
.kfs-acts form{align-items:flex-start}
.kfs-acts form>div{justify-content:flex-start}
.kfs-set-facts,.kfs-set form>div{justify-content:flex-start}
.kfs-set form{align-items:flex-start}
}
@media (prefers-reduced-motion:reduce){
.kfs-grain{animation:none}
.kfs-veil,.kfs-lens,.kfs-hint,.kfs-toast{transition:none}
}
`;
