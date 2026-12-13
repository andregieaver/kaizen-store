/**
 * The Rive runtime's WebAssembly (D972), served from the site itself and never from Rive's CDN (unpkg, jsdelivr), and its fallback for
 * browsers without the newer WebAssembly features. The build emits both files beside the scripts. The site's player and the builder's
 * reading of a chosen file both set them before Rive loads anything.
 */
export const RIVE_WASM = new URL("../../node_modules/@rive-app/canvas-lite/rive.wasm", import.meta.url).href;
export const RIVE_FALLBACK_WASM = new URL("../../node_modules/@rive-app/canvas-lite/rive_fallback.wasm", import.meta.url).href;
