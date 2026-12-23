"use strict";
// Mods de cada tipo de item (bloco ModsView das paginas do poe2db, so PoE2).
const { parseHtml, toLines, tidy, numbers } = require("./text");

const MODS_VERSION = 2;

// ---------- Tipos de item ----------

const ATTR = {
  str: ["Str", "For"], dex: ["Dex", "Des"], int: ["Int", "Int"],
  str_dex: ["Str/Dex", "For/Des"], str_int: ["Str/Int", "For/Int"], dex_int: ["Dex/Int", "Des/Int"], str_dex_int: ["Str/Dex/Int", "For/Des/Int"],
};
const TWO = ["str", "dex", "int", "str_dex", "str_int", "dex_int"];
const WAYSTONES = { low: "1–5", mid: "6–10", top: "11+" };

// Cada tipo de escudo tem uma pagina propria no poe2db
const SHIELD_PAGE = { str: "Tower_Shields", str_dex: "Targes", str_int: "Crest_Shields" };

const plainIds = (ids) => ids.map((id) => ({ id, cls: id }));
const byAttr = (cls, attrs) => attrs.map((attr) => ({ id: `${cls}_${attr}`, cls, attr }));
const inClass = (cls, ids) => ids.map((id) => ({ id, cls }));

const GROUPS = [
  ["Armas de uma mão", plainIds(["Wands", "Sceptres", "Spears", "One_Hand_Maces", "One_Hand_Swords", "One_Hand_Axes", "Flails", "Daggers", "Claws"])],
  ["Armas de duas mãos", plainIds(["Bows", "Crossbows", "Staves", "Quarterstaves", "Two_Hand_Maces", "Two_Hand_Swords", "Two_Hand_Axes", "Talismans", "Traps"])],
  ["Mão secundária", [...plainIds(["Quivers", "Foci", "Bucklers"]), ...byAttr("Shields", ["str", "str_dex", "str_int"]).map((c) => ({ ...c, page: SHIELD_PAGE[c.attr] }))]],
  ["Acessórios", plainIds(["Amulets", "Rings", "Belts"])],
  ["Elmos", byAttr("Helmets", TWO)],
  ["Peitorais", byAttr("Body_Armours", [...TWO, "str_dex_int"])],
  ["Luvas", byAttr("Gloves", TWO)],
  ["Botas", byAttr("Boots", TWO)],
  ["Joias", inClass("Jewels", ["Ruby", "Emerald", "Sapphire", "Diamond", "Time-Lost_Ruby", "Time-Lost_Emerald", "Time-Lost_Sapphire", "Time-Lost_Diamond"])],
  ["Frascos e patuás", plainIds(["Life_Flasks", "Mana_Flasks", "Charms"])],
  ["Waystones", Object.keys(WAYSTONES).map((t) => ({ id: `Waystones_${t}_tier`, cls: "Waystones", tier: t }))],
  ["Tábuas", inClass("Tablet", ["Breach", "Expedition", "Delirium", "Ritual", "Irradiated", "Overseer", "Abyss", "Temple"].map((x) => x + "_Tablet"))],
  ["Relíquias", inClass("Relics", ["Urn", "Amphora", "Vase", "Seal", "Coffer", "Tapestry", "Incense"].map((x) => x + "_Relic"))],
];
const CATEGORIES = new Map(GROUPS.flatMap(([group, list]) => list.map((c) => [c.id, { ...c, group }])));

// Nomes em ingles e portugues, tirados da lista de busca
function categoryList(entries) {
  const names = new Map(entries.map((e) => [e[0], [e[1], e[2]]]));
  const name = (id) => names.get(id) || [id.replace(/_/g, " "), id.replace(/_/g, " ")];
  return [...CATEGORIES.values()].map((c) => {
    if (c.tier) return { id: c.id, group: c.group, en: `Waystones (Tier ${WAYSTONES[c.tier]})`, pt: `Pedras-guia (Nível ${WAYSTONES[c.tier]})` };
    const [en, pt] = name(c.attr ? c.cls : c.id);
    return { id: c.id, group: c.group, en: c.attr ? `${en} (${ATTR[c.attr][0]})` : en, pt: c.attr ? `${pt} (${ATTR[c.attr][1]})` : pt };
  });
}

