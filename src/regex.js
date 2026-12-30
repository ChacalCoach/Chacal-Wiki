"use strict";
// Aba Regex: monta a menor busca do jogo para o que o jogador marcou.
// As linhas vem das listas de mods do app; o motor que encurta esta em rxsolve.js.
const { esc, fold, solve, factor, solveNumber } = require("./rxsolve");
const RARE_NAMES = require("../data/nomes-raros.json");
const EXTRA = require("../data/linhas-fixas.json"); // mods fixos das bases e linhas do Delirio

const LIMIT = 250; // letras que cabem na busca do jogo
const LANGS = ["en", "pt"];

// ---------- Textos fixos do item ("#" = numero) ----------

const COMMON = {
  en: ["Rarity: Normal", "Rarity: Magic", "Rarity: Rare", "Rarity: Unique", "Item Level: #", "Unidentified", "Corrupted", "Twice Corrupted", "Mirrored", "Note: ~price # exalted", "Note: ~b/o # divine"],
  pt: ["Raridade: Normal", "Raridade: Mágico", "Raridade: Raro", "Raridade: Único", "Nível do Item: #", "Sem Identificação", "Corrompido", "Corrompido Duas Vezes", "Espelhado", "Nota: ~price # exalted", "Nota: ~b/o # divine"],
};
const GEAR = {
  en: ["Quality: +#%", "Sockets: S", "Sockets: S S", "Sockets: S S S", "Requires: Level #", "Requires: Level #, # Str, # Dex, # Int", "Armour: #", "Evasion Rating: #", "Energy Shield: #", "Runic Ward: #", "Block chance: #%", "Spirit: #",
    "Physical Damage: #-#", "Elemental Damage: #-#", "Fire Damage: #-#", "Cold Damage: #-#", "Lightning Damage: #-#", "Chaos Damage: #-#", "Critical Hit Chance: #%", "Attacks per Second: #", "Reload Time: #", "Charm Slots: #", "Grants Skill: Level # "],
  pt: ["Qualidade: +#%", "Encaixes: S", "Encaixes: S S", "Encaixes: S S S", "Requer: Nível #", "Requer: Nível #, # For, # Des, # Int", "Armadura: #", "Evasão: #", "Escudo de Energia: #", "Salvaguarda Rúnica: #", "Chance de Bloqueio: #%", "Espírito: #",
    "Dano Físico: #-#", "Dano Elemental: #-#", "Dano de Fogo: #-#", "Dano de Frio: #-#", "Dano Elétrico: #-#", "Dano de Caos: #-#", "Chance de Golpe Crítico: #%", "Ataques por Segundo: #", "Tempo de Recarregamento: #", "Espaços de Patuás: #", "Concede Habilidade: Nível # "],
};
// Numeros do topo da waystone: [EN, PT, menor e maior valor possivel]
const PROPS = {
  rarity: ["Item Rarity: +#%", "Raridade de Itens: +#%", 1, 299],
  pack: ["Pack Size: +#%", "Tamanho de Grupos de Monstros: +#%", 1, 299],
  monster: ["Monster Rarity: +#%", "Raridade de Monstros: +#%", 1, 299],
  effect: ["Monster Effectiveness: +#%", "Efetividade do Monstro: +#%", 1, 299],
  drop: ["Waystone Drop Chance: +#%", "Chance de obtenção de Pedra-guia: +#%", 1, 499],
};
const REVIVES = ["Revives Available: #", "Renascimentos Disponíveis: #", 0, 6];
const TIER = ["Waystone (Tier #)", "Pedra-guia (Nível #)", 1, 16];
const USES = ["# uses remaining", "Restam # utilizações", 1, 18];
const ILVL = ["Item Level: #", "Nível do Item: #", 1, 100];
const CLVL = ["Requires: Level #", "Requer: Nível #", 1, 100];
const DELIRIOUS = ["Players in Area are #% Delirious", "Jogadores na área são #% delirantes"];

