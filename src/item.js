"use strict";
// Le o texto que o PoE2 copia de um item (jogo em ingles ou portugues),
// descobre o tipo dele e acha os mods dele na lista do poe2db.
const { CATEGORIES, shapeLine, ranges } = require("./mods");

const WORDS = {
  en: {
    cls: "Item Class: ", rarity: "Rarity: ", level: "Item Level: ", quality: "Quality: ", stack: "Stack Size: ", unidentified: /^Unidentified/, corrupted: /^(Twice )?Corrupted$/,
    cannotUse: /^You cannot use this item/, prefix: "Prefix Modifier", suffix: "Suffix Modifier", implicit: "Implicit Modifier", unique: "Unique Modifier", enchant: "Enhancement", corruption: /Corruption (Enhancement|Implicit)/,
    defences: { str: "Armour: ", dex: "Evasion Rating: ", int: "Energy Shield: " },
    sockets: "Sockets: ", exceptional: /^Exceptional /,
    weapon: { phys: "Physical Damage: ", ele: "Elemental Damage: ", fire: "Fire Damage: ", cold: "Cold Damage: ", light: "Lightning Damage: ", aps: "Attacks per Second: " },
    rarities: { Normal: "normal", Magic: "magic", Rare: "rare", Unique: "unique", Currency: "currency", Gem: "gem" },
  },
  pt: {
    cls: "Classe do Item: ", rarity: "Raridade: ", level: "Nível do Item: ", quality: "Qualidade: ", stack: "Tamanho da Pilha: ", unidentified: /^Sem Identificação/, corrupted: /^Corrompido( Duas Vezes)?$/,
    cannotUse: /^Você não pode usar este item/, prefix: "Modificador de Prefixo", suffix: "Modificador de Sufixo", implicit: "Modificador Implícito", unique: "Modificador Único", enchant: "Melhoria", corruption: /Melhoria de Corrupção|Implícito Corrompido/,
    defences: { str: "Armadura: ", dex: "Evasão: ", int: "Escudo de Energia: " },
    sockets: "Encaixes: ", exceptional: / Excepcional$/,
    weapon: { phys: "Dano Físico: ", ele: "Dano Elemental: ", fire: "Dano de Fogo: ", cold: "Dano de Frio: ", light: "Dano Elétrico: ", aps: "Ataques por Segundo: " },
    rarities: { Normal: "normal", Mágico: "magic", Raro: "rare", Único: "unique", Moeda: "currency", Gema: "gem" },
  },
};
const SPLIT = /^-{4,}$/;
// Linha de encantamento sem cabecalho: "Allocates Cooked (enchant)"
const ENCHANT_LINE = /\((enchant|encantamento|encantado|melhoria)\)$/i;

// "1,234" ou "1.234" -> 1234 (numeros inteiros do item, como defesa e dano)
const whole = (s) => parseInt(String(s || "").replace(/(\d)[.,](?=\d{3}\b)/g, "$1"), 10) || 0;
// "44-101 (augmented), 10-263 (lightning)" -> media somada: (44+101)/2 + (10+263)/2
const avgDamage = (s) => [...String(s || "").replace(/(\d)[.,](?=\d{3}\b)/g, "$1").matchAll(/(\d+)\s*[-–]\s*(\d+)/g)].reduce((t, m) => t + (+m[1] + +m[2]) / 2, 0);
// "2.27" ou "2,27" -> 2.27
const decimal = (s) => {
  const m = /\d+(?:[.,]\d+)?/.exec(String(s || ""));
  return m ? +m[0].replace(",", ".") : 0;
};

const isItem = (text) => typeof text === "string" && text.length < 20000 && Object.values(WORDS).some((w) => text.trimStart().startsWith(w.cls));

// "Adds 1(1-4) to 50(46-66)" -> [[1,1,4],[50,46,66]]: valor e faixa do tier (copia avancada)
const rollsOf = (line) =>
  [...line.matchAll(/([-+]?\d[\d.]*)\(([-+]?\d[\d.]*)[-–—]([-+]?\d[\d.]*)\)/g)].map((m) => {
    const [v, a, b] = [+m[1], +m[2], +m[3]].map(Math.abs);
    return [v, Math.min(a, b), Math.max(a, b)];
  });

// "48(50-46)% reduced (desecrated)" -> "48% reduced"
const cleanLine = (line) =>
  line
    .replace(/(\d)\([-+]?\d[\d.]*(?:[-–—][-+]?\d[\d.]*)?\)/g, "$1")
    .replace(/ [—–] (Unscalable Value|Valor não escalável)$/i, "")
    .replace(/( \([\p{L} ]+\))+$/u, "")
    .replace(/—/g, "–")
    .trim();