// ---------- Leitura da pagina ----------

// Listas do PoE2, na ordem das abas. As do PoE1 (Delve, Shaper, Elder...) nunca entram.
const SECTIONS = {
  normal: "Normais",
  desecrated: "Profanados",
  bloodmark: "Marcas de Sangue",
  essence: "Essência",
  perfect_essence: "Essência perfeita e ligas",
  corrupted: "Corrompidos",
  corruption_upgrade: "Orbe do Sacrifício",
  liquid: "Emoções líquidas",
  breach_otherworldly: "Otherworldly",
  breach_caster: "Árvore da Gênese: conjurador",
  breach_minion: "Árvore da Gênese: lacaio",
  destruction: "Thrud's Might",
  marksman: "Kolr's Hunt",
  decay: "Katla's Gloom",
  chronomancy: "Uhtred's Sidereus",
  soul: "Medved's Tending",
  berserking: "Vorana's Carnage",
  socketable: "Runas e encaixes",
  bonded: "Mods vinculados",
};

// Listas do PoE1 que o site tambem cita (vazias no PoE2) e partes que nao sao listas de mods
const NEVER = new Set(["shaper", "elder", "crusader", "redeemer", "hunter", "warlord", "delve", "incursion", "veiled", "master", "bestiary", "warbands", "sentinel",
  "infamous", "haunted", "enchant", "graft_corrupted", "searing", "eater", "synthesis", "synthesis_corrupted", "scourgeup", "scourgedown", "misc", "opt", "gen", "config", "baseitem"]);

// Junta as listas de encaixes (runas, soul cores, idolos...), que o site separa por tipo.
// Lista nova que o app ainda nao conhece entra no fim, com o nome que o site da.
function sectionLists(view) {
  const lists = new Map(Object.keys(SECTIONS).map((k) => [k, Array.isArray(view[k]) ? view[k] : []]));
  for (const [key, all] of Object.entries(view)) {
    if (lists.has(key) || NEVER.has(key) || !Array.isArray(all) || !all.some((m) => m && m.str)) continue;
    if (all.every((m) => m && m.type === "socketable")) lists.set("socketable", [...lists.get("socketable"), ...all]);
    else if (/^[\w-]{1,40}$/.test(key)) lists.set(key, all);
  }
  return lists;
}
const listTitle = (view, key) => {
  const c = view.config && view.config[key];
  return text(c && c.title).join(" ").slice(0, 60) || key.replace(/_/g, " ");
};

