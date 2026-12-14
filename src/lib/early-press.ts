/**
 * A press on a box or a round choice that comes before the page's scripts have taken it over (14 December 2026).
 *
 * The page is drawn on the server and shown before React has taken its parts over (hydration), part by part as each part's code
 * arrives. A checkbox or radio pressed before React has its part changes in the page, but React never hears of it: with no part to
 * give the press to, React drops it and does not replay it (React 19.3, `dispatchEvent`), and when it takes the part over it keeps the
 * box as it finds it and starts its own record from there (`initInput`, `track`). So the screen shows the choice while the editor
 * holds the old one, and pressing the shown choice again changes nothing (main's run 49291812622: "Only some countries" shown
 * chosen, the countries' boxes never drawn).
 *
 * The page's first script therefore listens for such presses on the window, before React's own listeners on the document. A press
 * on a server-drawn box whose part React does not have yet is kept from React (the box still changes in the page, as the person
 * pressed it), and once React can take a press on that box (it has the box, and a probing `auxclick` gets past React's listener,
 * which stops events for a part still waiting), the box is put back to what React holds and pressed again for React to hear. A box
 * pressed twice before then (back where it was) is not pressed again. Boxes React never draws (HTML a part gives as it is,
 * `dangerouslySetInnerHTML`; boxes other code makes after the page loaded) are left alone, and a press still kept after a minute is
 * let go as it stands.
 */

/** How long a press is kept for its part to arrive, in milliseconds; after that it stays as it was pressed, unheard. */
export const EARLY_PRESS_KEEP_MS = 60_000;

/**
 * The script, about 2 KB: it runs in the page's `<head>`, before the body is read and before any of Next's scripts. The
 * names inside are short to keep every document small; what each does:
 * - `own(node, prefix)`: the value of the node's own key that starts with the prefix (React writes `__reactFiber$…` and
 *   `__reactProps$…` on each element it has).
 * - `raw(el)`: whether the nearest element React has drew its inside as given HTML (`dangerouslySetInnerHTML`).
 * - `poke(el)`: an `auxclick` sent to the box; true when it reached the box past React's listener, which stops it while the box's
 *   part waits, after trying to take that part over at once (as React does for a press it hears).
 * - `want(el)`: what React holds for the box: its `checked` when React controls it, else the state it was drawn with.
 * - `replay(el)`: put the box (a radio: its whole group) back to what React holds, then press it, unless the page already agrees (a
 *   radio no longer chosen is left to the one chosen after it). Setting `checked` goes through React's record of the box, so React
 *   starts again from what it holds and hears the press as a change.
 */
export function earlyPressScript(): string {
  return `(function(){var held=[],timer=0,drawn=null,P="__reactProps$",F="__reactFiber$";
function own(n,p){var k=Object.keys(n);for(var i=0;i<k.length;i++)if(k[i].lastIndexOf(p,0)===0)return n[k[i]]}
function raw(n){for(n=n.parentNode;n&&n.nodeType===1;n=n.parentNode){var p=own(n,P);if(p)return!!p.dangerouslySetInnerHTML}return false}
function poke(el){var on=0,h=function(){on=1};el.addEventListener("auxclick",h);el.dispatchEvent(new MouseEvent("auxclick",{bubbles:true,cancelable:true,button:1}));el.removeEventListener("auxclick",h);return on}
function want(el){var p=own(el,P);return p&&p.checked!=null?!!p.checked:el.defaultChecked}
function group(el){if(el.type!=="radio"||!el.name)return[el];var all=document.getElementsByName(el.name),g=[];for(var i=0;i<all.length;i++)if(all[i].type==="radio"&&all[i].form===el.form)g.push(all[i]);return g}
function replay(el){if(el.type==="radio"?!el.checked||want(el):el.checked===want(el))return;var g=group(el),i;for(i=0;i<g.length;i++)g[i].checked=false;for(i=0;i<g.length;i++)if(want(g[i]))g[i].checked=true;el.click()}
function tick(){timer=0;var now=Date.now(),rest=[];for(var i=0;i<held.length;i++){var h=held[i],el=h.el;
if(!el.isConnected||raw(el)||now-h.at>${EARLY_PRESS_KEEP_MS})continue;
if(now<h.next||!own(el,F)){rest.push(h);continue}
if(poke(el)){replay(el);continue}
h.wait=Math.min(h.wait*2,1e3);h.next=now+h.wait;rest.push(h)}
held=rest;if(held.length)timer=setTimeout(tick,50)}
document.addEventListener("DOMContentLoaded",function(){drawn=new WeakSet();var l=document.querySelectorAll("input");for(var i=0;i<l.length;i++)drawn.add(l[i])});
addEventListener("click",function(e){var el=e.target;
if(!e.isTrusted||!el||el.tagName!=="INPUT"||(el.type!=="checkbox"&&el.type!=="radio")||own(el,F)||raw(el)||(drawn&&!drawn.has(el)))return;
e.stopImmediatePropagation();for(var i=0;i<held.length;i++)if(held[i].el===el)return;
held.push({el:el,at:Date.now(),next:0,wait:50});poke(el);if(!timer)timer=setTimeout(tick,50)},true)})();`;
}
