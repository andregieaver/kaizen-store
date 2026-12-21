/**
 * The styles of a panel that stands in a showroom's room (D1067): dark glass at the foot of a phone and at the right of a wide screen,
 * with the pills, sliders, colour fields and buttons its settings are made of. Two panels wear them: staff's Customise on the live site
 * (`showroom-customise.tsx`) and the page builder's room, where the works are hung by hand (D1068, `admin/showroom-arrange-room.tsx`).
 * Fetched with either, never with a visitor's room; the colours are the room's own (`--kfs-*`, `showroom-css.ts`).
 */
export const SHOWROOM_PANEL_CSS = `
.kfsc{position:absolute;z-index:6;left:0;right:0;bottom:0;display:flex;flex-direction:column;max-height:min(56dvh,34rem);padding-bottom:env(safe-area-inset-bottom);
border-width:1px 0 0;border-radius:18px 18px 0 0;background:rgba(24,21,18,.9);font-size:.9rem;line-height:1.4;outline:none}
.kfs-room .kfsc:focus-visible{outline:none}
.kfsc-head{display:flex;align-items:center;gap:.5rem;padding:.7rem .6rem .45rem 1.15rem}
.kfsc-head h2{flex:1;margin:0;font-family:inherit;font-size:1rem;font-weight:600;line-height:1.2;letter-spacing:normal;text-transform:none;color:var(--kfs-ink)}
.kfsc-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:1rem;padding:.3rem 1.15rem 1.1rem;overflow-y:auto;overscroll-behavior:contain}
.kfsc-body p{margin:0;color:var(--kfs-soft);font-size:.84rem}
.kfsc-set{display:flex;flex-direction:column;gap:.5rem;min-width:0;margin:0;padding:0;border:0}
.kfsc-set>legend,.kfsc-name{padding:0;font-size:.66rem;font-weight:500;line-height:1.2;letter-spacing:.16em;text-transform:uppercase;color:var(--kfs-soft)}
.kfsc-set>legend{float:left;width:100%;margin-bottom:.5rem}
.kfsc-set>legend[data-quiet]{position:absolute;float:none;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.kfsc-opts{display:flex;flex-wrap:wrap;gap:.4rem;clear:both}
.kfsc-opt{position:relative;display:inline-flex;align-items:center;gap:.45rem;min-height:40px;padding:.3rem .85rem;border:1px solid var(--kfs-line);border-radius:999px;cursor:pointer;font-size:.86rem}
.kfsc-opt input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.kfsc-opt:hover{background:rgba(239,232,221,.08)}
.kfsc-opt:has(input:checked){background:var(--kfs-ink);border-color:var(--kfs-ink);color:#1c1916}
.kfsc-opt:has(input:focus-visible){outline:2px solid #f1c9a8;outline-offset:3px}
.kfsc-dot{flex:none;width:.85rem;height:.85rem;border:1px solid rgba(128,120,110,.7);border-radius:999px}
.kfsc-swatch{flex:none;display:flex;flex-direction:column;width:1.6rem;height:1.15rem;overflow:hidden;border:1px solid rgba(128,120,110,.7);border-radius:3px}
.kfsc-swatch i{flex:1;display:grid;place-items:center}
.kfsc-swatch i b{width:.5rem;height:.4rem;border:1px solid;background:#f6f3ec}
.kfsc-swatch u{height:.25rem}
.kfsc-row{display:flex;align-items:center;justify-content:space-between;gap:.75rem;min-height:40px}
.kfsc-row [data-value]{color:var(--kfs-soft);font-variant-numeric:tabular-nums}
.kfsc-slide{display:flex;flex-direction:column;gap:.1rem}
.kfsc-slide input{width:100%;min-height:32px;margin:0;accent-color:#f1c9a8;cursor:pointer}
.kfsc-colour{display:inline-flex;align-items:center;gap:.6rem}
.kfsc-colour input{width:3rem;height:2.25rem;padding:0;border:1px solid var(--kfs-line);border-radius:8px;background:none;cursor:pointer}
.kfsc-text{padding:.5rem .1rem;border:0;background:none;color:var(--kfs-ink);font:inherit;font-size:.84rem;text-decoration:underline;text-underline-offset:.22em;text-decoration-color:rgba(239,232,221,.4);cursor:pointer}
.kfsc-check{display:flex;align-items:center;gap:.65rem;min-height:40px;cursor:pointer}
.kfsc-check input{flex:none;width:1.15rem;height:1.15rem;margin:0;accent-color:#f1c9a8}
.kfsc-more{border-top:1px solid var(--kfs-line)}
.kfsc-more+.kfsc-more{margin-top:-1rem}
.kfsc-more>summary{display:flex;align-items:center;justify-content:space-between;min-height:46px;cursor:pointer;font-weight:600;list-style:none}
.kfsc-more>summary::-webkit-details-marker{display:none}
.kfsc-more>summary::after{content:"";width:.5rem;height:.5rem;margin-right:.3rem;border:solid var(--kfs-soft);border-width:0 1.5px 1.5px 0;transform:rotate(45deg);transition:transform .15s}
.kfsc-more[open]>summary::after{transform:rotate(-135deg)}
.kfsc-in{display:flex;flex-direction:column;gap:.9rem;padding:.2rem 0 1.1rem}
.kfsc-lamp{display:flex;flex-direction:column;gap:.35rem;padding:.65rem .8rem;border-radius:12px;background:rgba(239,232,221,.06)}
.kfsc-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:.5rem;padding:.65rem 1.15rem .75rem;border-top:1px solid var(--kfs-line)}
.kfsc-note{flex:1 1 100%;margin:0;font-size:.84rem;color:var(--kfs-ink)}
.kfsc-note[data-kind=problem]{color:#ffb9ad}
.kfsc-btn{min-height:44px;padding:.5rem 1.15rem;border:1px solid var(--kfs-line);border-radius:999px;background:transparent;color:var(--kfs-ink);font:inherit;font-size:.9rem;cursor:pointer}
.kfsc-btn:hover:not(:disabled){background:rgba(239,232,221,.08)}
.kfsc-btn[data-main]{background:var(--kfs-ink);border-color:var(--kfs-ink);color:#1c1916;font-weight:600}
.kfsc-btn[data-main]:hover:not(:disabled){background:#fff}
.kfsc-btn:disabled{opacity:.45;cursor:default}
.kfsc-x{display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--kfs-ink);cursor:pointer}
.kfsc-x:hover{background:rgba(239,232,221,.08)}
.kfsc-chip{margin-left:auto}
.kfsc-chip[aria-expanded=true]{background:var(--kfs-ink);color:#1c1916}
.kfsc-chip i{width:.45rem;height:.45rem;border-radius:999px;background:#f1c9a8}
@media (max-width:520px){.kfsc-chip span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}}
@media (min-width:900px) and (min-aspect-ratio:1/1){
.kfsc{left:auto;top:calc(4.6rem + env(safe-area-inset-top));right:calc(1.25rem + env(safe-area-inset-right));bottom:calc(1.25rem + env(safe-area-inset-bottom));width:21.5rem;max-height:none;padding-bottom:0;border-width:1px;border-radius:18px}
}
@media (prefers-reduced-motion:reduce){.kfsc-more>summary::after{transition:none}}
`;
