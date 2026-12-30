"use strict";
// Aba Regex -> Mercado: o que foi marcado nas waystones vira uma busca do trade.
const { findStat } = require("./trade");

// Numero da tela -> filtro de mapa do trade
const FILTERS = { tier: "map_tier", pack: "map_packsize", effect: "map_magic_monsters", rarity: "map_iir", monster: "map_rare_monsters", revives: "map_revives", drop: "map_bonus" };
const TYPES = ["explicit"];

function range(r) {
  const out = {};
  if (r && Number.isFinite(r.min)) out.min = r.min;
  if (r && Number.isFinite(r.max)) out.max = r.max;
  return out;
}

// Mod da aba Regex -> [{ id, sign }] no trade (um mod pode ter mais de um texto)
function statsOf(unit, index) {
  const out = new Map();
  for (const lines of unit.parts.en) {
    let hit = null;
    for (const l of lines) hit = hit || findStat(index, l, TYPES, false);
    // O trade junta num texto so os mods de duas linhas: vale se um unico mod comeca com esta linha
    if (!hit) {
      const start = `explicit|${lines[0].toLowerCase()} `;
      const more = [...index].filter(([k]) => k.startsWith(start));
      if (more.length === 1) hit = { ...more[0][1], sign: 1 };
    }
    if (!hit) return [];
    for (const id of hit.ids || [hit.id]) out.set(id, hit.sign || 1);
  }
  return [...out].map(([id, sign]) => ({ id, sign }));
}

// missing: ids dos mods que o trade nao tem
function mapQuery(ctx, spec, index) {
  const type = { category: { option: "map.waystone" } };
  // O trade so aceita uma raridade por busca
  if (spec.rarity.length === 1) type.rarity = { option: spec.rarity[0] };
  const filters = { type_filters: { filters: type } };
  const map = {};
  for (const [k, id] of Object.entries(FILTERS)) {
    const v = range(spec.num[k]);
    if (Object.keys(v).length) map[id] = v;
  }
  if (Object.keys(map).length) filters.map_filters = { filters: map };
  if (spec.corrupted) filters.misc_filters = { filters: { corrupted: { option: String(spec.corrupted === 1) } } };

  const missing = [];
  const find = (id) => {
    const u = ctx.byId.get(id);
    const list = u ? statsOf(u, index) : [];
    if (!list.length) missing.push(id);
    return list;
  };
  const filter = ({ id, sign }, min) => ({ id, value: min > 0 ? (sign < 0 ? { max: -min } : { min }) : {}, disabled: false });
  const and = { type: "and", filters: [] }, not = { type: "not", filters: [] }, groups = [];
  const wanted = Object.entries(spec.want).map(([id, min]) => find(id).map((s) => filter(s, min))).filter((l) => l.length);
  if (spec.mode === "all") {
    for (const l of wanted) l.length === 1 ? and.filters.push(l[0]) : groups.push({ type: "count", value: { min: 1 }, filters: l });
  } else if (wanted.flat().length === 1) and.filters.push(wanted[0][0]);
  else if (wanted.length) groups.push({ type: "count", value: { min: 1 }, filters: wanted.flat() });
  for (const id of spec.avoid) not.filters.push(...find(id).map((s) => filter(s, 0)));
  if (spec.delirious) {
    const hit = findStat(index, "Players in Area are 10% Delirious", ["enchant"], false);
    if (hit) (spec.delirious === 1 ? and : not).filters.push(filter({ id: hit.id, sign: 1 }, 0));
    else missing.push("delirious");
  }
  const query = { status: { option: "securable" }, filters };
  const stats = [and, ...groups, not].filter((g) => g.filters.length);
  if (stats.length) query.stats = stats;
  return { body: { query, sort: { price: "asc" } }, missing };
}

module.exports = { mapQuery, statsOf };
