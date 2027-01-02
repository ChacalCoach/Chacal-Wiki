"use strict";
// Busca no trade oficial do PoE2 (pathofexile.com/trade2), para itens raros, magicos e normais.
// Sem login. Respeita os limites que o site manda nos cabecalhos X-Rate-Limit.
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");

const SITE = { en: "https://www.pathofexile.com", pt: "https://br.pathofexile.com" };
const API = SITE.en + "/api/trade2";
const STATS_MS = 24 * 60 * 60 * 1000; // lista de mods do trade: renova 1 vez por dia
const SEARCH_MS = 90 * 1000; // mesma busca de novo em menos de 90 s usa a resposta guardada
const MAX_WAIT_MS = 12000; // espera ate isso para respeitar o limite; mais que isso, avisa
const SHOW = 10; // anuncios mostrados (o trade entrega 10 por pedido)
const DEFAULT_RULES = { search: [[5, 10], [15, 60], [30, 300]], fetch: [[12, 4], [16, 12], [50, 300]], exchange: [[4, 15], [9, 90], [29, 300]] };
const STATIC_MS = 24 * 60 * 60 * 1000; // lista de moedas do trade: renova 1 vez por dia
const RATES_MS = 10 * 60 * 1000; // cotacao Divine/Exalted/Chaos: renova a cada 10 min

// Tipo da aba Mods -> categoria do trade
const TRADE_CAT = {
  Wands: "weapon.wand", Sceptres: "weapon.sceptre", Spears: "weapon.spear", One_Hand_Maces: "weapon.onemace",
  One_Hand_Swords: "weapon.onesword", One_Hand_Axes: "weapon.oneaxe", Flails: "weapon.flail", Daggers: "weapon.dagger",
  Claws: "weapon.claw", Bows: "weapon.bow", Crossbows: "weapon.crossbow", Staves: "weapon.staff", Quarterstaves: "weapon.warstaff",
  Two_Hand_Maces: "weapon.twomace", Two_Hand_Swords: "weapon.twosword", Two_Hand_Axes: "weapon.twoaxe", Traps: "weapon.trap", Talismans: "weapon.talisman",
  Quivers: "armour.quiver", Foci: "armour.focus", Bucklers: "armour.buckler", Shields: "armour.shield",
  Amulets: "accessory.amulet", Rings: "accessory.ring", Belts: "accessory.belt",
  Helmets: "armour.helmet", Body_Armours: "armour.chest", Gloves: "armour.gloves", Boots: "armour.boots",
  Jewels: "jewel", Life_Flasks: "flask.life", Mana_Flasks: "flask.mana", Charms: "flask.charm",
  Waystones: "map.waystone", Tablet: "map.tablet", Relics: "sanctum.relic",
};
// Escudos: cada tipo tem a sua categoria no trade (pelo id da aba Mods)
const TRADE_CAT_ID = { Shields_str: "armour.towershield", Shields_str_dex: "armour.targe", Shields_str_int: "armour.crestshield" };
const tradeCat = (id, cls) => TRADE_CAT_ID[id] || TRADE_CAT[cls] || null;
// Armas e pecas de armadura tem mods "(Local)": valem so para o proprio item
const isLocal = (cat) => /^weapon\.|^armour\.(helmet|chest|gloves|boots|shield|towershield|targe|crestshield|buckler|focus)$/.test(cat || "");

// "[Spell|Spell Damage]" -> "Spell Damage"; "[Spell]" -> "Spell"
const plain = (s) => String(s || "").replace(/\[([^\]|]*)\|?([^\]]*)\]/g, (_, a, b) => b || a);
const NUM = /[+-]?\d+(?:[.,]\d+)?/g;
// Texto do mod sem numeros: "+23 to maximum Mana" e "# to maximum Mana" -> "# to maximum mana"
const shape = (s) => plain(s).normalize("NFC").toLowerCase().replace(NUM, "#").replace(/[+-]#/g, "#").replace(/\s+/g, " ").trim();
const numbers = (s) => (plain(s).match(NUM) || []).map((n) => parseFloat(n.replace(",", ".")));
// "reduced" e "less" sao o mesmo mod do trade com valor negativo
const FLIP = [
  [/\breduced\b/, "increased"], [/\bless\b/, "more"],
  [/\breduzid(os|as|o|a)\b/, "aumentad$1"], [/\bmenos\b/, "mais"],
];

// Lista de mods do trade -> busca por tipo + texto
function indexStats(raw) {
  if (!raw || !Array.isArray(raw.result)) throw new Error("O trade mudou o formato da lista de mods.");
  const map = new Map();
  for (const g of raw.result) {
    for (const e of g.entries || []) {
      if (!e || !e.id || !e.text) continue;
      const key = `${e.type}|${shape(e.text)}`;
      if (!map.has(key)) map.set(key, { id: e.id, text: e.text, ids: [e.id] });
      else if (!map.get(key).ids.includes(e.id)) map.get(key).ids.push(e.id); // mesmo texto, outro id
    }
  }
  // O trade repete mods: o mesmo texto com ids diferentes ("#% more Spell Damage" 3 vezes) e
  // versoes com nota no fim ("... on Kill (Jewel)"). So um deles tem anuncios, e nao da para saber qual:
  // a busca aceita qualquer um (grupo "count"). "(local)" fica de fora: e outro mod.
  for (const [key, hit] of map) {
    const m = /^(.+) \((?!local\))[^()]{1,30}\)$/.exec(key);
    const plainHit = m && map.get(m[1]);
    if (plainHit) for (const id of hit.ids) if (!plainHit.ids.includes(id)) plainHit.ids.push(id);
  }
  // Mesmo mod escrito no singular ou no plural ("+# Cooldown Use" e "+2 Cooldown Uses").
  // Se dois mods diferentes caem no mesmo texto solto, nenhum dos dois vale.
  map.loose = new Map();
  for (const [key, hit] of map) {
    const k = looseKey(key);
    const had = map.loose.get(k);
    if (had === undefined) map.loose.set(k, hit);
    else if (had && had.id !== hit.id && !had.ids.includes(hit.id)) map.loose.set(k, null);
  }
  return map;
}
// Sem o "s" do fim das palavras, e "an additional" igual a "# additional"
const looseKey = (s) => s.replace(/\ban additional\b/g, "# additional").replace(/([a-z]{2}[^\Ws])s\b/g, "$1");

