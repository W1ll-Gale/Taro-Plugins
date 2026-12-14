// Lightweight runtime helpers for Taro plugins bundled with esbuild/Vite/Rollup
// or authored directly in JavaScript.

export function getTaro() {
  if (typeof window === 'undefined' || !window.taro) {
    throw new Error('window.taro is unavailable. Run this plugin inside Taro or the local Taro Plugin Playground.');
  }
  return window.taro;
}

export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function definePlugin(setup) {
  const taro = getTaro();
  setup(taro);
}
