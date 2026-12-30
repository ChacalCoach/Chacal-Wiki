"use strict";
// Aba Filtro: le um filtro de itens do PoE2 (o online do FilterBlade ou um .filter local),
// separa os itens por tipo e tier, e gera um filtro novo com os ajustes da pessoa no topo.
// O filtro original nunca e alterado.

const MAX_FONT = 45, MIN_FONT = 1;
const COLORS = ["Red", "Green", "Blue", "Brown", "White", "Yellow", "Cyan", "Grey", "Orange", "Pink", "Purple"];
const SHAPES = ["Circle", "Diamond", "Hexagon", "Square", "Star", "Triangle", "Cross", "Moon", "Raindrop", "Kite", "Pentagon", "UpsideDownHouse"];
// Tipos que nao entram na lista (regras da campanha, enfeites e camadas de esconder)
const SKIP_TYPE = /^(leveling|decorators|hidelayer|gold|undefined)\b/;
// Tipo da regra -> categoria da tela
function category(type) {
  if (type === "currency->essence") return "essences";
  if (type === "currency->omen") return "omens";
  if (/^currency\b/.test(type)) return "currency";
  if (/^gems\b/.test(type)) return "gems";
  if (/^uniques\b/.test(type)) return "uniques";
  if (/^(fragments|miscmapitemsextra|maplike|relics|verisium)\b/.test(type)) return "fragments";
  return "other";
}

// Equipamentos que a aba ajusta por raridade e tipo (nomes de classe do filtro)
const GEAR = ["Body Armours", "Helmets", "Gloves", "Boots", "Tower Shields", "Targes", "Crest Shields", "Bucklers", "Foci", "Quivers", "Amulets", "Rings", "Belts", "Jewels",
  "One Hand Maces", "Two Hand Maces", "Quarterstaves", "Spears", "Sceptres", "Staves", "Wands", "Bows", "Crossbows", "Talismans",
  "One Hand Swords", "Two Hand Swords", "Daggers", "Traps", "Flails", "One Hand Axes", "Two Hand Axes", "Claws"];
// Tipos que so entram se o filtro base citar: o jogo pode recusar um filtro com um tipo que ele nao conhece
const ONLY_IF_CITED = new Set(["Flails", "One Hand Axes", "Two Hand Axes", "Claws"]);
// O tipo "Shields" virou tres: os ajustes antigos passam para os tipos novos
const SHIELDS = ["Tower Shields", "Targes", "Crest Shields"];
function newKeys(name) {
  const m = /^@(gear|base):(\w+):Shields(?::(.+))?$/.exec(name);
  if (!m) return [name];
  if (m[1] === "gear") return SHIELDS.map((c) => `@gear:${m[2]}:${c}`);
  const cls = SHIELDS.find((c) => String(m[3]).includes(c.replace(/s$/, "")));
  return cls ? [`@base:${m[2]}:${cls}:${m[3]}`] : [];
}
const GEAR_RAR = [["rare", "Rare"], ["magic", "Magic"], ["normal", "Normal"]];
const WAY_TIERS = 16;
const RANK = { normal: 0, magic: 1, rare: 2, unique: 3 };
// Cor padrao do jogo quando o filtro nao muda a cor
const RAR_TEXT = { normal: [200, 200, 200, 255], magic: [136, 136, 255, 255], rare: [255, 255, 119, 255], unique: [175, 96, 37, 255] };
const BOOL = /^(Corrupted|Mirrored|Identified|Fractured|Synthesised|AnyEnchantment|HasImplicitMod|Replica|Scourged|Imbued|TransfiguredGem|ZanaMemory|SanctifiedItem|UberBlightedMap|BlightedMap|ElderMap|ShapedMap|HasCruciblePassiveTree|IsVaalUnique)$/;

const quoted = (s) => [...s.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));

