import { ADVENT_LOOK_FONTS } from "@/lib/page-content";

/**
 * The Christmas calendar's stylesheet (D928), drawn once a page beside the calendar that needs it (`AdventSection`: React 19 hoists a
 * `<style>` with `href` and `precedence`), so no other page carries it and the site's global stylesheet stays as it was.
 *
 * A look sets the calendar's colours (`--kfa-*`); the doors, their swing, the sparks and the reveal are the same in all of them. `theme`
 * takes the store's theme colours. Gilded, Winter wonderland (`frost`), Santa's workshop (`workshop`), Hygge (`hygge`), Gingerbread
 * (`gingerbread`), Christmas market (`market`), Riviera (`riviera`) and Electric (`neon`) also set the doors' corners (`--kfa-r`), the buttons' (`--kfa-btn-r`), a typeface for
 * the numbers, heading and price (`--kfa-font`, installed with the page: `ADVENT_LOOK_FONTS`, which also lists the looks the typeface rule
 * names), the trim, knobs and awnings, what is in the air (gold dust, snow, warm motes, sprinkles, sun glints, confetti or nothing), the lights and the edge (a
 * snowdrift, a workbench's shelf or none); their ornament and sound are the island's. A shopper who asks for less motion gets the calendar still: no snow or dust, no twinkle, no creak, no flicker, no sparks, and
 * doors that open at once (`!important`, so no look's own motion outranks it). The layouts (D930): the grid, a coverflow (`.kfa-cf`: the island
 * places each door, its steps and size set here by the container's width; it glides only once the shopper has moved it, never with less
 * motion) and a carousel (`.kfa-car`: a row the browser scrolls and snaps, its arrows gone on a phone's width, where a swipe moves it).
 * A carousel with a number of doors in view (`data-n`, its number in `--kfa-v`, D931) sizes them to fill its width, three at most on a phone.
 */
const TYPED = Object.keys(ADVENT_LOOK_FONTS)
  .map((look) => `.kfa[data-look=${look}] :is(.kfa-title,.kfa-num,.kfa-now,.kfa-rvh,.kfa-pbig b)`)
  .join(",");

