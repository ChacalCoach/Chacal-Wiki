"use strict";
// Dados da aba Regex: carrega as listas de mods, monta a busca e guarda as salvas.
const fs = require("fs");
const { CATEGORIES } = require("./mods");
const rx = require("./regex");
const { mapQuery } = require("./mapSearch");

const KINDS = ["waystones", "vendor", "tablets", "relics", "items"];
const SAVED_MAX = 100;
const OTHER = new Set(["Waystones", "Tábuas", "Relíquias"]);
const FLASKS = /_Flasks$|^Charms$/;
const SHIELDS = { Shields_str: "Tower_Shields", Shields_str_dex: "Targes", Shields_str_int: "Crest_Shields" };
const classId = (c) => (c.cls === "Shields" ? SHIELDS[c.id] : c.cls);

const FILES = {
  waystones: () => [...CATEGORIES.values()].filter((c) => c.cls === "Waystones"),
  tablets: () => [...CATEGORIES.values()].filter((c) => c.cls === "Tablet"),
  relics: () => [...CATEGORIES.values()].filter((c) => c.cls === "Relics"),
  vendor: () => [...CATEGORIES.values()].filter((c) => !OTHER.has(c.group) && c.cls !== "Jewels" && !FLASKS.test(c.id)),
  items: (type) => [...CATEGORIES.values()].filter((c) => c.id === type && !OTHER.has(c.group)),
};

class RegexTab {
  // getMods(id), entries(): lista do poe2db, bases: [[en, pt, atributo]], file: onde ficam as salvas
  constructor({ getMods, entries, bases, file }) {
    Object.assign(this, { getMods, entries, bases, file });
    this.ready = new Map();
  }

  // Classes de item (nome nas duas linguas e grupo da tela)
  classes() {
    const names = new Map(this.entries().map((e) => [e[0], e]));
    const out = new Map();
    for (const c of CATEGORIES.values()) {
      if (OTHER.has(c.group)) continue;
      const id = classId(c);
      const e = names.get(id);
      if (!out.has(id)) out.set(id, { id, group: c.group, en: (e && e[1]) || id.replace(/_/g, " "), pt: (e && e[2]) || id.replace(/_/g, " ") });
    }
    return [...out.values()];
  }

  async context(kind, type) {
    if (!KINDS.includes(kind)) throw new Error("Escolha um tipo de item.");
    const list = FILES[kind](type);
    if (!list.length) throw new Error("Escolha um tipo de item.");
    const files = await Promise.all(list.map((c) => this.getMods(c.id)));
    const key = kind + "|" + (kind === "items" ? type : "");
    const stamp = files.map((f) => f.savedAt).join(",");
    const had = this.ready.get(key);
    if (had && had.stamp === stamp) return had.ctx;
    const gear = kind === "vendor" || kind === "items";
    const end = kind === "tablets" ? /_Tablet$/ : /_Relic$/;
    const bases = gear ? this.bases : kind === "waystones" ? [] : this.entries().filter((e) => list.some((c) => c.id === e[0]) && end.test(e[0])).map((e) => [e[1], e[2], e[0]]);
    const ctx = rx.prepare(kind, files, { bases, classes: gear ? this.classes() : [] });
    if (this.ready.size > 8) this.ready.delete(this.ready.keys().next().value);
    this.ready.set(key, { stamp, ctx });
    return ctx;
  }

  async info(kind, type) {
    const ctx = await this.context(kind, type);
    return {
      units: rx.describe(ctx),
      classes: kind === "vendor" ? ctx.classes.filter((c) => !["Jewels", "Life_Flasks", "Mana_Flasks", "Charms"].includes(c.id)) : [],
      bases: kind === "tablets" || kind === "relics" ? ctx.bases.map((b) => ({ en: b[0], pt: b[1], id: b[2] })) : [],
      speeds: rx.SPEEDS, limit: rx.LIMIT,
    };
  }