// Um texto do item -> mod do trade. types = tipos aceitos, na ordem
function findStat(index, line, types, local) {
  const base = shape(line);
  const tries = [[base, 1]];
  for (const [re, to] of FLIP) if (re.test(base)) tries.push([base.replace(re, to), -1]);
  for (const [s, sign] of tries) {
    for (const type of types) {
      const hit = (local && index.get(`${type}|${s} (local)`)) || index.get(`${type}|${s}`);
      if (hit) return { ...hit, type, sign };
    }
  }
  if (index.loose) {
    for (const [s, sign] of tries) {
      for (const type of types) {
        const hit = (local && index.loose.get(looseKey(`${type}|${s} (local)`))) || index.loose.get(looseKey(`${type}|${s}`));
        if (hit) return { ...hit, type, sign };
      }
    }
  }
  return null;
}

const EXPLICIT = ["explicit", "desecrated", "fractured", "crafted"];

// Mods do item -> linhas para a busca. Tenta juntar duas linhas (mods do trade com 2 linhas)
function matchStats(item, index, cat) {
  const local = isLocal(cat);
  const out = [];
  const rollsAt = (list, k) => (list && list[k]) || [];
  // No trade, os mods da corrupcao ("+27 to Spirit" num elmo) ficam no tipo "enchant"
  const groups = [
    ...(item.enchants || []).map((e) => ({ lines: e.lines, rolls: e.rolls, types: ["enchant", "implicit"], kind: e.corruption ? "corruption" : "enchant" })),
    ...(item.implicits || []).map((lines, k) => ({ lines, rolls: rollsAt(item.implicitRolls, k), types: ["implicit"], kind: "implicit" })),
    ...(item.mods || []).map((m) => ({ lines: m.lines, rolls: m.rolls || [], tier: m.gameTier || 0, types: EXPLICIT, kind: m.gen === 1 ? "prefix" : "suffix" })),
    ...(item.uniqueMods || []).map((lines, k) => ({ lines, rolls: rollsAt(item.uniqueRolls, k), types: EXPLICIT, kind: "unique" })),
  ];
  for (const g of groups) {
    for (let i = 0; i < g.lines.length; i++) {
      const two = i + 1 < g.lines.length ? findStat(index, g.lines[i] + " " + g.lines[i + 1], g.types, local) : null;
      const hit = two || findStat(index, g.lines[i], g.types, local);
      const text = two ? g.lines[i] + " / " + g.lines[i + 1] : g.lines[i];
      const rolls = [...(g.rolls[i] || []), ...(two ? g.rolls[i + 1] || [] : [])];
      if (two) i++;
      const nums = numbers(text);
      const value = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length) * (hit ? hit.sign : 1) : null;
      const m = { text, kind: g.kind, id: hit ? hit.id : null, value: value === null ? null : Math.round(value * 100) / 100 };
      if (hit && hit.ids && hit.ids.length > 1) m.ids = hit.ids.slice(0, 8);
      if (g.tier) m.tier = g.tier;
      const r = rollInfo(rolls);
      if (r) m.roll = r;
      out.push(m);
    }
  }
  return out;
}

// Quao boa e a rolagem: "100–110" e a fracao (1 = valor maximo do tier)
function rollInfo(rolls) {
  if (!rolls.length) return null;
  const frac = Math.min(...rolls.map(([v, lo, hi]) => (hi > lo ? Math.max(0, Math.min(1, (v - lo) / (hi - lo))) : 1)));
  return { range: rolls.map(([, lo, hi]) => (lo === hi ? String(lo) : `${lo}–${hi}`)).join(" / "), frac: Math.round(frac * 100) / 100 };
}