// Divide o texto em regras (Show/Hide/Minimal ate a proxima)
function parseFilter(text) {
  const lines = String(text).replace(/^﻿/, "").split(/\r?\n/);
  const meta = {};
  for (const l of lines.slice(0, 20)) {
    const m = /^#(\w+):(.*)$/.exec(l.trim());
    if (m) meta[m[1]] = m[2].trim();
  }
  const blocks = [];
  let cur = null;
  for (const raw of lines) {
    const l = raw.trim();
    const head = /^(Show|Hide|Minimal)\b(.*)$/.exec(l);
    if (head) {
      const tag = head[2];
      cur = {
        show: head[1] !== "Hide",
        type: (/\$type->(\S+)/.exec(tag) || [])[1] || "",
        tier: (/\$tier->(\S+)/.exec(tag) || [])[1] || "",
        cond: [],
        act: [],
        bases: [],
      };
      blocks.push(cur);
      continue;
    }
    if (!cur || !l || l.startsWith("#")) continue;
    const body = l.replace(/\s+#.*$/, "");
    const key = body.split(/\s/)[0];
    if (/^(Set|Play|Minimap|Custom|Disable|Enable)/.test(key)) cur.act.push(body);
    else if (key === "Continue") cur.cont = true;
    else {
      cur.cond.push(body);
      if (key === "BaseType" && /^BaseType\s*(==)?\s*"/.test(body)) cur.bases.push(...quoted(body));
    }
  }
  return { name: meta.name || "", meta, blocks };
}

const rgba = (p) => {
  const n = p.slice(0, 4).map((x) => clampN(x, 0, 255));
  return n.length >= 3 ? [n[0], n[1], n[2], n.length > 3 ? n[3] : 255] : null;
};

// Acoes da regra -> estilo que a tela entende
function styleOf(act, start) {
  const s = start ? { ...start } : { font: 32, text: null, border: null, bg: null, sound: null, effect: null, icon: null, dropSound: true };
  for (const a of act) {
    const p = a.split(/\s+/);
    const k = p[0];
    if (k === "SetFontSize") s.font = clampN(p[1], MIN_FONT, MAX_FONT);
    else if (k === "SetTextColor") s.text = rgba(p.slice(1));
    else if (k === "SetBorderColor") s.border = rgba(p.slice(1));
    else if (k === "SetBackgroundColor") s.bg = rgba(p.slice(1));
    else if (k === "PlayAlertSound" || k === "PlayAlertSoundPositional") s.sound = { id: clampN(p[1], 1, 16), vol: clampN(p[2] === undefined ? 300 : p[2], 0, 300) };
    else if (k === "PlayEffect") s.effect = p[1] === "None" ? null : { color: COLORS.includes(p[1]) ? p[1] : "White", temp: p[2] === "Temp" };
    else if (k === "MinimapIcon") s.icon = clampN(p[1], -1, 2) < 0 ? null : { size: clampN(p[1], 0, 2), color: COLORS.includes(p[2]) ? p[2] : "White", shape: SHAPES.includes(p[3]) ? p[3] : "Circle" };
    else if (k === "DisableDropSound") s.dropSound = false;
    else if (k === "CustomAlertSound") s.custom = a;
  }
  return s;
}

// Estilo -> linhas do filtro (so valores conferidos)
function styleLines(s) {
  const out = [];
  const col = (c) => rgba(Array.isArray(c) ? c : []);
  out.push(`SetFontSize ${clampN(s.font, MIN_FONT, MAX_FONT)}`);
  for (const [k, v] of [["SetTextColor", s.text], ["SetBorderColor", s.border], ["SetBackgroundColor", s.bg]]) {
    const c = col(v);
    if (c) out.push(`${k} ${c.join(" ")}`);
  }
  if (s.sound) out.push(`PlayAlertSound ${clampN(s.sound.id, 1, 16)} ${clampN(s.sound.vol, 0, 300)}`);
  if (s.effect && COLORS.includes(s.effect.color)) out.push(`PlayEffect ${s.effect.color}${s.effect.temp ? " Temp" : ""}`);
  if (s.icon && COLORS.includes(s.icon.color) && SHAPES.includes(s.icon.shape)) out.push(`MinimapIcon ${clampN(s.icon.size, 0, 2)} ${s.icon.color} ${s.icon.shape}`);
  if (s.dropSound === false) out.push("DisableDropSound");
  return out;
}

// Regras que contam como "a principal" de um item: nao sao da campanha nem enfeite
const useful = (b) => b.type && !SKIP_TYPE.test(b.type) && b.tier && b.tier !== "restex";
// Condicoes que estreitam a regra (ela nao vale para o item todo)
const narrow = (b) => b.cond.some((c) => !/^(Class|BaseType|Rarity|AreaLevel\s*>)/.test(c));

// Uma condicao do filtro vale para um item "tipico" (classe, raridade, niveis)? Na duvida, nao vale.
// Valores de uma condicao (as listas de bases sao longas: le cada uma so uma vez)
const VALS = new Map();
function valsOf(rest) {
  let v = VALS.get(rest);
  if (!v) {
    v = rest.includes('"') ? quoted(rest) : rest.split(/\s+/).filter(Boolean);
    if (VALS.size > 5000) VALS.clear();
    VALS.set(rest, v);
  }
  return v;
}
function condOk(c, it) {
  const m = /^(\w+)\s*(==|!=|<=|>=|=|<|>)?\s*(.*)$/.exec(c);
  if (!m) return false;
  const [, key, op = "", rest] = m;
  const vals = valsOf(rest);
  if (!vals.length) return false;
  const cmp = (a, b) => (op === "<" ? a < b : op === "<=" ? a <= b : op === ">" ? a > b : op === ">=" ? a >= b : op === "!=" ? a !== b : a === b);
  if (key === "Class") {
    const hit = vals.some((v) => (op === "==" || op === "!=" ? it.cls === v : it.cls.includes(v)));
    return op === "!=" ? !hit : hit;
  }
  if (key === "Rarity") {
    const rs = vals.map((v) => RANK[v.toLowerCase()]).filter((x) => x !== undefined);
    const r = RANK[it.rarity];
    if (!rs.length) return false;
    if (!op || op === "=" || op === "==") return rs.includes(r);
    if (op === "!=") return !rs.includes(r);
    return cmp(r, rs[0]);
  }
  if (key === "BaseType") {
    if (!it.base) return false;
    const hit = vals.some((v) => (op === "==" || op === "!=" ? it.base === v : it.base.includes(v)));
    return op === "!=" ? !hit : hit;
  }
  if (key in it.num) {
    const v = Number(vals[0]);
    return Number.isFinite(v) && it.num[key] !== undefined && cmp(it.num[key], v);
  }
  if (BOOL.test(key) && /^(True|False)$/i.test(vals[0])) return /^False$/i.test(vals[0]);
  return false;
}

// Como o filtro mostra um item tipico: passa pelas regras na ordem, como o jogo (Continue segue adiante)
function lookOf(blocks, it) {
  let style = { ...styleOf([]), text: RAR_TEXT[it.rarity] || RAR_TEXT.normal };
  let show = true;
  for (const b of blocks) {
    if (!b.cond.every((c) => condOk(c, it))) continue;
    style = styleOf(b.act, style);
    show = b.show;
    if (!b.cont) break;
  }
  return { show, style };
}

// Itens sem nome fixo: equipamentos por raridade e tipo (e por base, se vier a lista), e waystones por tier
// bases: Map classe -> [nome da base em ingles]
const BASE_OK = /^[^"\r\n]{1,50}$/;
const same = (a, b) => a.show === b.show && JSON.stringify(a.style) === JSON.stringify(b.style);
function addGroups(parsed, items, bases) {
  // Regras que citam bases: pelo nome exato (lista ==) ou por parte do nome
  const byBase = new Map();
  const loose = [];
  for (const b of parsed.blocks) {
    const bt = b.cond.filter((c) => /^BaseType\b/.test(c));
    if (!bt.length) continue;
    if (bt.every((c) => /^BaseType\s*==/.test(c))) for (const n of b.bases) (byBase.get(n) || byBase.set(n, []).get(n)).push(b);
    else loose.push(b);
  }
  const cited = new Set(parsed.blocks.flatMap((b) => b.cond.filter((c) => /^Class\b/.test(c)).flatMap(quoted)));
  GEAR_RAR.forEach(([rk, rn], ri) =>
    GEAR.forEach((cls, ci) => {
      if (ONLY_IF_CITED.has(cls) && !cited.has(cls)) return;
      const num = { ItemLevel: 82, AreaLevel: 80, Quality: 0, Sockets: 0, UnidentifiedItemTier: 2 };
      const look = lookOf(parsed.blocks, { cls, rarity: rk, num });
      const name = `@gear:${rk}:${cls}`;
      const cond = [`Rarity ${rn}`, `Class == "${cls}"`];
      items.set(name, { name, type: "@gear", cat: "gear", tier: rk, show: look.show, style: look.style, gear: { rarity: rk, cls }, cond, ord: ri * 100 + ci, narrow: false, rarity: "", block: -1 });
      // Cada base do tipo: o visual dela no filtro (as bases que o filtro destaca ficam diferentes do tipo)
      for (const base of (bases && bases.get(cls)) || []) {
        if (!BASE_OK.test(base)) continue;
        const it = { cls, rarity: rk, base, num };
        const named = (byBase.get(base) || []).concat(loose);
        const bl = named.some((b) => b.cond.every((c) => condOk(c, it))) ? lookOf(parsed.blocks, it) : look;
        const bn = `@base:${rk}:${cls}:${base}`;
        items.set(bn, { name: bn, type: "@base", cat: "gear", tier: rk, show: bl.show, style: bl.style, gear: { rarity: rk, cls, base }, group: name, hl: !same(bl, look), cond: [...cond, `BaseType == "${base}"`], ord: 1000 + ri * 100 + ci, narrow: false, rarity: "", block: -1 });
      }
    }),
  );
  for (let n = WAY_TIERS; n >= 1; n--) {
    const look = lookOf(parsed.blocks, { cls: "Waystones", rarity: "normal", num: { WaystoneTier: n, ItemLevel: 64 + n, AreaLevel: 80, Quality: 0 } });
    const name = `@way:${n}`;
    items.set(name, { name, type: "@way", cat: "waystones", tier: "T" + n, show: look.show, style: look.style, way: n, cond: ['Class == "Waystones"', `WaystoneTier == ${n}`], ord: WAY_TIERS - n, narrow: false, rarity: "", block: -1 });
  }
}

// Itens que o filtro pode citar so pela classe (Class == "Expedition Logbook"), sem o nome:
// entram na lista com o nome vindo da lista do poe2db. O Logbook tem um item so, com o nome da classe.
const LOGBOOK = "Expedition Logbook";
const BY_CLASS = [LOGBOOK, "Pinnacle Keys"];
function addByClass(parsed, items, bases) {
  const num = { ItemLevel: 82, AreaLevel: 80, Quality: 0 };
  for (const cls of BY_CLASS) {
    for (const name of cls === LOGBOOK ? [LOGBOOK] : (bases && bases.get(cls)) || []) {
      if (items.has(name) || !BASE_OK.test(name)) continue;
      const it = { cls, rarity: "normal", base: name, num };
      const i = parsed.blocks.findIndex((b) => useful(b) && !b.cont && b.cond.some((c) => /^Class\b/.test(c)) && b.cond.every((c) => condOk(c, it)));
      if (i < 0) continue;
      const b = parsed.blocks[i];
      items.set(name, { name, type: b.type, cat: category(b.type), tier: b.tier, show: b.show, style: styleOf(b.act), narrow: false, rarity: "", block: i });
    }
  }
}

// Itens e tiers do filtro
function buildModel(parsed, bases) {
  const items = new Map();
  const tiers = new Map(); // tipo -> [{tier, show, style}]
  parsed.blocks.forEach((b, i) => {
    if (!useful(b)) return;
    if (!tiers.has(b.type)) tiers.set(b.type, []);
    const list = tiers.get(b.type);
    if (!list.some((t) => t.tier === b.tier) && (b.bases.length || !narrow(b))) list.push({ tier: b.tier, show: b.show, style: styleOf(b.act) });
    for (const name of b.bases) {
      const had = items.get(name);
      // A primeira regra ampla manda; uma regra estreita so vale se nao houver ampla
      if (had && (!had.narrow || narrow(b))) continue;
      const rarity = b.cond.find((c) => /^Rarity\b/.test(c)) || "";
      items.set(name, { name, type: b.type, cat: category(b.type), tier: b.tier, show: b.show, style: styleOf(b.act), narrow: narrow(b), rarity, block: i });
    }
  });
  addByClass(parsed, items, bases);
  // O Logbook fica sempre em Fragmentos, seja qual for a regra que o filtro usa
  if (items.has(LOGBOOK)) items.get(LOGBOOK).cat = "fragments";
  addGroups(parsed, items, bases);
  return { items, tiers };
}

const NAME_OK = /^[^"\r\n]{1,90}$/;

// Item que o filtro esconde e a pessoa quer ver: etiqueta legivel em vez da escondida
function visible(st) {
  const s = { ...st, font: Math.max(st.font || 32, 32), dropSound: true };
  const alpha = (c) => (Array.isArray(c) ? (c[3] === undefined ? 255 : c[3]) : 0);
  if (alpha(s.bg) < 200) s.bg = [0, 0, 0, 230];
  if (alpha(s.border) < 200) s.border = s.text ? [...s.text.slice(0, 3), 255] : [200, 200, 200, 255];
  return s;
}

// Ajuste salvo -> estilo final e se mostra
function resolve(model, name, ov) {
  const it = model.items.get(name);
  if (!it || !ov) return null;
  if (ov.hide) return { show: false, style: null, rarity: it.rarity, below: ov.below };
  let base = it;
  if (ov.tier && ov.tier !== it.tier) {
    const t = (model.tiers.get(it.type) || []).find((x) => x.tier === ov.tier);
    if (t) base = t;
  }
  const forced = ov.show === true && !base.show;
  const style = { ...(forced ? visible(base.style) : base.style), ...(ov.style || {}) };
  return { show: base.show || forced, style, rarity: it.rarity };
}

// Filtro novo: os ajustes primeiro (o jogo usa a primeira regra que bate), depois o original inteiro
function makeFilter(text, model, overrides, appName = "Chacal Wiki") {
  const out = [`# Filtro gerado pelo ${appName}: os ajustes ficam aqui em cima e o filtro base vem inteiro logo abaixo.`, "# Para mudar, use a aba Filtro do app (editar aqui some na proxima vez que salvar).", ""];
  let n = 0;
  // Itens com nome primeiro, depois as bases, os tipos de equipamento e as waystones
  const order = (n) => (n.startsWith("@base:") ? 1 : n.startsWith("@gear:") ? 2 : n.startsWith("@way:") ? 3 : 0);
  const list = Object.entries(overrides || {}).sort((a, b) => order(a[0]) - order(b[0]));
  for (const [name, ov] of list) {
    if (!NAME_OK.test(name)) continue;
    const r = resolve(model, name, ov);
    if (!r) continue;
    const it = model.items.get(name);
    out.push(`${r.show ? "Show" : "Hide"} # ajuste do ${appName}`);
    if (it.cond) {
      for (const c of it.cond) out.push("\t" + c);
      if (!r.show && r.below) out.push(`\tItemLevel < ${clampN(r.below, 2, 100)}`);
    } else {
      out.push(`\tBaseType == "${name}"`);
      // Base de unico: o ajuste vale so para a mesma raridade da regra original
      if (/^Rarity(\s*(==|=|<=|>=|<|>|!=))?(\s+"?\w+"?)+$/.test(r.rarity)) out.push("\t" + r.rarity);
    }
    if (r.show) for (const l of styleLines(r.style)) out.push("\t" + l);
    else out.push("\tSetFontSize 18", "\tDisableDropSound");
    out.push("");
    n++;
  }
  out.push("#".repeat(60), "");
  return { text: out.join("\n") + String(text).replace(/^﻿/, ""), count: n };
}

// Limpa o que vem da tela antes de salvar
function cleanOverrides(raw, model) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  const list = Object.entries(raw).slice(0, 2000).flatMap(([old, ov]) => newKeys(old).filter((n) => n === old || !(n in raw)).map((n) => [n, ov]));
  for (const [name, ov] of list) {
    if (!NAME_OK.test(name) || !ov || typeof ov !== "object") continue;
    if (model && !model.items.has(name)) continue;
    const o = {};
    if (ov.hide === true) o.hide = true;
    else if (ov.show === true) o.show = true;
    if (o.hide && Number.isInteger(ov.below) && ov.below >= 2 && ov.below <= 100 && /^@(gear|base):/.test(name)) o.below = ov.below;
    if (typeof ov.tier === "string" && /^[\w-]{1,40}$/.test(ov.tier)) o.tier = ov.tier;
    if (ov.style && typeof ov.style === "object") {
      const s = {};
      const st = ov.style;
      if (st.font !== undefined) s.font = clampN(st.font, MIN_FONT, MAX_FONT);
      for (const k of ["text", "border", "bg"]) if (Array.isArray(st[k])) s[k] = rgba(st[k]);
      for (const k of ["sound", "effect", "icon"]) if (st[k] === null) s[k] = null;
      if (st.sound && typeof st.sound === "object") s.sound = { id: clampN(st.sound.id, 1, 16), vol: clampN(st.sound.vol, 0, 300) };
      if (st.effect && COLORS.includes(st.effect.color)) s.effect = { color: st.effect.color, temp: !!st.effect.temp };
      if (st.icon && COLORS.includes(st.icon.color) && SHAPES.includes(st.icon.shape)) s.icon = { size: clampN(st.icon.size, 0, 2), color: st.icon.color, shape: st.icon.shape };
      if (Object.keys(s).length) o.style = s;
    }
    if (Object.keys(o).length) out[name] = o;
  }
  return out;
}

module.exports = { visible, GEAR, BY_CLASS, WAY_TIERS, lookOf, condOk, parseFilter, buildModel, styleOf, styleLines, makeFilter, resolve, cleanOverrides, category, COLORS, SHAPES };