function parseItem(text) {
  if (!isItem(text)) return null;
  const lang = text.trimStart().startsWith(WORDS.en.cls) ? "en" : "pt";
  const w = WORDS[lang];
  const sections = [[]];
  for (const raw of text.trim().split(/\r?\n/)) {
    const line = raw.trim();
    if (SPLIT.test(line)) sections.push([]);
    else if (line) sections[sections.length - 1].push(line);
  }
  const value = (key) => {
    const line = sections.flat().find((l) => l.startsWith(key));
    return line === undefined ? "" : line.slice(key.length).trim();
  };
  let names = sections[0].filter((l) => !l.startsWith(w.cls) && !l.startsWith(w.rarity));
  if (names.some((l) => w.cannotUse.test(l))) {
    names = names.filter((l) => !w.cannotUse.test(l));
    if (!names.length) names = sections[1] || [];
  }
  const lines = sections.flat();
  const item = {
    lang,
    cls: value(w.cls),
    rarity: w.rarities[value(w.rarity)] || "other",
    name: names[0] || "",
    // "Exceptional Lumbering Talisman" -> "Lumbering Talisman" (o trade e a lista de bases nao tem a palavra)
    base: (names[names.length - 1] || "").replace(w.exceptional, ""),
    level: parseInt(value(w.level), 10) || 0,
    stack: parseInt(value(w.stack).replace(/[.,\s]/g, ""), 10) || 1, // "1.234/40" -> 1234
    corrupted: lines.some((l) => w.corrupted.test(l)),
    unidentified: lines.some((l) => w.unidentified.test(l)),
    defences: Object.keys(w.defences).filter((k) => whole(value(w.defences[k])) > 0).join("_"),
    quality: parseInt(value(w.quality), 10) || 0, // "+20% (augmented)" -> 20
    // Armadura, Evasao e Escudo de Energia como aparecem no item
    def: { ar: whole(value(w.defences.str)), ev: whole(value(w.defences.dex)), es: whole(value(w.defences.int)) },
    // Encaixes de aumento ("Sockets: S S S" -> 3) e base Exceptional (tem encaixes a mais)
    sockets: value(w.sockets).split(/\s+/).filter(Boolean).length,
    exceptional: names.some((l) => w.exceptional.test(l)),
    // Arma: dano medio (fisico e elemental) e ataques por segundo, como aparecem no item
    weapon: (() => {
      const aps = decimal(value(w.weapon.aps));
      if (!aps) return null;
      const ele = value(w.weapon.ele) ? avgDamage(value(w.weapon.ele)) : avgDamage(value(w.weapon.fire)) + avgDamage(value(w.weapon.cold)) + avgDamage(value(w.weapon.light));
      return { phys: avgDamage(value(w.weapon.phys)), ele, aps };
    })(),
    advanced: false,
    mods: [],
    implicits: [], // linhas de cada implicito (usadas na busca do trade)
    uniqueMods: [], // linhas de cada mod de item unico (usadas na busca do trade)
    implicitRolls: [], // faixas de cada linha (mesma ordem de implicits)
    uniqueRolls: [], // faixas de cada linha (mesma ordem de uniqueMods)
    enchants: [], // { lines, rolls, corruption }: mods que vieram da corrupcao e encantamentos (uncao do amuleto)
  };
  for (const section of sections.slice(1)) {
    let mod = null;
    let note = false; // explicacao entre parenteses, que pode ocupar varias linhas
    for (const line of section) {
      if (line.startsWith("{")) {
        mod = null;
        const head = line.slice(1).split("—")[0];
        const gen = head.includes(w.prefix) ? 1 : head.includes(w.suffix) ? 2 : 0;
        const corruption = w.corruption.test(head);
        if (!gen && (corruption || head.includes(w.enchant))) {
          mod = { lines: [], rolls: [], corruption };
          item.enchants.push(mod);
          continue;
        }
        if (!gen && head.includes(w.implicit)) {
          mod = { lines: [], rolls: [] };
          item.implicits.push(mod.lines);
          item.implicitRolls.push(mod.rolls);
          continue;
        }
        if (!gen && head.includes(w.unique)) {
          mod = { lines: [], rolls: [] };
          item.uniqueMods.push(mod.lines);
          item.uniqueRolls.push(mod.rolls);
          continue;
        }
        if (!gen) continue;
        item.advanced = true;
        const name = /"([^"]*)"/.exec(head);
        const tier = /\((?:Tier|Nível): (\d+)\)/.exec(head);
        mod = { gen, name: name ? name[1] : "", gameTier: tier ? +tier[1] : 0, lines: [], rolls: [] };
        item.mods.push(mod);
        continue;
      }
      if (!mod) {
        if (ENCHANT_LINE.test(line)) item.enchants.push({ lines: [cleanLine(line)], rolls: [rollsOf(line)], corruption: false });
        continue;
      }
      if (note || line.startsWith("(")) {
        // "(5-8)% ..." e valor; "(texto explicando)" e explicacao
        if (note || /^\(\D/.test(line)) {
          note = !line.endsWith(")");
          continue;
        }
      }
      mod.lines.push(cleanLine(line));
      mod.rolls.push(rollsOf(line));
    }
  }
  return item;
}

