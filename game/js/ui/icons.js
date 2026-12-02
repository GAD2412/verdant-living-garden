// Hand-drawn line icons (24x24, stroke only) for tools and menu entries. Plant pictures come from the real plant art in view/portraits.js.

const P = {
  hand: '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2-3.5a1.5 1.5 0 0 1 2.4-1.7L9 15"/>',
  prepare: '<path d="M12 3v9M9 3h6M8 12h8l-1.5 6a2.5 2.5 0 0 1-5 0z"/>',
  plant: '<path d="M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 14c0-3 2-5 6-5 0 3-2 5-6 5z"/>',
  water: '<path d="M5 9h9l1 10H5zM14 12h3l3-4M5 9L3.5 6M8 6h4"/><path d="M19 14v.01M21 16v.01M17.5 16.5v.01"/>',
  harvest: '<path d="M4 10h16l-2 9H6zM8 10l3-6M16 10l-3-6"/>',
  weed: '<path d="M5 20c1-6 3-9 7-12 4 3 6 6 7 12M12 8v12"/>',
  compost: '<path d="M7 5l-1 15h12L17 5zM9 5l1-2h4l1 2M10 13h4"/>',
  mulch: '<path d="M3 9l9-4 9 4-9 4zM3 13l9 4 9-4M3 17l9 4 9-4"/>',
  pest: '<ellipse cx="12" cy="14" rx="4" ry="5"/><path d="M12 9V6M9 4l3 2 3-2M8 12l-4-2M16 12l4-2M8 16l-4 2M16 16l4 2"/>',
  net: '<path d="M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/>',
  spray: '<path d="M9 9h6v12H9zM10 9V6h4v3M14 6l4-2M18 8h2M18 11h2"/>',
  remove: '<path d="M6 6l12 12M18 6L6 18"/>',
  calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
  diary: '<path d="M6 3h11a2 2 0 0 1 2 2v16H8a2 2 0 0 1-2-2zM6 17h13M10 8h5M10 12h5"/>',
  herbarium: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM8 20a3 3 0 0 1-3-3M10 15c0-3 1.5-5 4-6-.5 3-1.5 5-4 6z"/>',
  market: '<path d="M4 9l1.5-5h13L20 9zM5 9v11h14V9M9 20v-6h6v6"/>',
  orders: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  upgrades: '<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>',
  flow: '<path d="M3 8c3-3 6 3 9 0s6 3 9 0M3 14c3-3 6 3 9 0s6 3 9 0M3 20c3-3 6 3 9 0s6 3 9 0"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  rain: '<path d="M7 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 0 1 16.5 15zM8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
  cloud: '<path d="M7 18a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.3 3.3 0 0 1 16.5 18z"/>',
  snow: '<path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9"/>',
  storm: '<path d="M7 14a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.3 3.3 0 0 1 16.5 14zM12 12l-2 4h3l-2 4"/>',
  wind: '<path d="M3 9h10a2.5 2.5 0 1 0-2.5-2.5M3 14h14a2.5 2.5 0 1 1-2.5 2.5M3 19h7"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.5h4a1.5 1.5 0 0 1 0 3h-3"/>',
  leaf: '<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14zM5 19l8-8"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  warn: '<path d="M12 4l9 16H3zM12 10v4M12 17v.01"/>',
};

export const icon = (name, size = 24, cls = '') =>
  `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] ?? ''}</svg>`;

export const weatherIcon = (w) => (w.event === 'storm' ? 'storm' : w.frost || w.temp < 1 ? 'snow' : w.rain > 0.5 ? 'rain' : w.sun < 0.45 ? 'cloud' : 'sun');