// ---------- Base do item ----------

const DEF_KEYS = ["es", "ar", "ev"];

// Filtros de equipamento do trade alem das defesas: DPS da arma e encaixes de aumento
const WEAPON_KEYS = ["dps", "pdps", "edps"];
const SOCKETS_KEY = "rune_sockets";
const tenth = (v) => Math.round(v * 10) / 10;

// Defesas do item -> [{key, now, at20}]. O trade compara todo mundo como se tivesse 20% de qualidade,
// e no PoE2 a qualidade multiplica a defesa a parte: 345 com 0% vira 414 com 20%.
// Armas: DPS total, fisico e elemental (o trade compara o DPS do jeito que esta, sem ajustar a qualidade).
// Encaixes: quantos o item tem (base Exceptional tem a mais).
function itemDefences(item) {
  const def = item.def || {};
  const q = item.quality || 0;
  const out = DEF_KEYS.filter((k) => def[k] > 0).map((k) => ({ key: k, now: def[k], at20: q >= 20 ? def[k] : Math.round((def[k] * 120) / (100 + q)) }));
  const w = item.weapon;
  if (w && w.aps > 0) {
    const pdps = tenth(w.phys * w.aps), edps = tenth(w.ele * w.aps);
    const dps = tenth((w.phys + w.ele) * w.aps);
    if (dps > 0) out.push({ key: "dps", now: dps, at20: dps });
    if (pdps > 0 && edps > 0) out.push({ key: "pdps", now: pdps, at20: pdps }, { key: "edps", now: edps, at20: edps });
  }
  if (item.sockets > 0) out.push({ key: SOCKETS_KEY, now: item.sockets, at20: item.sockets, exact: true });
  return out;
}

// Quantos prefixos e sufixos ainda cabem (so com a copia avancada, que diz o que e cada mod)
function openAffixes(item, category) {
  if (!item.advanced || item.unidentified || !["magic", "rare"].includes(item.rarity)) return null;
  const max = item.rarity === "magic" ? 1 : /^jewel/.test(category || "") ? 2 : 3;
  const n = (gen) => (item.mods || []).filter((m) => m.gen === gen).length;
  return { prefix: Math.max(0, max - n(1)), suffix: Math.max(0, max - n(2)), max };
}

// Minimo padrao: 90% do valor do item (para "reduced", o maximo)
// Nivel de skill ("+3 to Level of all Spell Skills"): o minimo e o valor exato do item
const SKILL_LEVEL = /\bto level of (all|socketed)\b|\bao n[ií]vel de tod[ao]s\b/i;
function defaultFilter(m) {
  if (m.value === null) return {};
  if (m.value > 0 && SKILL_LEVEL.test(m.text || "")) return { min: m.value };
  const v = m.value * 0.9;
  const whole = Number.isInteger(m.value);
  if (m.value < 0) return { max: whole ? Math.ceil(v) : Math.ceil(v * 10) / 10 };
  return { min: whole ? Math.floor(v) : Math.floor(v * 10) / 10 };
}

// Escolha inicial de um mod: raros marcam tudo; unicos comecam sem mods (preco do item pelo nome)
// Encantamento de amuleto comeca desmarcado: da para trocar, e com ele quase nao sobra anuncio
const defaultChoice = (m, plan) => ({ on: !!m.id && !plan.unique && m.kind !== "enchant", ...defaultFilter(m) });

const RARITIES = ["any", "normal", "magic", "rare"];
const minOf = (v) => Math.floor(v * 0.9);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

// Escolhas iniciais da busca inteira. Magico e normal: mesma raridade e mesma base, pela defesa;
// raro: mesma raridade, pelos mods.
function planDefaults(plan) {
  const r = RARITIES.includes(plan.rarity) ? plan.rarity : "any";
  const simple = r === "magic" || r === "normal";
  const defs = {};
  for (const d of plan.defs || []) {
    // Base Exceptional: ja comeca filtrando pela quantidade de encaixes, que e o que faz ela valer mais
    const on = d.key === SOCKETS_KEY ? !!plan.exceptional : DEF_KEYS.includes(d.key) && r === "magic";
    defs[d.key] = { on, min: d.exact ? d.now : minOf(d.at20) };
  }
  return {
    rarity: plan.unique ? "any" : r,
    sameBase: !plan.unique && simple,
    defs,
    ilvl: { on: false, min: plan.ilvl || 0 },
    quality: { on: false, min: plan.quality || 0 },
    openPrefix: false,
    openSuffix: false,
    // Unico nao identificado: qual unico e (o jogo so mostra a base) e se o anuncio tambem tem que estar nao identificado
    name: plan.unid && plan.unid.options.length === 1 ? plan.unid.options[0].name : "",
    unid: !!plan.unid,
    noCorrupt: false, // a pessoa marca se quiser tirar os corrompidos
    need: 0, // quantos dos mods marcados o anuncio precisa ter (0 = todos): com menos, o preco nao e o do item
    mods: (plan.mods || []).map((m) => defaultChoice(m, plan)),
  };
}