const FIXED = {
  waystones: {
    en: ["Item Class: Waystones", TIER[0], REVIVES[0], ...Object.values(PROPS).map((p) => p[0]), "Magic Monsters: +#%", "Rare Monsters: +#%", DELIRIOUS[0], "Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once."],
    pt: ["Classe do Item: Pedras-guia", TIER[1], REVIVES[1], ...Object.values(PROPS).map((p) => p[1]), "Monstros Mágicos: +#%", "Monstros Raros: +#%", DELIRIOUS[1], "Pode ser usado em um Dispositivo de Mapas, permitindo que você entre em um mapa. Pedras-guia podem ser usadas apenas uma vez."],
  },
  tablets: {
    en: ["Item Class: Tablet", USES[0], "Can be used in a personal Map Device to add modifiers to a Map."],
    pt: ["Classe do Item: Tábua", USES[1], "Pode ser usado em um Dispositivo de Mapas pessoal para adicionar modificadores a um mapa."],
  },
  relics: {
    en: ["Item Class: Relics", "Place this item on the Relic Altar at the start of the Trial of the Sekhemas"],
    pt: ["Classe do Item: Relíquias", "Coloque este item no Altar de Relíquias no início da Provação dos Sekhemas"],
  },
};
const RARITIES = { normal: 0, magic: 1, rare: 2, unique: 3 };

// ---------- Vendedor ----------

