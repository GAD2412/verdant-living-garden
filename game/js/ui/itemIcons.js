// Inventory pictures drawn as SVG: a seed packet that shows the grown species, and the harvested product itself.
// Each species has one drawing on a 48x48 board; the packet frames it on paper, the produce icon uses it bare.

const petals = (n, r, w, l, fill, cx = 24, cy = 24) =>
  Array.from({ length: n }, (_, i) => `<ellipse cx="${cx}" cy="${cy - r}" rx="${w}" ry="${l}" fill="${fill}" transform="rotate(${(360 / n) * i} ${cx} ${cy})"/>`).join('');
const leaf = (x, y, rot, l, w, fill) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${l}" fill="${fill}" transform="rotate(${rot} ${x} ${y})"/>`;

const ART = {
  carrot: `${leaf(20, 10, -25, 8, 2.4, '#4f9a3a')}${leaf(24, 8, 0, 9, 2.4, '#6dbb46')}${leaf(28, 10, 25, 8, 2.4, '#4f9a3a')}<path d="M16 17Q24 13 32 17Q28 32 24 45Q20 32 16 17Z" fill="#f08a24"/><path d="M19 22h5M25 29h4M21 35h3" stroke="#c4661a" stroke-width="1.4" stroke-linecap="round"/>`,
  radish: `${leaf(18, 11, -35, 8, 3.4, '#4c9a3c')}${leaf(30, 11, 35, 8, 3.4, '#4c9a3c')}${leaf(24, 9, 0, 8, 3.4, '#6dbb46')}<circle cx="24" cy="29" r="13" fill="#df2f5a"/><path d="M22 41L24 47L26 41Z" fill="#f6efe6"/><ellipse cx="24" cy="36" rx="9" ry="5" fill="#f4e4ea" opacity=".75"/>`,
  lettuce: `<circle cx="24" cy="28" r="17" fill="#6fae3e"/>${petals(7, 9, 7, 9, '#9bd25a', 24, 28)}${petals(6, 5, 5, 6, '#c4ec86', 24, 28)}<circle cx="24" cy="28" r="3.5" fill="#e4f6b0"/>`,
  cabbage: `<circle cx="24" cy="26" r="19" fill="#4c8b5e"/><circle cx="24" cy="26" r="14" fill="#9ed2a0"/><path d="M24 12Q14 24 24 40M24 12Q34 24 24 40M14 22Q24 26 34 22" stroke="#e4f6dc" stroke-width="1.6" fill="none"/>`,
  tomato: `<circle cx="24" cy="28" r="16" fill="#e23a2a"/><ellipse cx="18" cy="21" rx="4" ry="2.4" fill="#fff" opacity=".35" transform="rotate(-30 18 21)"/>${petals(5, 6, 2.6, 6, '#3f9a3a', 24, 14)}<path d="M24 14V8" stroke="#3a7a2e" stroke-width="2.4" stroke-linecap="round"/>`,
  strawberry: `<path d="M24 45C10 36 8 22 12 18Q24 12 36 18C40 22 38 36 24 45Z" fill="#e8305c"/>${[[18,24],[26,22],[31,29],[22,31],[16,31],[25,38],[29,35]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.1" ry="1.7" fill="#ffe27a"/>`).join('')}${petals(6, 5, 3, 6, '#46a84a', 24, 14)}`,
  pumpkin: `<ellipse cx="24" cy="29" rx="19" ry="15" fill="#e8741a"/><ellipse cx="16" cy="29" rx="7" ry="15" fill="#f49a36"/><ellipse cx="32" cy="29" rx="7" ry="15" fill="#f49a36"/><ellipse cx="24" cy="29" rx="6" ry="15" fill="#fbb04e"/><path d="M24 15Q23 9 28 6" stroke="#4d7a2c" stroke-width="3.4" fill="none" stroke-linecap="round"/>`,
  pea: `<path d="M5 34Q10 12 43 14Q38 38 5 34Z" fill="#6fc24a"/>${[[14,26],[22,24],[30,22],[37,20]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="#a8e068"/>`).join('')}<path d="M43 14Q46 9 44 6" stroke="#4a9a3a" stroke-width="2" fill="none"/>`,
  sunflower: `${petals(14, 14, 3.6, 8, '#ffcf2e')}${petals(14, 11, 3, 6, '#f5a81e')}<circle cx="24" cy="24" r="9" fill="#5a3a1e"/><circle cx="24" cy="24" r="5" fill="#7a5028"/>`,
  lavender: `<path d="M16 46Q15 28 14 12M24 46V6M32 46Q33 28 34 12" stroke="#5a9a4a" stroke-width="2" fill="none"/>${[[14,12],[24,6],[34,12]].map(([x, y]) => Array.from({ length: 6 }, (_, i) => `<ellipse cx="${x + (i % 2 ? 2 : -2)}" cy="${y + i * 4.2}" rx="3.2" ry="3.6" fill="${i % 2 ? '#8a5cc4' : '#a77ce0'}"/>`).join('')).join('')}`,
  tulip: `<path d="M24 46V26" stroke="#4c9a3c" stroke-width="3"/>${leaf(16, 38, -20, 9, 3.6, '#5ab046')}${leaf(32, 38, 20, 9, 3.6, '#5ab046')}<path d="M12 12Q12 30 24 30Q36 30 36 12L30 18L24 8L18 18Z" fill="#ef6f9a"/><path d="M24 8L30 18Q24 28 18 18Z" fill="#f7a0bd"/>`,
  rose: `<path d="M24 46V30" stroke="#3f8a3a" stroke-width="3"/>${leaf(15, 38, -45, 6, 3, '#4c9a3c')}${leaf(33, 38, 45, 6, 3, '#4c9a3c')}<circle cx="24" cy="19" r="14" fill="#c62a4c"/><path d="M24 19m-9 0a9 9 0 1 1 9 9M24 19m-5 0a5 5 0 1 1 5 5" fill="none" stroke="#f08aa4" stroke-width="2.2" stroke-linecap="round"/>`,
  fern: `<path d="M24 46Q22 24 30 6" stroke="#2f7a3a" stroke-width="2.4" fill="none"/>${Array.from({ length: 8 }, (_, i) => `${leaf(24 + i * 0.7 - 4 + (i % 2 ? 7 : -7) * (1 - i / 10), 40 - i * 4.4, i % 2 ? 55 : -55, 6 - i * 0.4, 2.2, i % 2 ? '#3f9a4a' : '#56b25a')}`).join('')}`,
  apple: `<circle cx="18" cy="28" r="13" fill="#d8302a"/><circle cx="30" cy="28" r="13" fill="#e2423a"/><ellipse cx="17" cy="22" rx="3.4" ry="2.2" fill="#fff" opacity=".35"/><path d="M24 16Q24 9 27 6" stroke="#6a4a2a" stroke-width="2.4" fill="none" stroke-linecap="round"/>${leaf(31, 10, 40, 6, 3, '#4c9a3c')}`,
  moonpetal: `<ellipse cx="24" cy="36" rx="21" ry="8" fill="#2f9a9a"/>${petals(8, 11, 4.6, 11, '#a98cf0', 24, 27)}${petals(6, 7, 3.4, 8, '#d6c6ff', 24, 27)}<circle cx="24" cy="27" r="3.6" fill="#ffd45a"/>`,
  emberGourd: `<ellipse cx="24" cy="30" rx="15" ry="14" fill="#d8381e"/><ellipse cx="24" cy="30" rx="6" ry="14" fill="#ff7a2a"/><ellipse cx="24" cy="30" rx="15" ry="14" fill="none" stroke="#ffc34a" stroke-width="1.6" stroke-dasharray="3 3"/><path d="M24 16Q22 9 28 6" stroke="#4d7a2c" stroke-width="3" fill="none" stroke-linecap="round"/>`,
};
export const BAND = { carrot: '#f08a24', radish: '#df2f5a', lettuce: '#7ab648', cabbage: '#5c9a6a', tomato: '#e23a2a', strawberry: '#e8305c', pumpkin: '#e8741a', pea: '#6fc24a', sunflower: '#f2b81e', lavender: '#8a5cc4', tulip: '#ef6f9a', rose: '#c62a4c', fern: '#3f9a4a', apple: '#d8302a', moonpetal: '#8a6ce0', emberGourd: '#d8381e' };

const cache = new Map();
const uri = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

// The packet: paper card, a band in the species colour, the grown plant or fruit, and a small "seeds" strip.
export function seedPacket(id) {
  const key = `s${id}`;
  if (!cache.has(key)) cache.set(key, uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 64"><path d="M6 6h44v54H6z" fill="#fbf2d8" stroke="#8a6a3a" stroke-width="1.6"/><path d="M6 6h44v11H6z" fill="${BAND[id] ?? '#6a9a4a'}"/><path d="M10 11h36" stroke="#fff" stroke-opacity=".6" stroke-width="1.6" stroke-dasharray="2 3"/><g transform="translate(8 15) scale(.83)">${ART[id] ?? ''}</g><rect x="14" y="55" width="28" height="3" rx="1.5" fill="#8a6a3a" opacity=".35"/></svg>`));
  return cache.get(key);
}
// The harvested product itself, on a soft round shadow so the silhouette reads on the cream HUD.
export function produce(id) {
  const key = `p${id}`;
  if (!cache.has(key)) cache.set(key, uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 52"><ellipse cx="24" cy="48" rx="15" ry="3" fill="#000" opacity=".16"/><g>${ART[id] ?? ''}</g></svg>`));
  return cache.get(key);
}