// Escolhas da tela, conferidas, por cima das iniciais
function fullChoice(c, plan) {
  const out = planDefaults(plan);
  if (!c || typeof c !== "object") return out;
  if (RARITIES.includes(c.rarity) && !plan.unique) out.rarity = c.rarity;
  if (typeof c.sameBase === "boolean") out.sameBase = c.sameBase;
  const box = (x, into) => {
    if (!x || typeof x !== "object") return;
    into.on = x.on === true;
    if (num(x.min) !== undefined) into.min = num(x.min);
    else delete into.min;
  };
  if (c.defs && typeof c.defs === "object") for (const k of Object.keys(out.defs)) box(c.defs[k], out.defs[k]);
  box(c.ilvl, out.ilvl);
  box(c.quality, out.quality);
  out.openPrefix = c.openPrefix === true && !!(plan.open && plan.open.prefix);
  out.openSuffix = c.openSuffix === true && !!(plan.open && plan.open.suffix);
  if (plan.unid) {
    if (plan.unid.options.some((o) => o.name === c.name)) out.name = c.name;
    if (typeof c.unid === "boolean") out.unid = c.unid;
  }
  if (typeof c.noCorrupt === "boolean") out.noCorrupt = c.noCorrupt;
  if (Number.isInteger(c.need) && c.need >= 0 && c.need <= 30) out.need = c.need;
  if (Array.isArray(c.mods) && c.mods.length === out.mods.length) out.mods = c.mods.map((m) => ({ on: !!(m && m.on), min: num(m && m.min), max: num(m && m.max) }));
  return out;
}

// Busca do trade a partir do plano e das escolhas da tela
function buildQuery(plan, given) {
  const choice = given && given.defs ? given : { ...planDefaults(plan), ...(given || {}) };
  // Sempre Instant Buyout ("securable"): so anuncios que da para comprar na hora
  const q = { status: { option: "securable" }, filters: {}, stats: [{ type: "and", filters: [] }] };
  const range = (x) => {
    const v = {};
    if (Number.isFinite(x.min)) v.min = x.min;
    return v;
  };
  const misc = {};
  if (plan.unid) {
    if (choice.name) q.name = choice.name;
    else q.filters.type_filters = { filters: { rarity: { option: "unique" } } };
    q.type = plan.unid.base;
    if (choice.unid) misc.identified = { option: "false" };
  } else if (plan.unique) {
    q.name = plan.unique.name;
    if (plan.unique.base) q.type = plan.unique.base;
  } else {
    const type = { rarity: { option: choice.rarity && choice.rarity !== "any" ? choice.rarity : "nonunique" } };
    if (plan.category) type.category = { option: plan.category };
    if (choice.ilvl && choice.ilvl.on) type.ilvl = range(choice.ilvl);
    if (choice.quality && choice.quality.on) type.quality = range(choice.quality);
    q.filters.type_filters = { filters: type };
    if ((choice.sameBase || !plan.category) && plan.base) q.type = plan.base;
    const eq = {};
    for (const [k, d] of Object.entries(choice.defs || {})) if (d.on) eq[k] = range(d);
    if (Object.keys(eq).length) q.filters.equipment_filters = { filters: eq };
    if (choice.openPrefix) q.stats[0].filters.push({ id: "pseudo.pseudo_number_of_empty_prefix_mods", value: { min: 1 }, disabled: false });
    if (choice.openSuffix) q.stats[0].filters.push({ id: "pseudo.pseudo_number_of_empty_suffix_mods", value: { min: 1 }, disabled: false });
  }
  const picked = choice.mods || plan.mods.map((m) => defaultChoice(m, plan));
  // "Pelo menos N": todos os mods marcados num grupo so
  const marked = (plan.mods || []).filter((m, i) => m.id && picked[i] && picked[i].on).length;
  const some = choice.need > 0 && choice.need < marked ? { type: "count", value: { min: choice.need }, filters: [] } : null;
  if (some) q.stats.push(some);
  (plan.mods || []).forEach((m, i) => {
    const c = picked[i];
    if (!m.id || !c || !c.on) return;
    const value = {};
    if (Number.isFinite(c.min)) value.min = c.min;
    if (Number.isFinite(c.max)) value.max = c.max;
    // Mod repetido na lista do trade: vale qualquer um dos ids (grupo "count" com minimo 1)
    const ids = Array.isArray(m.ids) && m.ids.length > 1 ? m.ids : [m.id];
    if (some) some.filters.push(...ids.map((id) => ({ id, value, disabled: false })));
    else if (ids.length > 1) q.stats.push({ type: "count", value: { min: 1 }, filters: m.ids.map((id) => ({ id, value, disabled: false })) });
    else q.stats[0].filters.push({ id: m.id, value, disabled: false });
  });
  q.stats = (q.stats || []).filter((g) => g.filters.length);
  if (!q.stats.length) delete q.stats;
  if (choice.noCorrupt) misc.corrupted = { option: "false" };
  if (Object.keys(misc).length) q.filters.misc_filters = { filters: misc };
  return { query: q, sort: { price: "asc" } };
}