// [id, EN, PT, grupo, linha exata (EN), linhas parecidas que tanto faz achar (EN)]
const V = (id, group, en, pt, main, near) => ({ id, group, en, pt, main, near });
const lvl = (w) => new RegExp(`^\\+# to Level of all ${w}$`);
const VENDOR = [
  V("res_fire", "res", "Fire", "Fogo", /^\+#% to Fire Resistance$/, /Fire.*Resistance/),
  V("res_cold", "res", "Cold", "Frio", /^\+#% to Cold Resistance$/, /Cold.*Resistance/),
  V("res_light", "res", "Lightning", "Raio", /^\+#% to Lightning Resistance$/, /Lightning.*Resistance/),
  V("res_chaos", "res", "Chaos", "Caos", /^\+#% to Chaos Resistance$/, /Chaos.*Resistance/),
  V("move", "stat", "Movement speed", "Velocidade de movimento", /^#% increased Movement Speed$/, null),
  V("life", "stat", "Maximum life", "Vida máxima", /^\+# to maximum Life$/, /^#% increased maximum Life$/),
  V("mana", "stat", "Maximum mana", "Mana máxima", /^\+# to maximum Mana$/, /^#% increased maximum Mana$/),
  V("spirit", "stat", "Spirit", "Espírito", /^\+# to Spirit$/, /^#% increased Spirit$/),
  V("rarity", "stat", "Item rarity", "Raridade de itens", /^#% increased Rarity of Items found$/, null),
  V("str", "stat", "Strength", "Força", /^\+# to (Strength|all Attributes)$/, null),
  V("dex", "stat", "Dexterity", "Destreza", /^\+# to (Dexterity|all Attributes)$/, null),
  V("int", "stat", "Intelligence", "Inteligência", /^\+# to (Intelligence|all Attributes)$/, null),
  V("aspd", "speed", "Attack speed", "Velocidade de ataque", /^#% increased Attack Speed$/, /increased Attack Speed$/),
  V("cspd", "speed", "Cast speed", "Velocidade de conjuração", /^#% increased Cast Speed$/, /increased Cast Speed$/),
  V("d_phys", "dmg", "Physical", "Físico", /^(#% increased Physical Damage|Adds # to # Physical Damage( to Attacks)?)$/, null),
  V("d_spell", "dmg", "Spell", "Magia", /^#% increased Spell Damage$/, /Spell Damage$/),
  V("d_fire", "dmg", "Fire", "Fogo", /^(#% increased Fire Damage|Adds # to # Fire Damage( to Attacks)?|Gain #% of Damage as Extra Fire Damage)$/i, /Fire Damage/i),
  V("d_cold", "dmg", "Cold", "Frio", /^(#% increased Cold Damage|Adds # to # Cold Damage( to Attacks)?|Gain #% of Damage as Extra Cold Damage)$/i, /Cold Damage/i),
  V("d_light", "dmg", "Lightning", "Raio", /^(#% increased Lightning Damage|Adds # to # Lightning Damage( to Attacks)?|Gain #% of Damage as Extra Lightning Damage)$/i, /Lightning Damage/i),
  V("d_chaos", "dmg", "Chaos", "Caos", /^#% increased Chaos Damage$/i, /Chaos Damage/i),
  V("d_ele", "dmg", "Any elemental", "Qualquer elemental", /^(#% increased (Fire|Cold|Lightning) Damage|Adds # to # (Fire|Cold|Lightning) Damage( to Attacks)?)$/i, /(Fire|Cold|Lightning) Damage/i),
  V("lvl_any", "lvl", "Any skill", "Qualquer habilidade", /^\+# to Level of all .*Skills$/, /to Level of all /),
  V("lvl_minion", "lvl", "Minion", "Lacaios", lvl("Minion Skills"), null),
  V("lvl_melee", "lvl", "Melee", "Corpo a corpo", lvl("Melee Skills"), null),
  V("lvl_proj", "lvl", "Projectile", "Projéteis", lvl("Projectile Skills"), null),
  V("lvl_trap", "lvl", "Trap", "Armadilhas", lvl("Trap Skills"), null),
  V("lvl_spell", "lvl", "All spells", "Todas as magias", lvl("Spell Skills"), null),
  V("lvl_fire", "lvl", "Fire spells", "Magias de fogo", lvl("Fire Spell Skills"), null),
  V("lvl_cold", "lvl", "Cold spells", "Magias de frio", lvl("Cold Spell Skills"), null),
  V("lvl_light", "lvl", "Lightning spells", "Magias de raio", lvl("Lightning Spell Skills"), null),
  V("lvl_chaos", "lvl", "Chaos spells", "Magias de caos", lvl("Chaos Spell Skills"), null),
  V("lvl_phys", "lvl", "Physical spells", "Magias físicas", lvl("Physical Spell Skills"), null),
];

// ---------- Leitura das listas ----------

const VALUE = /\((-?\d+(?:\.\d+)?)–(-?\d+(?:\.\d+)?)\)|(\d+(?:\.\d+)?)/g;
// "(31–33)" -> "#", com a faixa guardada; "(-8–-6)%" -> "-#%"
function template(line) {
  const nums = [];
  const text = line.replace(VALUE, (_, a, b, c) => {
    if (c !== undefined) {
      nums.push([+c, +c]);
      return "#";
    }
    const neg = +a < 0 && +b < 0;
    nums.push([Math.abs(+a), Math.abs(+b)].sort((x, y) => x - y).concat(neg ? [true] : []));
    return neg ? "-#" : "#";
  });
  return { text, nums };
}

// Le os arquivos de mods e devolve { tiers, lines }
// lines[lang]: Map(texto -> faixas de cada numero)
function readLines(files) {
  const lines = { en: new Map(), pt: new Map() };
  const groups = [];
  const names = { en: new Set(), pt: new Set() };
  const note = (lang, line) => {
    const t = template(line);
    const had = lines[lang].get(t.text);
    if (!had) lines[lang].set(t.text, t.nums.map((n) => [...n]));
    else t.nums.forEach((n, i) => had[i] && ((had[i][0] = Math.min(had[i][0], n[0])), (had[i][1] = Math.max(had[i][1], n[1]))));
    return t.text;
  };
  for (const data of files) {
    for (const section of data.sections) {
      for (const g of section.groups) {
        const tiers = g.tiers.map((t) => {
          const pt = t.pt && t.pt.length ? t.pt : t.en; // sem traducao o jogo mostra em ingles
          (t.names || []).forEach((n) => names.en.add(n));
          (t.ptNames && t.ptNames.length ? t.ptNames : t.names || []).forEach((n) => names.pt.add(n));
          return { level: t.level, en: t.en.map((l) => note("en", l)), pt: pt.map((l) => note("pt", l)) };
        });
        groups.push({ gen: g.gen, section: section.key, title: section.title, tiers, file: data.id });
      }
    }
  }
  return { lines, groups, names };
}

const NOT_UNITS = new Set(["socketable", "bonded"]); // runas nao sao mods para procurar, mas o texto delas existe no item

const REWARD = /(Pack size|Rarity of Items|Magic and Rare Monsters|more Effectiveness|Waystones found|Monster Modifiers)/i;

// Junta as linhas em "unidades" que o jogador marca (uma por mod)
function readUnits(groups, { skipSide = false } = {}) {
  const parent = new Map();
  const find = (x) => {
    while (parent.get(x) !== x) x = parent.get(x);
    return x;
  };
  const use = groups.filter((g) => !NOT_UNITS.has(g.section));
  // Linhas de apoio das waystones ("12% more Pack size"): aparecem em varios mods e ja contam nos numeros do topo
  const firsts = new Set(use.flatMap((g) => g.tiers.map((t) => t.en[0])));
  const seenIn = new Map();
  for (const g of use) for (const t of g.tiers) t.en.forEach((l, i) => i && seenIn.set(l, (seenIn.get(l) || new Set()).add(g.tiers[0].en[0])));
  const side = (l) => skipSide && !firsts.has(l) && ((seenIn.get(l) || new Set()).size > 2 || REWARD.test(l));
  for (const g of use) {
    for (const t of g.tiers) {
      t.en.forEach((l, i) => {
        if (side(l)) return;
        if (!parent.has(l)) parent.set(l, l);
        const base = g.tiers[0].en[i];
        // A mesma linha com texto um pouco diferente em cada tier ("an additional" / "2 additional")
        if (base !== undefined && !side(base) && g.tiers.every((x) => x.en.length === g.tiers[0].en.length)) {
          if (!parent.has(base)) parent.set(base, base);
          parent.set(find(l), find(base));
        }
      });
    }
  }
  const fams = new Map(); // familia -> { tiers: Set }
  const all = use.flatMap((g) => g.tiers.map((t) => ({ g, t })));
  all.forEach(({ t }, n) => {
    for (const l of t.en) {
      if (!parent.has(l)) continue;
      const r = find(l);
      if (!fams.has(r)) fams.set(r, new Set());
      fams.get(r).add(n);
    }
  });
  // Linhas que so existem juntas sao um mod so
  const byKey = new Map();
  for (const [r, set] of fams) {
    const key = [...set].join(",");
    if (!byKey.has(key)) byKey.set(key, { roots: new Set(), tiers: [...set] });
    byKey.get(key).roots.add(r);
  }
  const units = [];
  for (const { roots, tiers } of byKey.values()) {
    const unit = { en: [], pt: [], gens: new Set(), sections: new Set(), files: new Set(), parts: { en: new Map(), pt: new Map() } };
    for (const n of tiers) {
      const { g, t } = all[n];
      unit.gens.add(g.gen);
      unit.sections.add(g.section);
      unit.files.add(g.file);
      let at = t.en.map((l, i) => (parent.has(l) && roots.has(find(l)) ? i : -1)).filter((i) => i >= 0);
      if (skipSide && at.includes(0)) at = [0]; // waystone: procura pela linha principal do mod
      const row = { en: at.map((i) => t.en[i]), pt: t.pt.length === t.en.length ? at.map((i) => t.pt[i]) : skipSide ? [t.pt[0]] : t.pt };
      for (const lang of LANGS) {
        const key = row[lang].join("\n");
        const had = unit.parts[lang].get(key);
        if (had) had.n++;
        else unit.parts[lang].set(key, { lines: row[lang], n: 1 });
      }
    }
    for (const lang of LANGS) {
      const list = [...unit.parts[lang].values()].sort((a, b) => b.n - a.n);
      unit[lang] = list[0].lines;
      unit.parts[lang] = list.map((p) => p.lines);
    }
    units.push(unit);
  }
  // Mesmo texto na tela = mesma opcao
  const out = new Map();
  for (const u of units) {
    const id = u.en.join(" | ");
    const had = out.get(id);
    if (!had) out.set(id, { id, ...u });
    else {
      u.gens.forEach((g) => had.gens.add(g));
      u.sections.forEach((s) => had.sections.add(s));
      u.files.forEach((f) => had.files.add(f));
      for (const lang of LANGS) had.parts[lang].push(...u.parts[lang]);
    }
  }
  return [...out.values()];
}

// ---------- Contexto de cada aba ----------

const words = (list) => list.map((n) => fold(n));
// Nomes de item magico ("Titan's Iron Ring of the Fox"): o prefixo tem espaco depois e o sufixo, antes
const affixLines = (set) => [...set].map((n) => (/^(of|do|da|de|dos|das) /i.test(n) ? "x " + fold(n) : fold(n) + " x"));

// As mesmas linhas parecidas em portugues, para o texto proprio das bases (as listas EN e PT nao estao na mesma ordem)
const NEAR_PT = {
  res_fire: /resistência.*fogo/, res_cold: /resistência.*frio/, res_light: /resistência.*elétrico/, res_chaos: /resistência.*caos/,
  d_fire: /dano de fogo/i, d_cold: /dano de frio/i, d_light: /dano elétrico/i, d_chaos: /dano de caos/i, d_ele: /dano (de fogo|de frio|elétrico)/i,
  lvl_any: /ao nível de todas as /,
};
// Em ingles e portugues "resistencia a dano de fogo" nao conta como dano
for (const id of ["d_fire", "d_cold", "d_light", "d_chaos", "d_ele"]) NEAR_PT[id] = new RegExp("^(?!.*resistência).*" + NEAR_PT[id].source, "i");

function rareNames(suffixes) {
  const out = [];
  for (const p of RARE_NAMES.prefixes) for (const s of suffixes) out.push(fold(p + " " + s));
  return out;
}

// files: arquivos de mods; bases: [[en, pt], ...]; classes: [{ id, en, pt }]
function prepare(kind, files, { bases = [], classes = [] } = {}) {
  // Vendedor: so os mods que nascem em itens comuns (nada de runas e mods de fim de jogo)
  if (kind === "vendor") files = files.map((f) => ({ ...f, sections: f.sections.filter((s) => s.key === "normal") }));
  const read = readLines(files);
  const gear = kind === "vendor" || kind === "items";
  const fixed = {};
  for (const lang of LANGS) {
    const i = lang === "en" ? 0 : 1;
    const cls = lang === "en" ? "Item Class: " : "Classe do Item: ";
    const extra = (EXTRA[gear ? "gear" : kind] || {})[lang] || [];
    fixed[lang] = [...COMMON[lang], ...extra.map((l) => template(l).text), ...(gear ? [...GEAR[lang], ...classes.map((c) => cls + c[lang])] : FIXED[kind][lang]), ...bases.map((b) => b[i] || b[0])];
  }
  const suffixes = [...new Set(Object.values(RARE_NAMES.suffixes).flat())];
  const ctx = {
    kind, fixed, classes, bases, lines: read.lines,
    names: {
      en: [...affixLines(read.names.en), ...(gear ? rareNames(suffixes) : kind === "relics" ? [] : words(RARE_NAMES.maps))],
      pt: affixLines(read.names.pt),
    },
    // Nas reliquias nao ha nome sorteado: 2 letras bastam
    minLoose: { en: kind === "relics" ? 2 : 3, pt: kind === "relics" ? 2 : 3 },
  };
  ctx.units = kind === "vendor" ? vendorUnits(ctx, read) : readUnits(read.groups, { skipSide: kind === "waystones" });
  if (kind === "vendor") {
    ctx.units.push(
      { id: "quality", group: "prop", en: ["Quality"], pt: ["Qualidade"], parts: { en: [[GEAR.en[0]]], pt: [[GEAR.pt[0]]] }, near: { en: [], pt: [] } },
      { id: "sockets", group: "prop", en: ["Sockets"], pt: ["Encaixes"], parts: { en: [[GEAR.en[1]], [GEAR.en[2]], [GEAR.en[3]]], pt: [[GEAR.pt[1]], [GEAR.pt[2]], [GEAR.pt[3]]] }, near: { en: [], pt: [] } }
    );
  }
  for (const u of ctx.units) u.range = rangeOf(u, ctx);
  // O maximo que nasce em bota e 35%: nao gasta letras com 40, 50...
  const move = kind === "vendor" && ctx.units.find((u) => u.id === "move");
  if (move && move.range) for (const lang of LANGS) move.range[lang].top = 39;
  ctx.byId = new Map(ctx.units.map((u) => [u.id, u]));
  return ctx;
}

function vendorUnits(ctx, read) {
  const pairs = new Map(); // EN -> Set(PT)
  for (const g of read.groups) {
    for (const t of g.tiers) t.en.forEach((l, i) => pairs.set(l, (pairs.get(l) || new Set()).add(t.pt.length === t.en.length ? t.pt[i] : l)));
  }
  return VENDOR.map((v) => {
    const pick = (re) => [...pairs].filter(([en]) => re && re.test(en));
    const main = pick(v.main);
    // Linhas proprias das bases do mesmo assunto ("+#% to Fire and Cold Resistances", "Fire Damage: #-#") tambem servem; charm nao
    const own = (lang, re) => (re ? ctx.fixed[lang].filter((l) => re.test(l) && !/^(Used|Usado) /.test(l)) : []);
    const near = pick(v.near);
    return {
      id: v.id, group: v.group, en: [v.en], pt: [v.pt],
      parts: { en: main.map(([l]) => [l]), pt: [...new Set(main.flatMap(([, p]) => [...p]))].map((l) => [l]) },
      near: { en: [...near.map(([l]) => l), ...own("en", v.near)], pt: [...near.flatMap(([, p]) => [...p]), ...own("pt", NEAR_PT[v.id])] },
    };
  }).filter((u) => u.parts.en.length);
}

// Faixa do numero que o jogador pode exigir (so quando o mod tem um texto e numeros inteiros)
function rangeOf(u, ctx) {
  const out = {};
  for (const lang of LANGS) {
    const texts = [...new Set(u.parts[lang].map((p) => p.find((l) => l.includes("#")) || ""))];
    if (texts.length !== 1 || !texts[0]) return null;
    const nums = ctx.lines[lang].get(texts[0]);
    const n = nums && nums[0];
    if (!n || n[2] || n.some((x) => typeof x === "number" && x % 1) || n[1] < 2 || n[0] === n[1]) return null;
    out[lang] = { text: texts[0], min: n[0], max: n[1] };
  }
  return out;
}

// ---------- Conferencia com numeros de verdade ----------

// Linhas proibidas com varios numeros, para nada escapar por causa de um valor
function samples(line, nums, more = []) {
  const n = line.split("#").length - 1;
  if (!n) return [fold(line)];
  const fill = (f) => {
    let i = 0;
    return fold(line.replace(/#/g, () => f(i++)));
  };
  const out = new Set();
  for (const v of ["5", "17", "24", "65", "88", "135", "208", ...more.map(String)]) out.add(fill(() => v));
  if (nums) for (const k of [0, 1]) out.add(fill((i) => (nums[i] ? nums[i][k] : 9)));
  return [...out];
}

function avoidOf(ctx, lang, keep) {
  const key = new Set([...keep].map(fold)); // a busca nao diferencia maiusculas
  const lines = [];
  for (const l of ctx.fixed[lang]) if (!key.has(fold(l))) lines.push(l);
  for (const l of ctx.lines[lang].keys()) if (!key.has(fold(l))) lines.push(l);
  return [...new Set(lines)];
}

// more: valores pedidos: outra linha com o mesmo numero nao pode passar
function tester(ctx, lang, avoid, more) {
  const nums = ctx.lines[lang];
  let list = null;
  // lines: linhas que a busca tem que achar com qualquer valor
  return (re, lines) => {
    if (lines && !lines.every((group) => group.some((l) => ["5", "17", "135"].every((v) => re.test(l.replace(/#/g, v)))))) return false;
    if (!list) list = [avoid.flatMap((l) => samples(l, nums.get(l), more)).join("\n"), ctx.names[lang].join("\n")];
    return !list.some((t) => re.test(t));
  };
}

// Busca para um grupo de unidades (qualquer uma serve). care: linhas que tanto faz achar
function oneOf(ctx, lang, items, care = [], opts = {}) {
  return memo(ctx, JSON.stringify([lang, items, care, opts]), () => findOne(ctx, lang, items, care, opts));
}
// Guarda as ultimas respostas: a tela refaz a busca a cada clique
function memo(ctx, key, make) {
  if (!ctx.memo) ctx.memo = new Map();
  if (ctx.memo.has(key)) return ctx.memo.get(key);
  const v = make();
  if (ctx.memo.size > 600) ctx.memo.delete(ctx.memo.keys().next().value);
  ctx.memo.set(key, v);
  return v;
}
function findOne(ctx, lang, items, care, opts) {
  const keep = new Set([...items.flatMap((i) => i.lines), ...care]);
  const avoid = avoidOf(ctx, lang, keep);
  const test = tester(ctx, lang, avoid);
  return solve(items.map((i) => ({ lines: [...new Set(i.lines.map(fold))] })), avoid.map(fold), {
    names: ctx.names[lang], minLoose: ctx.minLoose[lang], check: (rx, lines) => test(new RegExp(rx, "m"), lines), ...opts,
  });
}

const partsOf = (u, lang) => {
  const sets = u.parts[lang];
  // Se um tier ja e achado pelas linhas de outro, basta o menor
  return sets.filter((s, i) => !sets.some((o, j) => j !== i && o.every((l) => s.includes(l)) && (o.length < s.length || j < i))).map((lines) => ({ lines }));
};

const quote = (rx, not = false) => {
  const s = (not ? "!" : "") + rx;
  return /^!?[a-z0-9]+$/.test(s) ? s : '"' + s + '"';
};
const shortest = (list) => list.filter(Boolean).sort((a, b) => a.length - b.length)[0];
const union = (list) => {
  if (!list || !list.length) return "";
  return shortest([[...new Set(list)].join("|"), factor(list).join("|")]);
};

// Numero de uma linha fixa ("Item Level: 65" a 82). Devolve { yes, not }: "not" vai para a parte do "!"
function fixedNumber(ctx, lang, def, lo, hi) {
  const line = def[lang === "en" ? 0 : 1];
  const [min, max] = [def[2], def[3]];
  const a = Math.max(min, lo === null ? min : lo), b = Math.min(max, hi === null ? max : hi);
  if (a <= min && b >= max) return {};
  if (a > b) return null;
  return memo(ctx, JSON.stringify(["num", lang, line, a, b]), () => {
    // "Requires: Level 65, 100 Str" e a mesma linha
    const same = def === CLVL ? ctx.fixed[lang].filter((l) => l.startsWith(line)) : [line];
    const more = same.filter((l) => l !== line).map((l) => l.slice(line.length));
    const avoid = avoidOf(ctx, lang, new Set(same));
    const find = (x, y) => solveNumber(line, 0, x, y, min, max, tester(ctx, lang, avoid, [x, (x + y) >> 1, y]), { more });
    const direct = def === CLVL && a <= min ? null : find(a, b); // sem nivel exigido tambem serve
    const above = b < max ? find(b + 1, max) : "";
    const low = a > min ? find(a, max) : "";
    const split = above === null || low === null || b === max ? null : { yes: low, not: above };
    if (direct && (!split || direct.length <= (split.yes ? split.yes.length + 3 : 1) + split.not.length)) return { yes: direct };
    return split;
  });
}

// ---------- Montagem ----------

const int = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(+v) ? null : Math.max(0, Math.floor(+v)));

// spec: { lang, mode: "any"|"all"|"both", want: {id: min|0}, avoid: [id], num: {...}, rarity: [], classes: [], corrupted: 1|-1|0, delirious: 0|1|-1, round, custom }
function build(ctx, spec) {
  const lang = spec.lang === "pt" ? "pt" : "en";
  const L = lang === "en" ? 0 : 1;
  const terms = [];
  const missing = [];
  const above = []; // "nivel maior que 30" vai junto com o que nao pode ter
  const round = (v) => (spec.round && v !== null && v >= 10 ? Math.floor(v / 10) * 10 : v);
  const push = (rx, not) => {
    if (rx) terms.push(quote(rx, not));
  };
  const want = Object.entries(spec.want || {}).map(([id, min]) => ({ u: ctx.byId.get(id), min: round(int(min)) || 0 })).filter((w) => w.u);
  const avoid = (spec.avoid || []).map((id) => ctx.byId.get(id)).filter((u) => u && !want.some((w) => w.u === u));
  const care = avoid.flatMap((u) => u.parts[lang].flat()); // quem tem mod proibido ja sai pela outra parte

  // Numeros
  const num = spec.num || {};
  const defs = { tier: TIER, revives: REVIVES, uses: USES, ilvl: ILVL, clvl: CLVL, ...PROPS };
  const allowed = { waystones: ["tier", ...Object.keys(PROPS), "revives"], tablets: ["uses"], vendor: ["ilvl", "clvl"], items: ["ilvl"], relics: [] }[ctx.kind];
  for (const key of allowed) {
    const v = num[key];
    if (!v) continue;
    const lo = PROPS[key] || key === "uses" ? round(int(v.min)) : int(v.min), hi = int(v.max);
    if (lo === null && hi === null) continue;
    const rx = fixedNumber(ctx, lang, defs[key], lo, hi);
    if (!rx) missing.push(key);
    else {
      push(rx.yes);
      if (rx.not) above.push(rx.not);
    }
  }

  // Raridade e classe
  const rarity = [...new Set(spec.rarity || [])].filter((r) => r in RARITIES);
  if (rarity.length) push(union(oneOf(ctx, lang, rarity.map((r) => ({ lines: [COMMON[lang][RARITIES[r]]] })))));
  const classes = (spec.classes || []).map((id) => ctx.classes.find((c) => c.id === id)).filter(Boolean);
  if (classes.length) {
    const head = lang === "en" ? "Item Class: " : "Classe do Item: ";
    const items = classes.map((c) => ({ lines: [head + c[lang]] }));
    const free = union(oneOf(ctx, lang, items));
    const tied = ["s: ", "m: "].map((p) => (fold(head).endsWith(p) ? union(oneOf(ctx, lang, items, [], { prefix: p })) : ""));
    push(shortest([free, ...tied]));
  }

  // Tipo de tablet ou de reliquia: o nome da base
  const bases = ctx.kind === "tablets" || ctx.kind === "relics" ? (spec.bases || []).map((en) => ctx.bases.find((b) => b[0] === en)).filter(Boolean) : [];
  if (bases.length) {
    const rx = union(oneOf(ctx, lang, bases.map((b) => ({ lines: [b[L] || b[0]] }))));
    if (rx) push(rx);
    else missing.push("bases");
  }

  // O que nao pode ter: tudo numa parte so
  const not = avoid.flatMap((u) => partsOf(u, lang));
  const yes = [];
  const corrupted = { lines: [COMMON[lang][6]] }, twice = COMMON[lang][7];
  if (spec.corrupted === -1) not.push(corrupted);
  if (spec.corrupted === 1) yes.push([corrupted, [twice]]);
  if (ctx.kind === "waystones") {
    const d = { lines: [DELIRIOUS[L]] };
    if (spec.delirious === 1) yes.push([d, []]);
    if (spec.delirious === -1) not.push(d);
  }
  for (const [item, more] of yes) push(union(oneOf(ctx, lang, [item], more)));
  if (not.length || above.length) {
    const found = not.length ? oneOf(ctx, lang, not, spec.corrupted === -1 ? [twice] : []) : [];
    if (found) push(union([...found, ...above]), true);
    else missing.push("avoid");
  }

  // O que tem que ter
  const single = ({ u, min }, extra) => {
    const r = u.range && u.range[lang];
    if (!min || !r || min <= r.min) return "";
    return memo(ctx, JSON.stringify(["min", lang, u.id, min, extra]), () => {
      const near = u.near ? u.near[lang] : [];
      const top = r.top || Math.max(Math.ceil(r.max * 1.5), min);
      const keep = new Set([...u.parts[lang].flat(), ...near, ...extra]);
      const plain = oneOf(ctx, lang, partsOf(u, lang), [...extra, ...near]);
      return solveNumber(r.text, 0, min, top, Math.min(1, r.min), top, tester(ctx, lang, avoidOf(ctx, lang, keep), [min, (min + top) >> 1, r.max, top]), { hint: plain && plain.length === 1 ? plain[0] : "" });
    });
  };
  const group = (list) => {
    const nums = [], plain = [];
    for (const w of list) {
      const rx = single(w, care);
      if (rx) nums.push(rx);
      else plain.push(w.u);
      if (rx === null) missing.push("min:" + w.u.id); // sem jeito seguro de exigir o valor: acha com qualquer um
    }
    const near = plain.flatMap((u) => (u.near ? u.near[lang] : []));
    // Linhas pedidas com valor minimo nao podem passar com qualquer valor
    const found = plain.length ? oneOf(ctx, lang, plain.flatMap((u) => partsOf(u, lang)), [...care, ...near]) : [];
    if (!found) {
      missing.push("want");
      return "";
    }
    return union([...found, ...nums]);
  };
  if (want.length) {
    if (spec.mode === "all") want.forEach((w) => push(group([w])));
    else if (spec.mode === "both") {
      const pre = want.filter((w) => w.u.gens && w.u.gens.has(1)), suf = want.filter((w) => !pre.includes(w));
      if (pre.length) push(group(pre));
      if (suf.length) push(group(suf));
    } else push(group(want));
  }
  const custom = String(spec.custom || "").replace(/[\r\n]+/g, " ").trim().slice(0, LIMIT);
  const text = [...new Set(terms), custom].filter(Boolean).join(" ");
  return { text, length: text.length, limit: LIMIT, missing };
}

// O que a tela precisa para desenhar as opcoes
const describe = (ctx) =>
  ctx.units.map((u) => ({
    id: u.id, group: u.group || "", en: u.en.join(" • "), pt: u.pt.join(" • "),
    gen: u.gens ? (u.gens.has(1) ? 1 : u.gens.has(2) ? 2 : 0) : 0,
    section: u.sections ? [...u.sections][0] : "", files: u.files ? [...u.files] : [],
    min: u.range ? u.range.en.min : 0, max: u.range ? u.range.en.max : 0,
  }));

module.exports = { LIMIT, SPEEDS: [10, 15, 20, 25, 30, 35], PROPS, VENDOR, prepare, build, describe, template };
