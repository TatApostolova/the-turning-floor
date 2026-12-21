// Small stylised emblems for each dance style, drawn as inline SVG so they take the
// style's colour from CSS (currentColor). Decorative: the style name is always shown too.

const ICONS = {
  salsa: `
    <circle cx="26" cy="9" r="5" fill="currentColor"/>
    <path d="M25 15c-1 6-2 10-2 14" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" fill="none"/>
    <path d="M24 18c6-2 11-6 15-11M24 19c-6 1-10 4-13 8" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/>
    <path d="M23 27c-8 3-14 10-16 17 9 1 17-1 21-4 5 3 11 4 16 2-3-8-10-13-21-15z" fill="currentColor" opacity="0.85"/>`,
  ballroom: `
    <circle cx="17" cy="9" r="4.5" fill="currentColor"/>
    <circle cx="31" cy="11" r="4.5" fill="currentColor" opacity="0.75"/>
    <path d="M17 14v16l-4 14M17 30l4 14M17 18l14-1" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/>
    <path d="M31 16c-1 6 0 10 2 14" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.75"/>
    <path d="M32 28c-6 4-9 10-10 16h20c-1-7-4-12-10-16z" fill="currentColor" opacity="0.6"/>`,
  contemporary: `
    <circle cx="31" cy="8" r="4.5" fill="currentColor"/>
    <path d="M29 13c-3 6-6 11-11 15M29 14c5 2 10 1 14-3M25 20c-6-2-12-6-16-11M18 28c-4 4-9 6-14 6M18 28c3 5 5 10 5 16" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" fill="none"/>
    <path d="M6 44c10-4 24-4 36 0" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none" opacity="0.5"/>`,
  swing: `
    <path d="M14 34V10l18-4v24" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <ellipse cx="10.5" cy="35" rx="5" ry="3.8" fill="currentColor"/>
    <ellipse cx="28.5" cy="31" rx="5" ry="3.8" fill="currentColor"/>
    <path d="M6 44c8-6 16 2 24-3s10-8 14-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.6"/>`,
  wedding: `
    <circle cx="19" cy="27" r="10" stroke="currentColor" stroke-width="3.5" fill="none"/>
    <circle cx="30" cy="27" r="10" stroke="currentColor" stroke-width="3.5" fill="none" opacity="0.75"/>
    <path d="M24 6l2.5 5 5 .7-3.6 3.5.9 5-4.8-2.6-4.8 2.6.9-5-3.6-3.5 5-.7z" fill="currentColor"/>`,
};

/** The SVG markup of a style's emblem. */
export function styleIcon(styleId, size = 44) {
  const body = ICONS[styleId] || "";
  return `<svg class="style-icon" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true" focusable="false">${body}</svg>`;
}

/**
 * Scatters twinkling sparkles inside an element. Sparkles are decorative and stay still
 * for visitors who ask for reduced motion (handled in CSS).
 */
export function scatterSparkles(container, count = 28) {
  const layer = document.createElement("div");
  layer.className = "sparkles";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < count; i++) {
    const s = document.createElement("span");
    const size = 3 + Math.random() * 9;
    s.className = Math.random() < 0.35 ? "spark star" : "spark";
    s.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${size}px;height:${size}px;animation-delay:${(Math.random() * 4).toFixed(2)}s;animation-duration:${(2.5 + Math.random() * 3).toFixed(2)}s`;
    layer.append(s);
  }
  container.prepend(layer);
}