export const ADVENT_CSS = `
.kfa{--kfa-bg:#0E211A;--kfa-ink:#FBF6EC;--kfa-soft:#C9D6CD;--kfa-gold:#E9B949;--kfa-gold-ink:#2A1A08;--kfa-panel:rgba(255,255,255,.06);--kfa-line:rgba(255,255,255,.14);
--kfa-f0:#1E4B3B;--kfa-n0:#E9B949;--kfa-f1:#9E3426;--kfa-n1:#E9B949;--kfa-f2:#1C2E4E;--kfa-n2:#E9B949;--kfa-f3:#F2E6CC;--kfa-n3:#8A2F22;--kfa-fg:#D4A443;--kfa-ng:#3B2710;
--kfa-inside:#140C07;--kfa-glow:radial-gradient(circle at 50% 45%,#FFF6DD 0%,#F7DFA6 55%,#C9963F 100%);--kfa-name:#3A2414;--kfa-tag:#B23A2B;--kfa-snow:#fff;
--kfa-card:#FBF6EC;--kfa-card-ink:#1F2A24;--kfa-card-soft:#4A5550;--kfa-art:#1E4B3B;--kfa-note:#F1E6CF;--kfa-drift:#FBF6EC;
position:relative;overflow:hidden;isolation:isolate;border-radius:var(--kfa-radius,20px);background:var(--kfa-bg);color:var(--kfa-ink)}
.kfa[data-look=candy]{--kfa-bg:#FCE9E7;--kfa-ink:#3A1418;--kfa-soft:#7A4B50;--kfa-gold:#C8323A;--kfa-gold-ink:#fff;--kfa-panel:rgba(255,255,255,.6);--kfa-line:rgba(58,20,24,.14);
--kfa-f0:#D6343D;--kfa-n0:#fff;--kfa-f1:#FFFDF9;--kfa-n1:#C8323A;--kfa-f2:#2F7A57;--kfa-n2:#fff;--kfa-f3:#F7C6CB;--kfa-n3:#8A1F28;--kfa-fg:repeating-linear-gradient(135deg,#C8323A 0 14px,#fff 14px 28px);--kfa-ng:#C8323A;
--kfa-inside:#5A1D22;--kfa-snow:#fff;--kfa-art:#D6343D;--kfa-drift:#fff}
.kfa[data-look=paper]{--kfa-bg:#E9DCC4;--kfa-ink:#2E2418;--kfa-soft:#6B5A44;--kfa-gold:#9E3426;--kfa-gold-ink:#FBF6EC;--kfa-panel:rgba(255,255,255,.4);--kfa-line:rgba(46,36,24,.16);
--kfa-f0:#D2B88E;--kfa-n0:#2E2418;--kfa-f1:#F6EEDF;--kfa-n1:#9E3426;--kfa-f2:#A9432D;--kfa-n2:#F6EEDF;--kfa-f3:#3F5A47;--kfa-n3:#F6EEDF;--kfa-fg:#C9A24A;--kfa-ng:#2E2418;
--kfa-inside:#3A2C1C;--kfa-snow:#fff;--kfa-art:#3F5A47;--kfa-drift:#F6EEDF}
.kfa[data-look=gilded]{--kfa-bg:repeating-linear-gradient(135deg,rgba(216,180,106,.035) 0 1px,transparent 1px 9px),#0D0C0B;--kfa-ink:#F4EEE2;--kfa-soft:#B9AE9A;--kfa-gold:#D8B46A;--kfa-gold-ink:#1A1408;--kfa-panel:rgba(255,255,255,.04);--kfa-line:rgba(216,180,106,.28);
--kfa-f0:#151412;--kfa-n0:#D8B46A;--kfa-f1:#1C1A17;--kfa-n1:#EADFC6;--kfa-f2:#111010;--kfa-n2:#D8B46A;--kfa-f3:#F2EBDD;--kfa-n3:#1A1408;--kfa-fg:linear-gradient(135deg,#F0D899,#C9A04F 55%,#A9802F);--kfa-ng:#1A1408;
--kfa-inside:#060505;--kfa-glow:radial-gradient(circle at 50% 42%,#FBF4E4 0%,#E9D7AE 58%,#B8924B 100%);--kfa-name:#2A1F0E;--kfa-tag:#1A1408;--kfa-card:#F7F2E8;--kfa-card-ink:#16130F;--kfa-card-soft:#5E554A;
--kfa-art:#0D0C0B;--kfa-note:#ECE3D1;--kfa-back:#2A2620;--kfa-r:3px;--kfa-btn-r:2px;--kfa-font:"Cormorant Garamond",ui-serif,Georgia,serif;--kfa-weight:500}
.kfa[data-look=frost]{--kfa-bg:radial-gradient(ellipse at 50% -10%,rgba(255,255,255,.75),transparent 60%),#CFE3F1;--kfa-ink:#0B2540;--kfa-soft:#33526F;--kfa-gold:#1C5796;--kfa-gold-ink:#fff;--kfa-panel:rgba(255,255,255,.55);--kfa-line:rgba(11,37,64,.14);
--kfa-f0:#EAF3FA;--kfa-n0:#0B2540;--kfa-f1:#fff;--kfa-n1:#1C5796;--kfa-f2:#9CC4E4;--kfa-n2:#0B2540;--kfa-f3:#1C5796;--kfa-n3:#fff;--kfa-fg:linear-gradient(140deg,#fff,#DCEAF5 50%,#B5CFE4);--kfa-ng:#0B2540;
--kfa-inside:#5E86AA;--kfa-glow:radial-gradient(circle at 50% 42%,#fff 0%,#E6F1FA 58%,#A8C8E2 100%);--kfa-name:#0B2540;--kfa-tag:#B4232C;--kfa-snow:#fff;--kfa-card:#fff;--kfa-card-ink:#0B2540;--kfa-card-soft:#3F5A73;
--kfa-art:#1C5796;--kfa-note:#E3EFF8;--kfa-drift:#fff;--kfa-back:#DCEAF5;--kfa-r:12px;--kfa-font:"Josefin Sans",ui-sans-serif,system-ui,sans-serif;--kfa-weight:400}
.kfa[data-look=workshop]{--kfa-bg:repeating-linear-gradient(90deg,rgba(0,0,0,.08) 0 2px,transparent 2px 34px,rgba(255,255,255,.035) 34px 36px,transparent 36px 71px),#6E4024;--kfa-ink:#FFF4E2;--kfa-soft:#EED7B8;--kfa-gold:#F2B33D;--kfa-gold-ink:#3A1E0C;--kfa-panel:rgba(0,0,0,.18);--kfa-line:rgba(255,244,226,.2);
--kfa-f0:#C23B2E;--kfa-n0:#FFF4E2;--kfa-f1:#2E6B43;--kfa-n1:#FFF4E2;--kfa-f2:#F3E3C3;--kfa-n2:#8E2A20;--kfa-f3:#2C4C7C;--kfa-n3:#FFF4E2;--kfa-fg:#F2B33D;--kfa-ng:#3A1E0C;
--kfa-inside:#2A160A;--kfa-glow:radial-gradient(circle at 50% 42%,#FFF3D9 0%,#F5CB7E 58%,#B8742C 100%);--kfa-name:#3A1E0C;--kfa-tag:#B8312A;--kfa-card:#FFF8EC;--kfa-card-ink:#2B170A;--kfa-card-soft:#6A4A33;
--kfa-art:#2E6B43;--kfa-note:#F6E7CC;--kfa-back:#B98A5E;--kfa-r:10px;--kfa-btn-r:12px;--kfa-font:"Alfa Slab One",ui-serif,Rockwell,serif;--kfa-weight:400}
.kfa[data-look=hygge]{--kfa-bg:repeating-linear-gradient(0deg,rgba(60,50,40,.025) 0 1px,transparent 1px 4px),repeating-linear-gradient(90deg,rgba(60,50,40,.02) 0 1px,transparent 1px 5px),#F1ECE4;--kfa-ink:#2B2A27;--kfa-soft:#655F57;--kfa-gold:#2B2A27;--kfa-gold-ink:#F7F3EC;--kfa-panel:rgba(255,255,255,.6);--kfa-line:rgba(43,42,39,.1);
--kfa-f0:#E5DED2;--kfa-n0:#2B2A27;--kfa-f1:#FBF9F5;--kfa-n1:#2B2A27;--kfa-f2:#A8B2A0;--kfa-n2:#1F2620;--kfa-f3:#CDBCA9;--kfa-n3:#2B2A27;--kfa-fg:#2B2A27;--kfa-ng:#F1ECE4;
--kfa-inside:#6B6359;--kfa-glow:radial-gradient(circle at 50% 40%,#FFF8EC 0%,#F4E0C4 58%,#D8B38A 100%);--kfa-name:#2B2A27;--kfa-tag:#2B2A27;--kfa-card:#FBF9F5;--kfa-card-ink:#2B2A27;--kfa-card-soft:#655F57;
--kfa-art:#A8B2A0;--kfa-note:#EFE9DF;--kfa-back:#DDD4C6;--kfa-halo:rgba(232,170,90,.6);--kfa-r:22px;--kfa-font:"Jost",ui-sans-serif,system-ui,sans-serif;--kfa-weight:400}
.kfa[data-look=gingerbread]{--kfa-bg:#F6E7D7;--kfa-ink:#4A2614;--kfa-soft:#7A4A2E;--kfa-gold:#B83A5C;--kfa-gold-ink:#fff;--kfa-panel:rgba(255,255,255,.6);--kfa-line:rgba(74,38,20,.14);
--kfa-f0:#B8763D;--kfa-n0:#fff;--kfa-f1:#9A5A2A;--kfa-n1:#fff;--kfa-f2:#D9A066;--kfa-n2:#4A2614;--kfa-f3:#FFFDF9;--kfa-n3:#9A5A2A;--kfa-fg:#B83A5C;--kfa-ng:#fff;
--kfa-inside:#6E3F1E;--kfa-glow:radial-gradient(circle at 50% 42%,#FFF6EA 0%,#F5D2A6 58%,#CC8748 100%);--kfa-name:#4A2614;--kfa-tag:#B83A5C;--kfa-card:#FFF9F2;--kfa-card-ink:#3B1E10;--kfa-card-soft:#6E4A36;
--kfa-art:#B8763D;--kfa-note:#F8E6D2;--kfa-back:#E8C9A0;--kfa-r:18px;--kfa-font:"Fredoka",ui-rounded,system-ui,sans-serif;--kfa-weight:600}
.kfa[data-look=market]{--kfa-bg:radial-gradient(ellipse at 50% 0%,rgba(232,163,60,.16),transparent 60%),#241B27;--kfa-ink:#FCEFE0;--kfa-soft:#D9C6B4;--kfa-gold:#E8A33C;--kfa-gold-ink:#2A1606;--kfa-panel:rgba(255,255,255,.06);--kfa-line:rgba(252,239,224,.16);
--kfa-f0:#8A5532;--kfa-n0:#FCEFE0;--kfa-f1:#8E1F2B;--kfa-n1:#FCEFE0;--kfa-f2:#2F4A3A;--kfa-n2:#FCEFE0;--kfa-f3:#F2E1C6;--kfa-n3:#8E1F2B;--kfa-fg:#E8A33C;--kfa-ng:#2A1606;
--kfa-inside:#120C14;--kfa-glow:radial-gradient(circle at 50% 42%,#FFF3DC 0%,#F6C77C 58%,#B8692A 100%);--kfa-name:#2A1606;--kfa-tag:#E8A33C;--kfa-snow:#fff;--kfa-card:#FFF7EC;--kfa-card-ink:#2A1606;--kfa-card-soft:#6B4E38;
--kfa-art:#8E1F2B;--kfa-note:#F6E6CF;--kfa-drift:#F6EFE6;--kfa-back:#6B4426;--kfa-r:4px;--kfa-btn-r:6px;--kfa-font:"Bree Serif",ui-serif,Georgia,serif;--kfa-weight:400}
.kfa[data-look=riviera]{--kfa-bg:radial-gradient(ellipse at 85% 0%,rgba(242,194,48,.2),transparent 55%),#F4E9D8;--kfa-ink:#2E2A22;--kfa-soft:#6B5D48;--kfa-gold:#B04E28;--kfa-gold-ink:#fff;--kfa-panel:rgba(255,255,255,.55);--kfa-line:rgba(46,42,34,.12);
--kfa-f0:#1F4E8C;--kfa-n0:#F7EEDD;--kfa-f1:#F2C230;--kfa-n1:#2E2A22;--kfa-f2:#B04E28;--kfa-n2:#FFF6E8;--kfa-f3:#6E7F4E;--kfa-n3:#FFF6E8;--kfa-fg:radial-gradient(circle at 0 0,#1F4E8C 0 9px,transparent 10px) 0 0/28px 28px,radial-gradient(circle at 14px 14px,#F2C230 0 4px,transparent 5px) 0 0/28px 28px,#FBF6EC;--kfa-ng:#1F4E8C;
--kfa-inside:#4A3B2A;--kfa-glow:radial-gradient(circle at 50% 42%,#FFFBEF 0%,#FBE3A1 58%,#E0A045 100%);--kfa-name:#2E2A22;--kfa-tag:#1F4E8C;--kfa-card:#FFFBF3;--kfa-card-ink:#2E2A22;--kfa-card-soft:#6B5D48;
--kfa-art:#1F4E8C;--kfa-note:#F8EBD3;--kfa-back:#EADFCB;--kfa-halo:rgba(242,194,48,.65);--kfa-r:6px;--kfa-font:"Fraunces",ui-serif,Georgia,serif;--kfa-weight:400}
.kfa[data-look=neon]{--kfa-bg:radial-gradient(ellipse at 20% 0%,rgba(255,62,165,.14),transparent 55%),radial-gradient(ellipse at 90% 100%,rgba(54,226,245,.12),transparent 55%),#0E0B1F;--kfa-ink:#F5F3FF;--kfa-soft:#B9B2DB;--kfa-gold:#FF3EA5;--kfa-gold-ink:#14061E;--kfa-panel:rgba(255,255,255,.05);--kfa-line:rgba(245,243,255,.14);
--kfa-f0:#171233;--kfa-n0:#FF6CC0;--kfa-f1:#171233;--kfa-n1:#4FE6F7;--kfa-f2:#1D1744;--kfa-n2:#C8F560;--kfa-f3:#FF3EA5;--kfa-n3:#14061E;--kfa-fg:#36E2F5;--kfa-ng:#0E0B1F;
--kfa-inside:#07050F;--kfa-glow:radial-gradient(circle at 50% 42%,#3B2D86 0%,#1E1748 62%,#120D2B 100%);--kfa-name:#F5F3FF;--kfa-tag:#C8F560;--kfa-card:#15112E;--kfa-card-ink:#F5F3FF;--kfa-card-soft:#B9B2DB;
--kfa-art:#FF3EA5;--kfa-note:#221B47;--kfa-back:#2A2257;--kfa-r:8px;--kfa-btn-r:8px;--kfa-font:"Unbounded",ui-sans-serif,system-ui,sans-serif;--kfa-weight:700}
.kfa[data-look=theme]{--kfa-bg:var(--surface,#f4f4f5);--kfa-ink:var(--foreground,#111);--kfa-soft:var(--muted,#555);--kfa-gold:var(--accent,#111);--kfa-gold-ink:var(--accent-foreground,#fff);
--kfa-panel:var(--background,#fff);--kfa-line:var(--border,rgba(0,0,0,.12));--kfa-f0:var(--accent,#111);--kfa-n0:var(--accent-foreground,#fff);--kfa-f1:var(--background,#fff);--kfa-n1:var(--accent,#111);
--kfa-f2:var(--foreground,#111);--kfa-n2:var(--background,#fff);--kfa-f3:color-mix(in srgb,var(--accent,#111) 22%,var(--background,#fff));--kfa-n3:var(--foreground,#111);--kfa-fg:var(--accent,#111);--kfa-ng:var(--accent-foreground,#fff);
--kfa-inside:color-mix(in srgb,var(--foreground,#111) 85%,#000);--kfa-glow:radial-gradient(circle at 50% 45%,var(--background,#fff) 0%,color-mix(in srgb,var(--accent,#111) 25%,var(--background,#fff)) 100%);
--kfa-name:var(--foreground,#111);--kfa-tag:var(--accent,#111);--kfa-snow:var(--background,#fff);--kfa-card:var(--background,#fff);--kfa-card-ink:var(--foreground,#111);--kfa-card-soft:var(--muted,#555);
--kfa-art:var(--accent,#111);--kfa-note:var(--surface,#f4f4f5);--kfa-drift:var(--background,#fff)}
.kfa-q{position:relative;z-index:1;container-type:inline-size;padding:0 0 clamp(56px,9cqi,110px)}
.kfa-snow{position:absolute;inset:0;z-index:0;pointer-events:none;opacity:.5;background-image:radial-gradient(2px 2px at 20px 30px,var(--kfa-snow) 50%,transparent 51%),radial-gradient(1.5px 1.5px at 130px 80px,var(--kfa-snow) 50%,transparent 51%),radial-gradient(2.5px 2.5px at 200px 160px,var(--kfa-snow) 50%,transparent 51%),radial-gradient(1.5px 1.5px at 70px 200px,var(--kfa-snow) 50%,transparent 51%);background-size:240px 240px;animation:kfa-fall1 16s linear infinite}
.kfa-snow+.kfa-snow{opacity:.3;background-size:380px 380px;animation:kfa-fall2 26s linear infinite}
@keyframes kfa-fall1{to{background-position:0 240px}}
@keyframes kfa-fall2{to{background-position:0 380px}}
.kfa-lights{display:flex;justify-content:space-between;height:40px;padding:0 18px;border-top:2px solid var(--kfa-line);overflow:hidden}
.kfa-bulb{display:block;flex:none;width:10px;height:15px;margin-top:6px;border-radius:50% 50% 46% 46%;background:#E9B949;box-shadow:0 0 12px 3px rgba(233,185,73,.55);animation:kfa-twinkle 2.6s ease-in-out infinite}
.kfa-bulb:nth-child(even){margin-top:14px}
.kfa-bulb:nth-child(4n+2){background:#E5674F;box-shadow:0 0 12px 3px rgba(229,103,79,.5);animation-delay:.6s}
.kfa-bulb:nth-child(4n+3){background:#7FC8A9;box-shadow:0 0 12px 3px rgba(127,200,169,.45);animation-delay:1.2s}
.kfa-bulb:nth-child(4n){background:#9DB7F0;box-shadow:0 0 12px 3px rgba(157,183,240,.45);animation-delay:1.8s}
@keyframes kfa-twinkle{0%,100%{opacity:1}50%{opacity:.35;box-shadow:none}}
.kfa[data-look=gilded] .kfa-snow{opacity:.9;background-image:radial-gradient(1.4px 1.4px at 12px 18px,#F3D58C 50%,transparent 51%),radial-gradient(1.1px 1.1px at 70px 40px,#E9C46F 50%,transparent 51%),radial-gradient(1.8px 1.8px at 110px 95px,#FBE7B0 50%,transparent 51%),radial-gradient(1.1px 1.1px at 30px 120px,#D8B46A 50%,transparent 51%),radial-gradient(1.5px 1.5px at 150px 15px,#F3D58C 50%,transparent 51%);background-size:170px 170px;animation:kfa-dust 34s linear infinite}
.kfa[data-look=gilded] .kfa-snow+.kfa-snow{opacity:.45;background-size:290px 290px;animation:kfa-up 58s linear infinite}
@keyframes kfa-dust{to{background-position:0 170px}}
@keyframes kfa-up{to{background-position:0 -290px}}
.kfa[data-look=gilded] .kfa-bulb,.kfa[data-look=gilded] .kfa-drift{display:none}
.kfa[data-look=frost] .kfa-snow{opacity:.95}.kfa[data-look=frost] .kfa-snow+.kfa-snow{opacity:.7}
.kfa[data-look=frost] .kfa-bulb{background:#fff;box-shadow:0 0 0 1px rgba(11,37,64,.12),0 0 12px 3px rgba(255,255,255,.95)}
.kfa[data-look=frost] .kfa-bulb:nth-child(even){background:#7FB8EE;box-shadow:0 0 12px 3px rgba(127,184,238,.6)}
.kfa[data-look=frost] .kfa-bulb:nth-child(4n){background:#4E95DA;box-shadow:0 0 12px 3px rgba(78,149,218,.55)}
.kfa[data-look=workshop] .kfa-snow{opacity:.6;background-image:radial-gradient(2px 2px at 24px 40px,#FFE1A0 50%,transparent 51%),radial-gradient(1.4px 1.4px at 100px 20px,#FFE1A0 50%,transparent 51%),radial-gradient(2.2px 2.2px at 150px 120px,#FFE1A0 50%,transparent 51%),radial-gradient(1.4px 1.4px at 60px 150px,#FFE1A0 50%,transparent 51%);background-size:170px 170px;animation:kfa-dust 40s linear infinite}
.kfa[data-look=workshop] .kfa-snow+.kfa-snow{opacity:.35;background-size:290px 290px;animation:kfa-up 70s linear infinite}
.kfa[data-look=workshop] .kfa-drift{display:none}
.kfa[data-look=workshop]::after{content:"";position:absolute;left:0;right:0;bottom:0;z-index:0;height:26px;background:repeating-linear-gradient(90deg,rgba(0,0,0,.14) 0 2px,transparent 2px 160px),#3E2210;box-shadow:inset 0 3px 0 rgba(255,255,255,.12),0 -6px 14px rgba(0,0,0,.25);pointer-events:none}
.kfa[data-look=hygge] :is(.kfa-snow,.kfa-bulb,.kfa-drift){display:none}
.kfa[data-look=gingerbread] .kfa-snow{opacity:.75;background-image:radial-gradient(3.4px 3.4px at 20px 30px,#E86F8E 50%,transparent 51%),radial-gradient(3px 3px at 100px 60px,#6CC3A8 50%,transparent 51%),radial-gradient(3.4px 3.4px at 60px 130px,#E9A93A 50%,transparent 51%),radial-gradient(2.6px 2.6px at 150px 110px,#E86F8E 50%,transparent 51%),radial-gradient(2.6px 2.6px at 140px 10px,#6CC3A8 50%,transparent 51%),radial-gradient(3px 3px at 30px 90px,#E9A93A 50%,transparent 51%);background-size:240px 240px;animation:kfa-fall1 30s linear infinite}
.kfa[data-look=gingerbread] .kfa-snow+.kfa-snow{opacity:.45;background-size:380px 380px;animation:kfa-fall2 46s linear infinite}
.kfa[data-look=gingerbread] :is(.kfa-bulb,.kfa-drift){display:none}
.kfa[data-look=market] .kfa-bulb{background:#FFD99A;box-shadow:0 0 14px 4px rgba(255,201,120,.6)}
.kfa[data-look=market] .kfa-bulb:nth-child(even){background:#FFE7BD;box-shadow:0 0 14px 4px rgba(255,226,180,.55)}
.kfa[data-look=market] .kfa-bulb:nth-child(4n){background:#FFC56B;box-shadow:0 0 14px 4px rgba(255,190,90,.6)}
.kfa[data-look=riviera] .kfa-snow{opacity:.6;background-image:radial-gradient(2.6px 2.6px at 24px 40px,#E9B21C 50%,transparent 51%),radial-gradient(1.8px 1.8px at 100px 20px,#E9B21C 50%,transparent 51%),radial-gradient(2.8px 2.8px at 150px 120px,#E9B21C 50%,transparent 51%),radial-gradient(1.8px 1.8px at 60px 150px,#E9B21C 50%,transparent 51%);background-size:190px 190px;animation:kfa-glint 4s ease-in-out infinite alternate}
.kfa[data-look=riviera] .kfa-snow+.kfa-snow{background-size:310px 310px;animation-duration:6.5s}
@keyframes kfa-glint{to{opacity:.12}}
.kfa[data-look=riviera] :is(.kfa-bulb,.kfa-drift){display:none}
.kfa[data-look=neon] .kfa-snow{opacity:.7;background-image:radial-gradient(3.4px 3.4px at 20px 30px,#FF3EA5 50%,transparent 51%),radial-gradient(3px 3px at 100px 60px,#36E2F5 50%,transparent 51%),radial-gradient(3.4px 3.4px at 60px 130px,#C8F560 50%,transparent 51%),radial-gradient(2.6px 2.6px at 150px 110px,#FF3EA5 50%,transparent 51%),radial-gradient(2.6px 2.6px at 140px 10px,#36E2F5 50%,transparent 51%),radial-gradient(3px 3px at 30px 90px,#C8F560 50%,transparent 51%);background-size:240px 240px;animation:kfa-fall1 30s linear infinite}
.kfa[data-look=neon] .kfa-snow+.kfa-snow{opacity:.4;background-size:380px 380px;animation:kfa-fall2 46s linear infinite}
.kfa[data-look=neon] .kfa-drift{display:none}
.kfa[data-look=neon] .kfa-bulb{background:#FF3EA5;box-shadow:0 0 14px 4px rgba(255,62,165,.7)}
.kfa[data-look=neon] .kfa-bulb:nth-child(4n+2){background:#36E2F5;box-shadow:0 0 14px 4px rgba(54,226,245,.65)}
.kfa[data-look=neon] .kfa-bulb:nth-child(4n+3){background:#C8F560;box-shadow:0 0 14px 4px rgba(200,245,96,.6)}
.kfa[data-look=neon] .kfa-bulb:nth-child(4n){background:#A78BFA;box-shadow:0 0 14px 4px rgba(167,139,250,.65)}
.kfa[data-look=gilded] .kfa-eye{letter-spacing:.24em}
.kfa-wrap{display:flex;flex-direction:column;gap:clamp(24px,4cqi,40px);padding:clamp(20px,3.5cqi,36px) clamp(16px,3cqi,32px) 0}
.kfa-hdr{display:flex;flex-wrap:wrap;gap:24px 32px;align-items:flex-end;justify-content:space-between}
.kfa-intro{flex:1 1 420px;min-width:0}
.kfa-eye{font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--kfa-gold)}
.kfa-title{margin:10px 0 0;font-size:clamp(34px,6.2cqi,68px);line-height:1.04;font-weight:600;color:var(--kfa-ink);text-wrap:balance}
.kfa-lede{margin:14px 0 0;max-width:36em;font-size:clamp(15px,1.6cqi,18px);line-height:1.55;color:var(--kfa-soft)}
.kfa-acts{display:flex;flex-wrap:wrap;gap:12px;margin-top:22px}
.kfa-btn{display:inline-flex;align-items:center;gap:8px;min-height:48px;padding:0 22px;border:0;border-radius:var(--kfa-btn-r,999px);background:var(--kfa-gold);color:var(--kfa-gold-ink);font:inherit;font-size:16px;font-weight:700;cursor:pointer;text-decoration:none;box-shadow:0 6px 20px rgba(0,0,0,.18)}
.kfa-btn:hover{filter:brightness(1.07)}
.kfa-ghost{display:inline-flex;align-items:center;gap:8px;min-height:48px;padding:0 20px;border:1.5px solid color-mix(in srgb,currentColor 35%,transparent);border-radius:var(--kfa-btn-r,999px);background:transparent;color:inherit;font:inherit;font-size:16px;font-weight:500;cursor:pointer}
.kfa-ghost:hover{border-color:currentColor}
.kfa-btn:focus-visible,.kfa-ghost:focus-visible,.kfa-x:focus-visible{outline:3px solid currentColor;outline-offset:3px}
.kfa-btn:focus-visible{outline-color:var(--kfa-ink)}
.kfa-prog{flex:0 1 330px;padding:20px 22px;border-radius:18px;background:var(--kfa-panel);border:1px solid var(--kfa-line)}
.kfa-plabel{font-size:13px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--kfa-soft)}
.kfa-pbig{margin:6px 0 0;font-size:16px;font-weight:500;color:var(--kfa-soft)}
.kfa-pbig b{font-family:var(--site-heading-font,inherit);font-size:38px;font-weight:600;line-height:1.1;color:var(--kfa-ink)}
.kfa-dots{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:6px;margin-top:14px}
.kfa-dot{display:block;height:10px;border-radius:999px;background:var(--kfa-line)}
.kfa-dot[data-on]{background:var(--kfa-gold)}
.kfa-dot[data-now]{background:var(--kfa-ink);animation:kfa-twinkle 1.6s ease-in-out infinite}
.kfa-pnext{margin:14px 0 0;font-size:15px;color:var(--kfa-soft)}
.kfa-pnext b,.kfa-clock{color:var(--kfa-ink);font-variant-numeric:tabular-nums}
.kfa-rv .kfa-clock{color:var(--kfa-card-ink)}
.kfa-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-auto-rows:clamp(104px,12cqi,150px);grid-auto-flow:row dense;gap:clamp(8px,1.2cqi,14px);margin:0;padding:0;list-style:none}
.kfa-slot{position:relative;min-width:0}
.kfa-slot[data-span=wide]{grid-column:span 2}
.kfa-slot[data-span=tall]{grid-row:span 2}
.kfa-slot[data-span=big]{grid-column:span 2;grid-row:span 2}
.kfa-cell{position:relative;display:block;width:100%;height:100%;padding:0;margin:0;border:0;background:transparent;border-radius:var(--kfa-r,14px);cursor:pointer;perspective:2200px;perspective-origin:left center;font:inherit;color:inherit;text-align:left;z-index:1}
.kfa-cell:focus-visible{outline:3px solid var(--kfa-ink);outline-offset:4px}
.kfa-cell[data-state=open]{z-index:2}
.kfa-in{position:absolute;inset:0;border-radius:var(--kfa-r,14px);background:var(--kfa-inside);box-shadow:inset 0 0 0 6px rgba(0,0,0,.35);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px;overflow:hidden;text-align:center}
.kfa-cell[data-state=open] .kfa-in,.kfa-cell[data-state=today] .kfa-in{background:var(--kfa-glow);box-shadow:inset 0 0 0 6px rgba(0,0,0,.3),inset 0 0 30px rgba(120,70,10,.3)}
.kfa[data-look=frost] .kfa-cell[data-state=open] .kfa-in,.kfa[data-look=frost] .kfa-cell[data-state=today] .kfa-in{box-shadow:inset 0 0 0 6px rgba(255,255,255,.75),inset 0 0 30px rgba(28,87,150,.16)}
.kfa[data-look=hygge] .kfa-cell[data-state=open] .kfa-in,.kfa[data-look=hygge] .kfa-cell[data-state=today] .kfa-in,.kfa[data-look=gingerbread] .kfa-cell[data-state=open] .kfa-in,.kfa[data-look=gingerbread] .kfa-cell[data-state=today] .kfa-in,.kfa[data-look=riviera] .kfa-cell[data-state=open] .kfa-in,.kfa[data-look=riviera] .kfa-cell[data-state=today] .kfa-in{box-shadow:inset 0 0 0 6px rgba(255,255,255,.6),inset 0 0 30px rgba(160,110,50,.2)}
.kfa-pic{display:block;flex:none;width:auto;height:min(60%,120px);max-width:80%;aspect-ratio:1;border-radius:var(--kfa-r,14px);object-fit:cover;background:#fff;box-shadow:0 6px 14px rgba(80,40,0,.2)}
.kfa-slot[data-span=big] .kfa-pic,.kfa-slot[data-span=tall] .kfa-pic{height:min(66%,220px)}
.kfa-slot[data-span=wide] .kfa-in{flex-direction:row;gap:16px}
.kfa-slot[data-span=wide] .kfa-pic{width:auto;height:min(80%,120px)}
.kfa-slot[data-span=wide] .kfa-name{max-width:44%;text-align:left;font-size:15px}
.kfa-gift{display:flex;align-items:center;justify-content:center;width:min(56%,84px);aspect-ratio:1;border-radius:14px;background:rgba(255,255,255,.7);color:var(--kfa-name)}
.kfa-gift svg{width:58%;height:58%}
.kfa-name{display:-webkit-box;max-width:92%;overflow:hidden;-webkit-line-clamp:2;-webkit-box-orient:vertical;font-size:13px;font-weight:700;line-height:1.25;color:var(--kfa-name)}
.kfa-slot[data-span=big] .kfa-name{font-size:17px}
.kfa-door{position:absolute;inset:0;border-radius:var(--kfa-r,14px);transform-origin:left center;transform-style:preserve-3d;transition:transform 1s cubic-bezier(.25,1.3,.45,1)}
.kfa-face,.kfa-back{position:absolute;inset:0;border-radius:var(--kfa-r,14px);backface-visibility:hidden;-webkit-backface-visibility:hidden}
.kfa-face{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:var(--kfa-f0);color:var(--kfa-n0);box-shadow:0 2px 0 rgba(0,0,0,.3),0 10px 24px rgba(0,0,0,.25)}
.kfa-face::after{content:"";position:absolute;inset:8px;border:1.5px dashed color-mix(in srgb,currentColor 55%,transparent);border-radius:9px;pointer-events:none}
.kfa-face[data-finish="1"]{background:var(--kfa-f1);color:var(--kfa-n1)}
.kfa-face[data-finish="2"]{background:var(--kfa-f2);color:var(--kfa-n2)}
.kfa-face[data-finish="3"]{background:var(--kfa-f3);color:var(--kfa-n3)}
.kfa-face[data-finish=gold]{background:var(--kfa-fg);color:var(--kfa-ng)}
.kfa[data-look=candy] .kfa-face[data-finish=gold]::before,.kfa[data-look=riviera] .kfa-face[data-finish=gold]::before{content:"";position:absolute;inset:20% 14%;border-radius:18px;background:#fff;box-shadow:0 4px 14px rgba(58,20,24,.18)}
.kfa[data-look=candy] .kfa-face[data-finish=gold] .kfa-num,.kfa[data-look=riviera] .kfa-face[data-finish=gold] .kfa-num{position:relative}
.kfa[data-look=gilded] .kfa-face:not([data-finish=gold]){background-image:linear-gradient(135deg,rgba(255,255,255,.07),transparent 45%)}
.kfa[data-look=gilded] .kfa-face{box-shadow:0 1px 0 rgba(0,0,0,.6),0 12px 28px rgba(0,0,0,.5)}
.kfa[data-look=gilded] .kfa-face::after{inset:5px;border:1px solid color-mix(in srgb,currentColor 55%,transparent);border-radius:1px}
.kfa[data-look=frost] .kfa-face:not([data-finish=gold]){background-image:linear-gradient(160deg,rgba(255,255,255,.5),transparent 55%)}
.kfa[data-look=frost] .kfa-face{box-shadow:0 1px 0 rgba(11,37,64,.12),0 10px 22px rgba(11,37,64,.16)}
.kfa[data-look=frost] .kfa-face::after{inset:6px;border:1.5px solid rgba(255,255,255,.95);border-radius:8px}
.kfa[data-look=frost] .kfa-face[data-finish="1"]::after{border-color:#CFE3F1}
.kfa[data-look=frost] .kfa-knob{display:none}
.kfa[data-look=workshop] .kfa-face{background-image:repeating-linear-gradient(90deg,rgba(0,0,0,.07) 0 1px,transparent 1px 16px);box-shadow:0 4px 0 #3E2210,0 10px 20px rgba(0,0,0,.35)}
.kfa[data-look=workshop] .kfa-face::after{inset:6px;border:2px dashed color-mix(in srgb,currentColor 55%,transparent);border-radius:6px}
.kfa[data-look=workshop] .kfa-knob{width:11px;height:11px;margin-top:-5.5px;background:radial-gradient(circle at 35% 30%,#FFF0BF,#D9A441 55%,#7A5218);opacity:1;box-shadow:0 1px 1px rgba(0,0,0,.55)}
.kfa[data-look=hygge] .kfa-face{box-shadow:0 1px 2px rgba(43,42,39,.08),0 8px 20px rgba(43,42,39,.08)}
.kfa[data-look=hygge] .kfa-face::after,.kfa[data-look=hygge] .kfa-knob{display:none}
.kfa[data-look=gingerbread] .kfa-face{background-image:radial-gradient(circle at 30% 25%,rgba(255,255,255,.14),transparent 50%);box-shadow:0 3px 0 rgba(74,38,20,.25),0 10px 18px rgba(74,38,20,.18)}
.kfa[data-look=gingerbread] .kfa-face::after{inset:7px;border:3px dotted color-mix(in srgb,currentColor 95%,transparent);border-radius:12px}
.kfa[data-look=gingerbread] .kfa-knob{display:none}
.kfa[data-look=market] .kfa-face{background-image:repeating-linear-gradient(90deg,rgba(0,0,0,.16) 0 1.5px,transparent 1.5px 15px);box-shadow:0 2px 0 rgba(0,0,0,.5),0 12px 24px rgba(0,0,0,.4)}
.kfa[data-look=market] .kfa-face::after{display:none}
.kfa[data-look=market] .kfa-face::before{content:"";position:absolute;left:0;right:0;top:0;height:18px;border-radius:var(--kfa-r) var(--kfa-r) 0 0;background:radial-gradient(circle at 7px 0,#B42A2A 6.5px,transparent 7px) 0 11px/28px 7px repeat-x,radial-gradient(circle at 21px 0,#F6EBDD 6.5px,transparent 7px) 0 11px/28px 7px repeat-x,repeating-linear-gradient(90deg,#B42A2A 0 14px,#F6EBDD 14px 28px) 0 0/100% 11px no-repeat;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35));pointer-events:none}
.kfa[data-look=market] .kfa-deco{top:26px}
.kfa[data-look=riviera] .kfa-face{box-shadow:0 2px 0 rgba(46,42,34,.18),0 10px 20px rgba(46,42,34,.14)}
.kfa[data-look=riviera] .kfa-face::after{inset:7px;border:2px solid rgba(255,255,255,.55);border-radius:3px}
.kfa[data-look=riviera] .kfa-knob,.kfa[data-look=neon] .kfa-knob{display:none}
.kfa[data-look=riviera] :is(.kfa-title,.kfa-num,.kfa-now,.kfa-rvh,.kfa-pbig b){font-style:italic}
.kfa[data-look=neon] .kfa-face{box-shadow:0 0 0 1px rgba(255,255,255,.06),0 12px 26px rgba(0,0,0,.5)}
.kfa[data-look=neon] .kfa-face::after{inset:7px;border:1.5px solid currentColor;border-radius:5px;opacity:.95;box-shadow:0 0 10px currentColor,inset 0 0 8px currentColor}
.kfa[data-look=neon] .kfa-num{font-size:clamp(28px,3.5cqi,40px);text-shadow:0 0 12px currentColor}.kfa[data-look=neon] .kfa-slot[data-span=big] .kfa-num{font-size:clamp(68px,8.2cqi,102px)}
.kfa[data-look=neon] .kfa-title{font-size:clamp(30px,5.1cqi,56px)}.kfa[data-look=neon] .kfa-rvh{font-size:clamp(24px,3.3vw,33px)}
.kfa[data-look=neon] .kfa-gift{background:rgba(255,255,255,.1)}
${TYPED}{font-family:var(--kfa-font);font-weight:var(--kfa-weight)}
.kfa[data-look=gilded] .kfa-num{font-size:clamp(34px,5cqi,56px)}.kfa[data-look=gilded] .kfa-slot[data-span=big] .kfa-num{font-size:clamp(80px,11.5cqi,140px)}
.kfa-back{transform:rotateY(180deg);background:var(--kfa-back,#E6D5B1);box-shadow:inset 0 0 0 1px rgba(0,0,0,.1)}
.kfa-num{font-family:var(--site-heading-font,inherit);font-weight:600;font-size:clamp(30px,4.2cqi,48px);line-height:1;font-variant-numeric:lining-nums}
.kfa-slot[data-span=big] .kfa-num{font-size:clamp(70px,10cqi,124px)}
.kfa-cap{position:relative;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
.kfa-knob{position:absolute;right:13px;top:50%;width:8px;height:8px;margin-top:-4px;border-radius:50%;background:currentColor;opacity:.85;box-shadow:0 1px 0 rgba(0,0,0,.45)}
.kfa-deco{position:absolute;left:14px;top:12px;width:18px;height:18px;opacity:.8}
.kfa-cell[data-state=open] .kfa-door{transform:rotateY(-100deg);pointer-events:none}.kfa-slot[data-span=wide] .kfa-cell[data-state=open] .kfa-door,.kfa-slot[data-span=big] .kfa-cell[data-state=open] .kfa-door{transform:rotateY(-95deg)}
.kfa-cell[data-state=open] .kfa-face{box-shadow:none}
.kfa-cell[data-state=today] .kfa-door{animation:kfa-creak 4.5s ease-in-out infinite}
.kfa-cell[data-state=today] .kfa-face{box-shadow:0 0 0 2px var(--kfa-gold),0 0 30px 6px var(--kfa-halo,color-mix(in srgb,var(--kfa-gold) 50%,transparent)),0 10px 24px rgba(0,0,0,.25)}
.kfa[data-look=hygge] .kfa-cell[data-state=today]:not([data-find]) .kfa-face{animation:kfa-candle 3.2s ease-in-out infinite}
@keyframes kfa-candle{0%,100%{box-shadow:0 0 0 2px #2B2A27,0 0 30px 6px rgba(232,170,90,.6)}40%{box-shadow:0 0 0 2px #2B2A27,0 0 22px 4px rgba(232,170,90,.42)}55%{box-shadow:0 0 0 2px #2B2A27,0 0 38px 10px rgba(240,180,95,.72)}}
.kfa-cell[data-find] .kfa-face{animation:kfa-find .8s ease-in-out 3}
@keyframes kfa-creak{0%,82%,100%{transform:rotateY(0)}86%{transform:rotateY(-16deg)}90%{transform:rotateY(-5deg)}94%{transform:rotateY(-11deg)}}
@keyframes kfa-find{0%,100%{box-shadow:0 0 0 2px var(--kfa-gold),0 0 30px 6px color-mix(in srgb,var(--kfa-gold) 50%,transparent)}50%{box-shadow:0 0 0 6px var(--kfa-ink),0 0 60px 20px color-mix(in srgb,var(--kfa-gold) 80%,transparent)}}
.kfa-cell[data-shake] .kfa-door{animation:kfa-shake .55s ease-in-out}
@keyframes kfa-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px) rotate(-1.5deg)}40%{transform:translateX(6px) rotate(1.5deg)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}
.kfa-tag{position:absolute;top:-12px;right:-8px;z-index:4;padding:5px 11px;border-radius:999px;background:var(--kfa-tag);color:#fff;font-size:12px;font-weight:700;transform:rotate(6deg);box-shadow:0 4px 10px rgba(0,0,0,.3);pointer-events:none}
.kfa-burst{position:absolute;left:50%;top:50%;width:0;height:0;z-index:6;pointer-events:none}
.kfa-burst i{position:absolute;left:0;top:0;width:10px;height:10px;margin:-5px 0 0 -5px;background:#F6D488;border-radius:50%;box-shadow:0 0 12px 3px rgba(246,212,136,.9);animation:kfa-spark 1.1s cubic-bezier(.15,.8,.3,1) forwards}
.kfa-burst i:nth-child(even){border-radius:0;width:14px;height:14px;margin:-7px 0 0 -7px;background:#FFF6DD;clip-path:polygon(50% 0,61% 39%,100% 50%,61% 61%,50% 100%,39% 61%,0 50%,39% 39%)}
.kfa-burst i:nth-child(1){--x:0px;--y:-120px}.kfa-burst i:nth-child(2){--x:52px;--y:-90px}.kfa-burst i:nth-child(3){--x:104px;--y:-60px}.kfa-burst i:nth-child(4){--x:100px;--y:0px}.kfa-burst i:nth-child(5){--x:104px;--y:60px}.kfa-burst i:nth-child(6){--x:50px;--y:87px}
.kfa-burst i:nth-child(7){--x:0px;--y:120px}.kfa-burst i:nth-child(8){--x:-50px;--y:87px}.kfa-burst i:nth-child(9){--x:-104px;--y:60px}.kfa-burst i:nth-child(10){--x:-100px;--y:0px}.kfa-burst i:nth-child(11){--x:-104px;--y:-60px}.kfa-burst i:nth-child(12){--x:-50px;--y:-87px}
@keyframes kfa-spark{0%{transform:translate(0,0) scale(.3);opacity:1}70%{opacity:1}100%{transform:translate(var(--x),var(--y)) scale(1);opacity:0}}
.kfa[data-look=frost] .kfa-burst i{background:#fff;box-shadow:0 0 12px 3px rgba(150,195,240,.9)}
.kfa[data-look=gilded] .kfa-tag{background:#F2EBDD;color:#1A1408}
.kfa[data-look=gingerbread] .kfa-burst i{background:#E86F8E;box-shadow:0 0 10px 2px rgba(232,111,142,.7)}
.kfa[data-look=gingerbread] .kfa-burst i:nth-child(3n){background:#6CC3A8;box-shadow:0 0 10px 2px rgba(108,195,168,.7)}
.kfa[data-look=gingerbread] .kfa-burst i:nth-child(3n+1){background:#E9A93A;box-shadow:0 0 10px 2px rgba(233,169,58,.7)}
.kfa[data-look=market] :is(.kfa-tag,.kfa-pct){color:#2A1606}
.kfa[data-look=market] .kfa-rveye{color:#8E1F2B}
.kfa[data-look=gilded] .kfa-rveye{color:#8A6A2E}
.kfa[data-look=riviera] .kfa-burst i{background:#F2C230;box-shadow:0 0 10px 2px rgba(242,194,48,.8)}
.kfa[data-look=riviera] .kfa-burst i:nth-child(3n){background:#1F4E8C;box-shadow:0 0 10px 2px rgba(31,78,140,.5)}
.kfa[data-look=riviera] .kfa-burst i:nth-child(3n+1){background:#B04E28;box-shadow:0 0 10px 2px rgba(176,78,40,.5)}
.kfa[data-look=neon] .kfa-burst i{background:#FF3EA5;box-shadow:0 0 12px 3px rgba(255,62,165,.85)}
.kfa[data-look=neon] .kfa-burst i:nth-child(3n){background:#36E2F5;box-shadow:0 0 12px 3px rgba(54,226,245,.85)}
.kfa[data-look=neon] .kfa-burst i:nth-child(3n+1){background:#C8F560;box-shadow:0 0 12px 3px rgba(200,245,96,.8)}
.kfa[data-look=neon] :is(.kfa-tag,.kfa-pct){color:#0E0B1F}
.kfa-foot{margin:0;font-size:15px;color:var(--kfa-soft)}
.kfa-drift{position:absolute;left:0;right:0;bottom:0;z-index:0;width:100%;height:clamp(48px,8cqi,100px);pointer-events:none;color:var(--kfa-drift)}
.kfa-toastbox{position:fixed;left:0;right:0;bottom:32px;z-index:50;display:flex;justify-content:center;padding:0 16px;pointer-events:none}
.kfa-toast{display:inline-flex;align-items:center;gap:10px;padding:14px 20px;border-radius:999px;background:var(--kfa-card);color:var(--kfa-card-ink);font-size:16px;font-weight:500;box-shadow:0 12px 30px rgba(0,0,0,.35);animation:kfa-pop .3s cubic-bezier(.2,1.4,.4,1)}
@keyframes kfa-pop{from{transform:translateY(16px) scale(.9);opacity:0}to{transform:none;opacity:1}}
.kfa-rv{width:min(880px,calc(100% - 32px));max-width:none;max-height:calc(100% - 32px);margin:auto;padding:0;border:0;border-radius:24px;overflow:auto;background:var(--kfa-card);color:var(--kfa-card-ink);box-shadow:0 30px 80px rgba(0,0,0,.5)}
.kfa-rv[open]{display:flex;flex-wrap:wrap;animation:kfa-rise .6s cubic-bezier(.2,1.25,.4,1)}
.kfa-rv::backdrop{background:rgba(6,16,12,.74);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
@keyframes kfa-rise{from{transform:translateY(40px) scale(.92);opacity:0}to{transform:none;opacity:1}}
.kfa-art{position:relative;flex:1 1 300px;min-height:320px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:var(--kfa-art)}
.kfa-rays{position:absolute;left:50%;top:50%;width:760px;height:760px;margin:-380px 0 0 -380px;background:repeating-conic-gradient(from 0deg,rgba(255,232,170,.22) 0deg 7deg,transparent 7deg 18deg);-webkit-mask:radial-gradient(circle,#000 18%,transparent 62%);mask:radial-gradient(circle,#000 18%,transparent 62%);animation:kfa-spin 40s linear infinite}
@keyframes kfa-spin{to{transform:rotate(360deg)}}
.kfa[data-look=frost] .kfa-rays{background:repeating-conic-gradient(from 0deg,rgba(255,255,255,.24) 0deg 7deg,transparent 7deg 18deg)}
.kfa[data-look=gilded] .kfa-rv::backdrop{background:rgba(0,0,0,.78)}
.kfa[data-look=frost] .kfa-rv::backdrop{background:rgba(11,37,64,.55)}
.kfa[data-look=workshop] .kfa-rv::backdrop{background:rgba(30,15,5,.74)}
.kfa[data-look=hygge] .kfa-rv::backdrop{background:rgba(43,42,39,.45)}
.kfa[data-look=gingerbread] .kfa-rv::backdrop{background:rgba(74,38,20,.5)}
.kfa[data-look=market] .kfa-rv::backdrop{background:rgba(20,12,22,.76)}
.kfa[data-look=riviera] .kfa-rv::backdrop{background:rgba(46,42,34,.5)}
.kfa[data-look=neon] .kfa-rv::backdrop{background:rgba(8,5,20,.8)}
.kfa[data-look=gilded] .kfa-rv{border-radius:4px}
.kfa[data-look=gilded] .kfa-rvpic{border-radius:3px}
.kfa[data-look=market] .kfa-rv{border-radius:8px}
.kfa[data-look=market] .kfa-rvpic{border-radius:6px}
.kfa-art .kfa-burst i{animation-duration:1.6s;animation-iteration-count:infinite}
.kfa-art .kfa-burst i:nth-child(3n){animation-delay:.5s}.kfa-art .kfa-burst i:nth-child(3n+1){animation-delay:1s}
.kfa-rvpic{position:relative;display:block;width:min(240px,70%);aspect-ratio:1;border-radius:32px;object-fit:cover;background:#fff;box-shadow:0 20px 50px rgba(0,0,0,.35)}
.kfa-art .kfa-gift{position:relative;width:180px;border-radius:36px;background:var(--kfa-card)}
.kfa-body{flex:1 1 360px;display:flex;flex-direction:column;gap:14px;padding:clamp(24px,4vw,40px) clamp(20px,4vw,40px) clamp(22px,3vw,32px)}
.kfa-rveye{font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--kfa-tag)}
.kfa-rvh{margin:0;padding-right:40px;font-size:clamp(28px,4vw,40px);line-height:1.08;font-weight:600}
.kfa-rvp{margin:0;font-size:17px;line-height:1.5;color:var(--kfa-card-soft)}
.kfa-price{display:flex;align-items:baseline;flex-wrap:wrap;gap:12px}
.kfa-now{font-family:var(--site-heading-font,inherit);font-size:clamp(30px,4vw,40px);font-weight:600}
.kfa-was{font-size:20px;color:var(--kfa-card-soft)}
.kfa-pct{align-self:center;padding:5px 11px;border-radius:999px;background:var(--kfa-tag);color:#fff;font-size:14px;font-weight:700}
.kfa-omni{margin:0;font-size:14px;color:var(--kfa-card-soft)}
.kfa-ends{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:12px;background:var(--kfa-note);font-size:15px}
.kfa-stock{margin:0;font-size:15px;color:var(--kfa-card-soft)}
.kfa-buy{display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px}
.kfa-buy form{align-items:flex-start}
.kfa-buy .kfa-ghost{color:var(--kfa-card-ink)}
.kfa-link{color:inherit;font-weight:600;text-underline-offset:3px}
.kfa-stamp{display:flex;align-items:center;gap:10px;margin:4px 0 0;padding-top:16px;border-top:1px solid color-mix(in srgb,var(--kfa-card-ink) 14%,transparent);font-size:14px;line-height:1.45;color:var(--kfa-card-soft)}
.kfa-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.kfa-acts:first-child{margin-top:0}
.kfa-cf,.kfa-car{position:relative;margin:0;padding:0;list-style:none}
.kfa-cf{--kfa-cf-w:clamp(176px,28cqi,270px);--kfa-cf-x:clamp(112px,17cqi,190px);height:calc(var(--kfa-cf-w)*1.25 + 28px);perspective:1400px;touch-action:pan-y}
.kfa-cf .kfa-slot{position:absolute;left:50%;top:14px;width:var(--kfa-cf-w);aspect-ratio:4/5}
.kfa-cf[data-glide] .kfa-slot{transition:transform .5s cubic-bezier(.2,.8,.2,1),opacity .5s}
.kfa-cf .kfa-slot[data-far]{pointer-events:none}
.kfa-cf .kfa-slot[data-side] .kfa-cell[data-state=open] .kfa-door{opacity:0}
.kfa .kfa-cf .kfa-num{font-size:clamp(58px,8.5cqi,96px)}
.kfa .kfa-car .kfa-num{font-size:clamp(40px,5.5cqi,60px)}
.kfa-cf .kfa-pic{height:min(56%,170px)}.kfa-car .kfa-pic{height:min(52%,120px)}
.kfa-cf .kfa-name{font-size:16px}
.kfa-carbox{position:relative}
.kfa-car{--kfa-g:clamp(10px,1.4cqi,16px);display:flex;gap:var(--kfa-g);margin:0 calc(-1*clamp(16px,3cqi,32px));padding:14px clamp(16px,3cqi,32px) 8px;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scroll-padding-inline:clamp(16px,3cqi,32px);scrollbar-width:none}
.kfa-car::-webkit-scrollbar{display:none}
.kfa-car .kfa-slot{flex:none;width:clamp(148px,20cqi,196px);aspect-ratio:4/5;scroll-snap-align:center}
.kfa-car[data-n]{--kfa-n:var(--kfa-v)}
.kfa-car[data-n] .kfa-slot{width:calc((100% - (var(--kfa-n) - 1)*var(--kfa-g))/var(--kfa-n));scroll-snap-align:start}
.kfa-arrow{display:flex;flex:none;align-items:center;justify-content:center;width:48px;height:48px;padding:0;border:1.5px solid color-mix(in srgb,currentColor 35%,transparent);border-radius:50%;background:transparent;color:inherit;cursor:pointer}
.kfa-arrow:disabled{opacity:.35;cursor:default}
.kfa-arrow:focus-visible{outline:3px solid currentColor;outline-offset:3px}
.kfa-carbox>.kfa-arrow{position:absolute;top:calc(50% - 30px);left:-6px;z-index:8;border:0;background:var(--kfa-card);color:var(--kfa-card-ink);box-shadow:0 6px 18px rgba(0,0,0,.3)}
.kfa-carbox>.kfa-arrow+.kfa-arrow{left:auto;right:-6px}
.kfa-carbox>.kfa-arrow:disabled{opacity:0;pointer-events:none}
.kfa-scrub{position:relative;height:4px;margin-top:14px;border-radius:999px;background:var(--kfa-line)}
.kfa-scrub i{position:absolute;top:0;bottom:0;left:0;width:20%;border-radius:inherit;background:var(--kfa-gold)}
.kfa-nav{display:flex;align-items:center;justify-content:center;gap:18px;margin-top:-6px}
.kfa-navmid{display:flex;flex-direction:column;align-items:center;gap:10px;min-width:0}
.kfa-navcap{margin:0;font-size:15px;font-weight:600;text-align:center}
.kfa-pips{display:flex;align-items:center;gap:5px}
.kfa-pip{display:block;width:6px;height:6px;border-radius:50%;background:var(--kfa-line)}
.kfa-pip[data-on]{background:var(--kfa-gold)}
.kfa-pip[data-at]{width:10px;height:10px;background:var(--kfa-ink)}
.kfa-x{position:absolute;right:14px;top:14px;z-index:3;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border:0;border-radius:50%;background:color-mix(in srgb,var(--kfa-card) 92%,transparent);color:var(--kfa-card-ink);cursor:pointer}
@container (max-width:640px){
.kfa-grid{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:clamp(92px,30cqi,124px)}
.kfa-num{font-size:34px}.kfa-slot[data-span=big] .kfa-num{font-size:84px}
.kfa-name,.kfa-slot[data-span=wide] .kfa-name{font-size:12px}
.kfa-in{gap:6px;padding:10px}.kfa-pic{height:44%}
.kfa-prog{flex-basis:100%}
.kfa-tag{right:-4px}
.kfa-carbox>.kfa-arrow{display:none}
.kfa-car[data-n]{--kfa-n:min(var(--kfa-v),3)}
.kfa-nav{gap:10px}.kfa-navcap{font-size:14px}
.kfa-pips{gap:3px}.kfa-pip{width:4px;height:4px}.kfa-pip[data-at]{width:8px;height:8px}
}
@media (prefers-reduced-motion:reduce){
.kfa-snow,.kfa-bulb,.kfa-dot[data-now],.kfa-rays,.kfa-cell[data-state=today] .kfa-door,.kfa-cell[data-find] .kfa-face,.kfa-cell[data-shake] .kfa-door,.kfa[data-look=hygge] .kfa-cell[data-state=today]:not([data-find]) .kfa-face{animation:none!important}
.kfa-door,.kfa-cf .kfa-slot{transition:none!important}
.kfa-burst{display:none}
.kfa-rv[open],.kfa-toast{animation:none}
}
`;