// Codigo de viagem ao hideout (vem so com login): tres partes base64url separadas por ponto
const HIDEOUT_TOKEN = /^[A-Za-z0-9_-]{4,2000}\.[A-Za-z0-9_-]{4,4000}\.[A-Za-z0-9_-]{4,2000}$/;
const CONTINUE_TOKEN = /^[A-Za-z0-9_.-]{1,6000}$/;
// Validade do codigo (segundos desde 1970), lida do proprio codigo; 0 se nao der para ler
function tokenExp(t) {
  try {
    const exp = JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString("utf8")).exp;
    return Number.isFinite(+exp) ? +exp : 0;
  } catch {
    return 0;
  }
}

// Lista de itens do trade -> [[base, [nomes dos unicos]]]
function indexUniques(raw) {
  if (!raw || !Array.isArray(raw.result)) throw new Error("O trade mudou o formato da lista de itens.");
  const by = new Map();
  for (const g of raw.result)
    for (const e of g.entries || []) {
      if (!e || !e.flags || !e.flags.unique || !e.name || !e.type || e.name === "INCOMPLETE") continue;
      const names = by.get(e.type) || [];
      if (!names.includes(e.name)) names.push(e.name);
      by.set(e.type, names);
    }
  return [...by];
}

// Anuncio do trade -> so o que a tela mostra
function slimListing(r) {
  const l = (r && r.listing) || {};
  const it = (r && r.item) || {};
  const p = l.price && Number.isFinite(+l.price.amount) && l.price.currency ? { amount: +l.price.amount, currency: String(l.price.currency) } : null;
  const mods = (list) => (Array.isArray(list) ? list.map((m) => plain(typeof m === "string" ? m : m && m.description)).filter(Boolean) : []);
  return {
    id: String(r && r.id),
    price: p,
    name: [it.name, it.typeLine].filter(Boolean).join(" "),
    ilvl: +it.ilvl || 0,
    corrupted: it.corrupted === true,
    unidentified: it.identified === false,
    indexed: Date.parse(l.indexed) || 0,
    online: !!(l.account && l.account.online),
    mods: [...mods(it.enchantMods), ...mods(it.implicitMods), ...mods(it.explicitMods), ...mods(it.desecratedMods), ...mods(it.fracturedMods)].slice(0, 12),
    // tier de cada mod ("P1", "S3"), na mesma ordem dos mods; "" quando o trade nao diz
    tiers: [...tiers(it.enchantMods), ...tiers(it.implicitMods), ...tiers(it.explicitMods), ...tiers(it.desecratedMods), ...tiers(it.fracturedMods)].slice(0, 12),
    rarity: ["normal", "magic", "rare", "unique"].includes(String(it.rarity || "").toLowerCase()) ? String(it.rarity).toLowerCase() : "",
    // defesas como o trade compara (20% de qualidade)
    def: Object.fromEntries([
      ...[...DEF_KEYS, ...WEAPON_KEYS].map((k) => [k, tenth(+(it.extended && it.extended[k]) || 0)]),
      [SOCKETS_KEY, Array.isArray(it.sockets) ? it.sockets.length : 0],
    ].filter(([, v]) => v > 0)),
    // viagem ao hideout do vendedor (so com login no site)
    hideout: typeof l.hideout_token === "string" && HIDEOUT_TOKEN.test(l.hideout_token) ? l.hideout_token : "",
    exp: typeof l.hideout_token === "string" && HIDEOUT_TOKEN.test(l.hideout_token) ? tokenExp(l.hideout_token) : 0,
  };
}

function tiers(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((m) => plain(typeof m === "string" ? m : m && m.description))
    .map((m) => {
      const t = m && Array.isArray(m.mods) && m.mods[0] && m.mods[0].tier;
      return typeof t === "string" && /^[PS]\d{1,2}$/.test(t) ? t : "";
    });
}