  async build(kind, type, spec, lang) {
    const ctx = await this.context(kind, type);
    const s = { ...cleanSpec(spec), lang };
    // "So este tipo": a classe do item entra na busca
    if (kind === "items" && s.onlyType) s.classes = [classId(CATEGORIES.get(type))];
    return { ...rx.build(ctx, s), lang };
  }

  // Waystones marcadas -> busca do trade
  async market(spec, index) {
    return mapQuery(await this.context("waystones", ""), cleanSpec(spec), index);
  }

  // ---------- Salvas ----------

  list() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, "utf8"));
      return (Array.isArray(raw) ? raw : [])
        .filter((s) => s && /^[a-z0-9]{1,24}$/i.test(s.id) && KINDS.includes(s.kind) && typeof s.name === "string" && typeof s.text === "string")
        .map((s) => ({ id: s.id, name: s.name.trim().slice(0, 60) || "?", kind: s.kind, type: typeof s.type === "string" ? s.type.slice(0, 40) : "", spec: cleanSpec(s.spec), text: s.text.slice(0, 1000), lang: s.lang === "pt" ? "pt" : "en" }))
        .slice(0, SAVED_MAX);
    } catch {
      return [];
    }
  }

  write(list) {
    fs.writeFileSync(this.file + ".tmp", JSON.stringify(list));
    fs.renameSync(this.file + ".tmp", this.file);
    return list;
  }

  async save({ id, name, kind, type, spec } = {}, lang) {
    const list = this.list();
    const label = String(name || "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!label) throw new Error("Dê um nome para a busca.");
    const made = await this.build(kind, type, spec, lang);
    if (!made.text) throw new Error("Marque alguma coisa primeiro.");
    const item = { id: "", name: label, kind, type: kind === "items" ? String(type) : "", spec: cleanSpec(spec), text: made.text, lang };
    const at = list.findIndex((s) => s.id === id);
    if (at >= 0) list[at] = { ...item, id };
    else {
      if (list.length >= SAVED_MAX) throw new Error("Limite de 100 regex salvas: remova alguma antes.");
      item.id = Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
      list.unshift(item);
    }
    this.write(list);
    return { list, id: at >= 0 ? id : item.id };
  }

  remove(id) {
    return this.write(this.list().filter((s) => s.id !== id));
  }

  // Texto de uma salva no idioma em que o jogo esta agora
  async textOf(id, lang) {
    const s = this.list().find((x) => x.id === id);
    if (!s) throw new Error("Essa regex salva não existe mais.");
    if (s.lang === lang) return s.text;
    return (await this.build(s.kind, s.type, s.spec, lang)).text;
  }
}

// So passa adiante o que a montagem conhece
function cleanSpec(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const strings = (list) => (Array.isArray(list) ? list.filter((x) => typeof x === "string" && x.length <= 600).slice(0, 150) : []);
  const number = (v) => (v !== null && v !== "" && Number.isFinite(+v) ? Math.min(9999, Math.max(0, Math.floor(+v))) : null);
  const want = {};
  for (const [id, min] of Object.entries(r.want && typeof r.want === "object" ? r.want : {}).slice(0, 150)) if (id.length <= 600) want[id] = number(min) || 0;
  const num = {};
  for (const [k, v] of Object.entries(r.num && typeof r.num === "object" ? r.num : {})) {
    if (!/^[a-z]{1,12}$/.test(k) || !v) continue;
    const one = { min: number(v.min), max: number(v.max) };
    if (one.min !== null || one.max !== null) num[k] = one;
  }
  const flag = (v) => (v === 1 || v === -1 ? v : 0);
  return {
    mode: ["all", "both"].includes(r.mode) ? r.mode : "any", want, avoid: strings(r.avoid), num, rarity: strings(r.rarity), classes: strings(r.classes), bases: strings(r.bases),
    corrupted: flag(r.corrupted), delirious: flag(r.delirious), round: r.round === true, onlyType: r.onlyType === true, custom: typeof r.custom === "string" ? r.custom.slice(0, 250) : "",
  };
}

module.exports = { RegexTab, KINDS, cleanSpec };