// ---------- Tipo do item ----------

const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/precursor /g, "").trim();

// entries = lista de busca; bases = [[nome EN, nome PT, atributo], ...]
function findCategory(item, entries, bases) {
  const wanted = norm(item.cls);
  const names = new Map(entries.map((e) => [e[0], [e[1], e[2]]]));
  const classes = new Set([...CATEGORIES.values()].map((c) => c.cls));
  const alias = { Tablet: ["Tablet", "Tablets"], Waystones: ["Waystones", "Waystone"], Shields: ["Shields", "Tower_Shields", "Targes", "Crest_Shields"] };
  const cls = [...classes].find((c) => {
    const ids = alias[c] || [c];
    return ids.some((id) => [id.replace(/_/g, " "), ...(names.get(id) || [])].some((n) => norm(n) === wanted));
  });
  if (!cls) return null;
  const list = [...CATEGORIES.values()].filter((c) => c.cls === cls);
  // Escudos: a classe do item ja diz o tipo (Tower Shields, Targes, Crest Shields)
  if (cls === "Shields") {
    const own = list.find((c) => c.page && [c.page.replace(/_/g, " "), ...(names.get(c.page) || [])].some((n) => norm(n) === wanted));
    if (own) return own.id;
  }
  if (list.length === 1 && list[0].id === cls) return cls;
  const title = norm(`${item.name} ${item.base}`);
  if (cls === "Waystones") {
    const tier = /\((?:tier|nivel) (\d+)\)/.exec(title);
    return tier ? `Waystones_${+tier[1] <= 5 ? "low" : +tier[1] <= 10 ? "mid" : "top"}_tier` : null;
  }
  if (list[0].attr) {
    const base = norm(item.base);
    const has = (n) => ` ${base} `.includes(` ${norm(n)} `);
    let best = null;
    for (const b of bases) {
      const n = has(b[0]) ? b[0] : has(b[1]) ? b[1] : "";
      if (n && (!best || n.length > best.n.length)) best = { n, attr: b[2] };
    }
    // Base nova, fora da tabela: usa as defesas do item
    const attr = best ? best.attr : item.defences;
    const found = list.find((c) => c.attr === attr);
    return found ? found.id : null;
  }
  // Joias, tabuas e reliquias: o nome da base diz o tipo ("Time-Lost Ruby" antes de "Ruby")
  let best = null;
  for (const c of list) {
    for (const n of names.get(c.id) || [c.id.replace(/_/g, " ")]) {
      if (title.includes(norm(n)) && (!best || n.length > best.n.length)) best = { n, id: c.id };
    }
  }
  return best ? best.id : null;
}

// ---------- Mods que ja estao no item ----------

function scoreTier(mod, tier, lang) {
  const lines = lang === "pt" ? tier.pt : tier.en;
  if (!lines) return 0;
  const named = !!mod.name && (lang === "pt" ? tier.ptNames : tier.names).includes(mod.name);
  const left = lines.map((l) => [shapeLine(l), ranges(l)]);
  const total = left.length;
  let inRange = true;
  for (const line of mod.lines) {
    const i = left.findIndex(([s]) => s === shapeLine(line));
    if (i < 0) return 0;
    const [, want] = left.splice(i, 1)[0];
    const got = ranges(line);
    if (got.some(([v], k) => !want[k] || v < want[k][0] || v > want[k][1])) inRange = false;
  }
  // Waystones: o poe2db mostra linhas extras que o item nao traz; so vale com o mesmo nome
  if (left.length && !named) return 0;
  if (!named && !inRange) return 0;
  return (named ? 4 : 0) + (inRange ? 2 : 0) + (mod.lines.length === total ? 1 : 0);
}

// Devolve, para cada mod do item, onde ele esta: lista, grupo e tier (ou null)
function matchMods(item, sections) {
  return item.mods.map((mod) => {
    let best = null;
    if (mod.lines.length) {
      for (const s of sections) {
        s.groups.forEach((g, group) => {
          if (g.gen !== mod.gen) return;
          g.tiers.forEach((t, tier) => {
            const score = scoreTier(mod, t, item.lang);
            if (score && (!best || score > best.score)) best = { section: s.key, group, tier, score };
          });
        });
      }
    }
    return { gen: mod.gen, name: mod.name, lines: mod.lines, at: best ? { section: best.section, group: best.group, tier: best.tier } : null };
  });
}

module.exports = { isItem, parseItem, findCategory, matchMods };