// Lista de moedas do trade -> [{id, text, image, group}] (sem separadores)
function indexStatic(raw) {
  if (!raw || !Array.isArray(raw.result)) throw new Error("O trade mudou o formato da lista de moedas.");
  const out = [];
  for (const g of raw.result) {
    for (const e of g.entries || []) {
      if (!e || typeof e.id !== "string" || e.id === "sep" || !/^[a-z0-9-]{1,80}$/.test(e.id) || !e.text) continue;
      const image = typeof e.image === "string" && /^\/gen\/image\/[^?#\s]+\.png$/.test(e.image) ? "https://web.poecdn.com" + e.image : "";
      out.push({ id: e.id, text: String(e.text), image, group: String(g.id || "") });
    }
  }
  return out;
}

// Oferta da troca de moedas -> preco de 1 unidade na moeda paga
function slimOffers(r) {
  const l = (r && r.listing) || {};
  const acc = l.account || {};
  const online = acc.online || null;
  return (Array.isArray(l.offers) ? l.offers : [])
    .map((o) => {
      const pay = +(o && o.exchange && o.exchange.amount);
      const get = +(o && o.item && o.item.amount);
      const stock = +(o && o.item && o.item.stock);
      if (!(pay > 0) || !(get > 0)) return null;
      return {
        id: String((r && r.id) || ""),
        pay, get, unit: pay / get,
        payCur: String(o.exchange.currency || ""),
        getCur: String(o.item.currency || ""),
        stock: Number.isFinite(stock) ? stock : 0,
        seller: String(acc.lastCharacterName || "").slice(0, 40),
        online: !!online,
        afk: !!(online && online.status === "afk"),
        indexed: Date.parse(l.indexed) || 0,
      };
    })
    .filter(Boolean);
}

// Preco tipico: ignora ofertas muito abaixo do resto (iscas) e tira a mediana das 5 mais baratas
function typical(offers) {
  const units = (offers || []).map((o) => o.unit).filter((u) => u > 0).sort((a, b) => a - b);
  if (!units.length) return null;
  const mid = units[Math.floor(units.length / 2)];
  const ok = units.filter((u) => u >= mid * 0.5).slice(0, 5);
  return ok[Math.floor((ok.length - 1) / 2)];
}

// "5:10:60,15:60:300" -> [[5,10],[15,60]]
const parseRules = (h) =>
  String(h || "")
    .split(",")
    .map((r) => r.split(":").map(Number))
    .filter((r) => r.length >= 2 && r[0] > 0 && r[1] > 0)
    .map(([hits, period]) => [hits, period]);

class Trade {
  constructor({ cacheDir, fetchImpl = fetch, now = Date.now, userAgent, sleep, cookie }) {
    this.dir = cacheDir;
    this.fetch = fetchImpl;
    this.now = now;
    this.ua = userAgent;
    this.sleep = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    // Login do site (cookie POESESSID da janela de login do app); "" sem login
    this.cookie = cookie || (async () => "");
    this.rules = { search: DEFAULT_RULES.search, fetch: DEFAULT_RULES.fetch, exchange: DEFAULT_RULES.exchange, data: [[10, 10]], whisper: [[3, 10]] };
    this.history = { search: [], fetch: [], exchange: [], data: [], whisper: [] };
    this.blockedUntil = { search: 0, fetch: 0, exchange: 0, data: 0, whisper: 0 };
    this.queue = Promise.resolve();
    this.stats = new Map();
    this.searches = new Map();
    this.statics = null;
    this.uniques = null;
    this.rateCache = new Map();
  }

  // Quanto falta para poder pedir de novo, sem passar dos limites do site
  waitFor(policy) {
    const t = this.now();
    let wait = Math.max(0, this.blockedUntil[policy] - t);
    const hist = this.history[policy];
    for (const [hits, period] of this.rules[policy]) {
      const inside = hist.filter((x) => x > t - period * 1000);
      if (inside.length >= hits) wait = Math.max(wait, inside[inside.length - hits] + period * 1000 - t + 50);
    }
    return wait;
  }

  request(policy, url, init = {}) {
    const job = this.queue.then(async () => {
      const wait = this.waitFor(policy);
      if (wait > MAX_WAIT_MS) throw new Error(`Muitas buscas seguidas no trade. Espere ${Math.ceil(wait / 1000)} s e tente de novo.`);
      if (wait > 0) await this.sleep(wait);
      this.history[policy].push(this.now());
      this.history[policy] = this.history[policy].slice(-100);
      const { auth, travel, ...rest } = init;
      const headers = { "User-Agent": this.ua, Accept: "application/json", ...(rest.headers || {}) };
      if (auth) {
        const ck = await this.cookie();
        if (ck) headers.Cookie = ck;
      }
      let res;
      try {
        res = await this.fetch(url, { ...rest, headers, signal: AbortSignal.timeout(15000) });
      } catch {
        throw new Error("Sem conexão com o trade oficial.");
      }
      const h = (k) => (res.headers && res.headers.get ? res.headers.get(k) : null);
      const rules = parseRules(h("x-rate-limit-ip"));
      if (rules.length) this.rules[policy] = rules.map(([hits, period]) => [Math.max(1, hits - 1), period]); // folga de 1
      // O site diz quantos pedidos ja contou: se chegou no limite, para ate a janela passar
      const state = parseRules(h("x-rate-limit-ip-state"));
      state.forEach(([used], i) => {
        const r = rules[i];
        if (r && used >= r[0]) this.blockedUntil[policy] = Math.max(this.blockedUntil[policy], this.now() + r[1] * 1000);
      });
      if (res.status === 429) {
        const s = parseInt(h("retry-after"), 10) || 60;
        this.blockedUntil[policy] = this.now() + s * 1000;
        throw new Error(`O trade pediu uma pausa de ${s} s.`);
      }
      if (travel && (res.status === 401 || res.status === 403)) {
        const e = new Error("O site não aceitou o seu login. Entre na conta de novo pela engrenagem.");
        e.login = true;
        throw e;
      }
      if (res.status === 403) throw new Error("O trade recusou o pedido (erro 403).");
      if (!res.ok) {
        let msg = "";
        try {
          const j = await res.json();
          msg = j && j.error && j.error.message ? ` ${j.error.message}` : "";
        } catch {}
        if (/too complex/i.test(msg)) throw new Error("O trade não aceita tantos mods numa busca. Tire alguns ou entre na sua conta pela engrenagem (aumenta o limite).");
        throw new Error(`O trade respondeu com erro ${res.status}.${msg}`);
      }
      try {
        return await res.json();
      } catch {
        throw new Error("O trade mandou uma resposta estranha.");
      }
    });
    this.queue = job.catch(() => {});
    return job;
  }

  async readJson(file) {
    try {
      return JSON.parse(await fsp.readFile(file, "utf8"));
    } catch {
      return null;
    }
  }

  async writeJson(file, data) {
    await fsp.mkdir(this.dir, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(data));
    await fsp.rename(tmp, file);
  }

  // Lista de mods do trade no idioma do jogo (os codigos sao os mesmos em EN e PT)
  async statIndex(lang = "en") {
    lang = lang === "pt" ? "pt" : "en";
    const mem = this.stats.get(lang);
    if (mem && this.now() - mem.savedAt < STATS_MS) return mem.index;
    const file = path.join(this.dir, `mods_${lang}.json`);
    const saved = mem || (await this.readJson(file));
    if (saved && this.now() - saved.savedAt < STATS_MS) {
      const index = saved.index || indexStats(saved.raw);
      this.stats.set(lang, { savedAt: saved.savedAt, index });
      return index;
    }
    try {
      const raw = await this.request("data", `${SITE[lang]}/api/trade2/data/stats`);
      const index = indexStats(raw);
      const slimRaw = { result: raw.result.map((g) => ({ entries: (g.entries || []).map((e) => ({ id: e.id, text: e.text, type: e.type })) })) };
      await this.writeJson(file, { savedAt: this.now(), raw: slimRaw });
      this.stats.set(lang, { savedAt: this.now(), index });
      return index;
    } catch (e) {
      if (saved) {
        const index = saved.index || indexStats(saved.raw);
        this.stats.set(lang, { savedAt: saved.savedAt, index });
        return index;
      }
      throw e;
    }
  }

  // Busca + os 10 mais baratos. list = false: so cria a busca (um pedido a menos), para abrir no site
  async search(league, body, list = true) {
    const logged = !!(await this.cookie());
    const key = (logged ? "L|" : "") + (list ? "" : "id|") + league + "|" + JSON.stringify(body);
    const old = this.searches.get(key);
    if (old && this.now() - old.at < SEARCH_MS) return old.result;
    const s = await this.request("search", `${API}/search/poe2/${encodeURIComponent(league)}`, {
      method: "POST",
      auth: logged,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!s || typeof s.id !== "string" || !Array.isArray(s.result)) throw new Error("O trade mudou o formato da busca.");
    let listings = [];
    const ids = s.result.slice(0, SHOW).filter((x) => /^[a-z0-9]+$/i.test(x));
    if (list && ids.length) {
      const f = await this.request("fetch", `${API}/fetch/${ids.join(",")}?query=${encodeURIComponent(s.id)}&realm=poe2`, { auth: logged });
      listings = (f && Array.isArray(f.result) ? f.result : []).filter(Boolean).map(slimListing);
    }
    const result = { id: s.id, total: Number.isFinite(+s.total) ? +s.total : s.result.length, listings, at: this.now() };
    this.searches.set(key, { at: this.now(), result });
    if (this.searches.size > 50) this.searches.delete(this.searches.keys().next().value);
    return result;
  }

  // Lista de moedas do trade (nome em ingles -> codigo da troca de moedas)
  async staticIndex() {
    if (this.statics && this.now() - this.statics.savedAt < STATIC_MS) return this.statics.map;
    const file = path.join(this.dir, "moedas_trade.json");
    const saved = this.statics || (await this.readJson(file));
    const build = (s) => ({ savedAt: s.savedAt, list: s.list, map: new Map(s.list.map((e) => [e.text, e])) });
    if (saved && Array.isArray(saved.list) && this.now() - saved.savedAt < STATIC_MS) return (this.statics = build(saved)).map;
    try {
      const raw = await this.request("data", `${API}/data/static`);
      const list = indexStatic(raw);
      await this.writeJson(file, { savedAt: this.now(), list });
      return (this.statics = build({ savedAt: this.now(), list })).map;
    } catch (e) {
      if (saved && Array.isArray(saved.list)) return (this.statics = build(saved)).map;
      throw e;
    }
  }

  // Base em ingles -> nomes dos unicos que existem nela (lista oficial do trade, renovada 1 vez por dia)
  async uniqueIndex() {
    if (this.uniques && this.now() - this.uniques.savedAt < STATIC_MS) return this.uniques.map;
    const file = path.join(this.dir, "unicos_trade.json");
    const saved = this.uniques || (await this.readJson(file));
    const ok = saved && Array.isArray(saved.list);
    const build = (s) => ({ savedAt: s.savedAt, list: s.list, map: new Map(s.list) });
    if (ok && this.now() - saved.savedAt < STATIC_MS) return (this.uniques = build(saved)).map;
    try {
      const list = indexUniques(await this.request("data", `${API}/data/items`));
      await this.writeJson(file, { savedAt: this.now(), list });
      return (this.uniques = build({ savedAt: this.now(), list })).map;
    } catch (e) {
      if (ok) return (this.uniques = build(saved)).map;
      throw e;
    }
  }

  // Troca de moedas, so Instant Buyout: quem vende "want" e aceita "have". Mais baratos primeiro.
  async exchange(league, want, have) {
    const body = { query: { status: { option: "securable" }, have: [have], want: [want] }, sort: { have: "asc" }, engine: "new" };
    const key = "X|" + league + "|" + JSON.stringify(body);
    const old = this.searches.get(key);
    if (old && this.now() - old.at < SEARCH_MS) return old.result;
    const r = await this.request("exchange", `${API}/exchange/poe2/${encodeURIComponent(league)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r || typeof r.id !== "string" || !r.result || typeof r.result !== "object") throw new Error("O trade mudou o formato da troca de moedas.");
    const offers = Object.values(r.result).flatMap(slimOffers).filter((o) => o.payCur === have && o.getCur === want);
    offers.sort((a, b) => a.unit - b.unit);
    const result = { id: r.id, total: Number.isFinite(+r.total) ? +r.total : offers.length, offers, at: this.now() };
    this.searches.set(key, { at: this.now(), result });
    if (this.searches.size > 50) this.searches.delete(this.searches.keys().next().value);
    return result;
  }

  // Cotacao da liga pelo proprio trade: quantas Exalted (ou Chaos) custa 1 Divine
  async rate(league, coin) {
    const key = league + "|" + coin;
    const c = this.rateCache.get(key);
    if (c && this.now() - c.at < RATES_MS) return c.value;
    try {
      const value = typical((await this.exchange(league, "divine", coin)).offers);
      if (value) this.rateCache.set(key, { at: this.now(), value });
      return value || (c ? c.value : null);
    } catch (e) {
      if (c) return c.value;
      throw e;
    }
  }

  // Ir ao hideout do vendedor: o mesmo pedido do botao "Travel to Hideout" do site (um clique = uma viagem)
  // Resposta: {ok: true} ou {demand: codigo} quando o item esta muito procurado (o site pergunta se vai mesmo assim)
  async travel(token, cont) {
    if (typeof token !== "string" || !HIDEOUT_TOKEN.test(token)) throw new Error("Anúncio sem viagem ao hideout.");
    if (cont != null && (typeof cont !== "string" || !CONTINUE_TOKEN.test(cont))) throw new Error("Anúncio sem viagem ao hideout.");
    if (!(await this.cookie())) {
      const e = new Error("Entre na conta do Path of Exile pela engrenagem para ir ao hideout.");
      e.login = true;
      throw e;
    }
    const r = await this.request("whisper", `${API}/whisper`, {
      method: "POST",
      auth: true,
      travel: true,
      headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
      body: JSON.stringify({ token, ...(cont ? { continue: cont } : {}) }),
    });
    if (r && r.success) return { ok: true };
    if (r && typeof r.continue === "string" && CONTINUE_TOKEN.test(r.continue)) return { demand: r.continue };
    if (r && r.error) throw new Error(`O trade respondeu: ${String(r.error.message || r.error).slice(0, 200)}`);
    throw new Error("O trade mandou uma resposta estranha.");
  }
}

// Endereco da busca no site, para abrir no navegador
function tradeUrl(lang, league, id) {
  if (!/^[A-Za-z0-9_-]{1,4000}$/.test(String(id || "")) || !league) return null;
  return `${SITE[lang === "pt" ? "pt" : "en"]}/trade2/search/poe2/${encodeURIComponent(league)}/${id}`;
}

// Pagina da troca de moedas no site
function exchangeUrl(lang, league, id) {
  if (!/^[A-Za-z0-9_-]{1,4000}$/.test(String(id || "")) || !league) return null;
  return `${SITE[lang === "pt" ? "pt" : "en"]}/trade2/exchange/poe2/${encodeURIComponent(league)}/${id}`;
}

// Preco de um anuncio em Divine, pela cotacao da liga (id da moeda -> valor em Divine)
function toDivine(price, values) {
  if (!price || !values) return null;
  const v = price.currency === "divine" ? 1 : values.get(price.currency);
  return Number.isFinite(v) && v > 0 ? price.amount * v : null;
}

module.exports = {
  tradeCat, itemDefences, openAffixes, planDefaults, fullChoice, rollInfo, Trade, TRADE_CAT, isLocal, shape, numbers, indexStats, findStat, matchStats, defaultFilter, defaultChoice, buildQuery, slimListing, tokenExp, parseRules, tradeUrl, exchangeUrl, toDivine, indexStatic, indexUniques, slimOffers, typical, SITE, SHOW };
