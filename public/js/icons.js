// Inline line icons keep controls legible at any screen density.
const icons = {
  permits: '<rect x="5" y="5" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1.5" fill="white"/><path d="M9 12h6m-6 4h5"/>',
  settings: '<path d="M4 6h8m4 0h4M4 12h2m4 0h10M4 18h10m4 0h2"/><circle cx="14" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  help: '<circle cx="12" cy="12" r="9.4"/><path d="M9.4 9a2.65 2.65 0 1 1 4.5 2c-1 1-1.9 1-1.9 2.6m0 3h.01"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  print: '<path d="M6 8V3h12v5M6 18H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-2M6 14h12v7H6zm11-3h1"/>',
  lock: '<rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/>',
  paper: '<path d="M5 2h9l5 5v15H5zm9 0v6h5M9 12h6m-6 4h6"/>',
  'confined-space': '<path d="M3 11V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v5M3 15v6h18v-6M7 3v18M3 7h4m-4 4h4m-4 4h4m7-8v9m-3.5-3.5L14 16l3.5-3.5"/>',
  'electrical-isolation': '<path d="M14 2 4 14h7l-1 8L20 10h-7z" fill="currentColor" fill-opacity=".09"/>',
  'general-work': '<path d="M3 16v-1.5a9 9 0 0 1 6-8.4M15 6a9 9 0 0 1 6 8.5V16M9.5 11 9 5a3.5 3.5 0 0 1 6 0l-.5 6M3 16h18a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1z"/>',
  'hot-work': '<path d="M10 2c1.5 6-6 7-6 13a8 8 0 0 0 16-1q0-3-2.7-6.3c.2 2.5-1.2 3.7-2.5 4C16 7.7 13.5 4 10 2Z"/><path d="M9 21c-2-4 2-5 3-8 1 3 4 4 3 8"/>',
  'working-at-height': '<path d="M3 21 9 3m4 18 6-18M8 6h10M6.7 10h10M5.3 14h10M4 18h10M2 21h20M17 9l4 12"/>'
};

function icon(name) {
  const paths = Object.hasOwn(icons, name) ? icons[name] : icons.paper;
  return `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

function permitIcon(id) {
  return `<span class="permit-icon" data-type="${escapeAttr(id)}">${icon(id)}</span>`;
}

document.querySelectorAll('[data-icon]').forEach(el => {
  el.innerHTML = icon(el.dataset.icon);
});