// Recorta o objeto passado para "new ModsView({...})"
function extractView(html) {
  const mark = "new ModsView(";
  const start = html.indexOf(mark) + mark.length;
  if (start < mark.length) return null;
  let depth = 0;
  let quoted = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try {
        return JSON.parse(html.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

const NO_LINKS = new Map();
const text = (html) => toLines(parseHtml(String(html || "")), NO_LINKS);

// Nomes em portugues podem mudar com o genero do item: <if:MS>{Mortal}<elif:MP>{Mortais}
function nameForms(html) {
  const raw = String(html || "");
  if (/<(el)?if:/.test(raw)) return [...new Set([...raw.matchAll(/\{([^{}]*)\}/g)].map((m) => tidy(m[1])).filter(Boolean))];
  const name = text(raw).join(" ");
  return name ? [name] : [];
}

function readMods(html, id) {
  const view = extractView(html);
  const jewel = (CATEGORIES.get(id) || {}).cls === "Jewels";
  if (!view || !Array.isArray(view.normal) || !view.normal.length) return null;
  const sections = {};
  const titles = {};
  for (const [key, all] of sectionLists(view)) {
    const list = [];
    if (!SECTIONS[key]) titles[key] = listTitle(view, key);
    const seen = new Map();
    for (const m of all) {
      // O codigo do mod muda entre EN e PT. Os dados tecnicos e a ordem nao mudam;
      // o tamanho da lista entra junto para nada se deslocar se uma delas mudar.
      const href = /href="([^"]+)"/.exec(String(m.Name || ""));
      const same = [all.length, m.Level, m.ModGenerationTypeID, m.ModFamilyList, m.spawn_no, m.fossil_no, m.DropChance, href ? href[1] : ""].join("|");
      seen.set(same, (seen.get(same) || 0) + 1);
      // O site repete os mods de joia em tabuas, reliquias e Traps
      if (!jewel && /^CorruptionUpgradeJewel/.test(String(m.Name || ""))) continue;
      const lines = text(m.str).map((l) => l.replace(/\u3164/g, "").trim()).filter(Boolean); // o PT traz um espaco invisivel
      const names = nameForms(m.Name);
      if (!lines.length || names.includes("TBD")) continue; // sem texto nao da para mostrar
      const gen = +m.ModGenerationTypeID;
      const internal = key === "corrupted" || key === "corruption_upgrade"; // ai o nome e so um codigo
      list.push({
        id: same + "#" + seen.get(same),
        gen: gen === 1 || gen === 2 ? gen : 0,
        family: (m.ModFamilyList || []).join(","),
        level: +m.Level || 1,
        weight: +m.DropChance || 0,
        names: internal ? [] : names,
        tags: (m.mod_no || []).flatMap((t) => text(t)).filter((t) => !/^[a-z]+(_[a-z]+)+$/.test(t)), // sem codigos internos
        lines,
        removes: m.Removes === true,
      });
    }
    if (list.length) sections[key] = list;
  }
  // Nomes das listas novas: fora da contagem de secoes
  Object.defineProperty(sections, "titles", { value: titles });
  return sections;
}

// ---------- Texto comparavel ----------

const VALUE = /\((-?\d+(?:\.\d+)?)–(-?\d+(?:\.\d+)?)\)|(\d+(?:\.\d+)?)/g;
const shapeLine = (line) => line.toLowerCase().replace(/\u3164/g, "").replace(VALUE, "#").replace(/[-+]#/g, "#").replace(/\s+/g, " ").trim();
const shape = (lines) => lines.map(shapeLine).join("|");
// Intervalo de cada numero da linha: "(5–8)" -> [5, 8] e "3" -> [3, 3]
const ranges = (line) =>
  [...line.matchAll(VALUE)].map((m) => (m[3] !== undefined ? [+m[3], +m[3]] : [Math.abs(+m[1]), Math.abs(+m[2])].sort((a, b) => a - b)));

// ---------- EN + PT, agrupado em tiers ----------

function mergeMods(us, pt) {
  const out = [];
  for (const key of new Set([...Object.keys(SECTIONS), ...Object.keys(us)])) {
    if (!us[key]) continue;
    const en = (us.titles && us.titles[key]) || "";
    const title = SECTIONS[key] || (pt && pt.titles && pt.titles[key]) || en || key;
    const inPt = new Map(((pt && pt[key]) || []).map((p) => [p.id, p]));
    const groups = new Map();
    for (const m of us[key]) {
      // O portugues so vale se for o mesmo mod, com os mesmos numeros
      const found = inPt.get(m.id);
      const p = found && numbers(found.lines) === numbers(m.lines) ? found : null;
      // So a familia mistura mods diferentes: o texto tambem precisa ser igual
      const k = `${m.gen}|${m.family}|${shape(m.lines)}`;
      if (!groups.has(k)) groups.set(k, { gen: m.gen, tags: m.tags, tiers: [] });
      groups.get(k).tiers.push({ names: m.names, level: m.level, weight: m.weight, en: m.lines, pt: p ? p.lines : null, ptNames: p ? p.names : [], removes: m.removes });
    }
    const top = (t) => ranges(t.en.join(" ")).reduce((sum, r) => sum + r[0] + r[1], 0);
    for (const g of groups.values()) g.tiers.sort((a, b) => b.level - a.level || top(b) - top(a)); // T1 = melhor
    out.push({ key, title, ...(en ? { en } : {}), groups: [...groups.values()] });
  }
  return out;
}

module.exports = { MODS_VERSION, CATEGORIES, categoryList, extractView, readMods, mergeMods, shapeLine, ranges };
