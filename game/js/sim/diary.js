// Garden diary: one compact snapshot per day of every bed that holds a plant or got care, taken at the end of the daily tick.
// It records what really happened (state, weather, care) so the journal can show the same bed across days. Presentation only reads it.

export function recordDay(state, weather) {
  const beds = {};
  for (const [k, t] of Object.entries(state.tiles)) {
    const pl = state.plants[k], care = state.care?.[k];
    if (!pl && !care) continue;
    beds[k] = { sp: pl?.sp ?? null, p: pl ? Math.round(pl.p * 100) / 100 : 0, h: pl ? Math.round(pl.health * 100) / 100 : 0, m: Math.round(t.m * 100) / 100, d: Math.round((t.d ?? 0) * 100) / 100, care: care ?? [] };
  }
  (state.diary ??= []).push({ day: state.day, label: weather.label, temp: Math.round(weather.temp), rain: weather.rain, beds });
  state.care = {};
}

// Days on which bed `tile` held a plant (or was cared for), oldest first.
export const bedHistory = (state, tile) => (state.diary ?? []).filter((e) => e.beds[tile]).map((e) => ({ day: e.day, label: e.label, temp: e.temp, rain: e.rain, ...e.beds[tile] }));
