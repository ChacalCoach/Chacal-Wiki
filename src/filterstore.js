"use strict";
// Lista dos filtros do PoE2 e copia guardada dos online. O jogo pode esvaziar a pasta OnlineFilters
// ao abrir; sem a copia, o filtro da pessoa sumiria da aba. Nada e apagado nem gravado na pasta do jogo.
const fs = require("fs");
const path = require("path");
const lootfilter = require("./lootfilter");

const OUT_PREFIX = "Chacal - ";
const FILE_OK = /^[^\\/:*?"<>|\r\n]{1,120}$/;
const outName = (name) => OUT_PREFIX + (String(name).replace(/[^\w ()+-]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) || "Filtro") + ".filter";
const SEP = "\n" + "#".repeat(60) + "\n";

// Cabecalho do filtro: {name} se for de PoE2, senao null
function headOf(text, file) {
  const head = text.slice(0, 2000);
  if (!/#realm:poe2/i.test(head)) return null;
  const m = /^#name:(.*)$/m.exec(head);
  return { name: (m ? m[1].trim() : file).slice(0, 80) };
}
// Filtro gerado pelo app -> {base: filtro original inteiro, blocks: blocos dos ajustes}
function splitGenerated(text) {
  const t = String(text).replace(/^\uFEFF/, "");
  const at = t.indexOf(SEP);
  if (!t.startsWith("# Filtro gerado pelo ") || at < 0) return null;
  return { base: t.slice(at + SEP.length), blocks: t.slice(0, at).split("\n\n").map((b) => b.trim()).filter((b) => /^(Show|Hide)\b/.test(b)) };
}

class FilterStore {
  // dir(): pasta do jogo; cache: pasta das copias; gearBases(): bases por tipo (para comparar os ajustes)
  constructor({ dir, cache, gearBases }) {
    Object.assign(this, { dir, cache, gearBases });
  }
  read(folder, online) {
    const out = [];
    let files = [];
    try {
      files = fs.readdirSync(folder);
    } catch {}
    for (const f of files) {
      if (!FILE_OK.test(f) || f.endsWith(".tmp")) continue;
      try {
        const file = path.join(folder, f);
        const h = headOf(fs.readFileSync(file, "utf8"), f);
        if (h) out.push({ id: "online:" + f, name: h.name, online, file });
      } catch {}
    }
    return out;
  }
  // Copia para a pasta do app, com a mesma data. Uma falha aqui nunca atrapalha a lista.
  keep(name, data, when) {
    try {
      fs.mkdirSync(this.cache, { recursive: true });
      const to = path.join(this.cache, name);
      fs.writeFileSync(to + ".tmp", data);
      fs.utimesSync(to + ".tmp", when, when);
      fs.renameSync(to + ".tmp", to);
      return true;
    } catch {
      return false;
    }
  }
  keepOnline(list) {
    for (const f of list) {
      try {
        const a = fs.statSync(f.file);
        const name = path.basename(f.file);
        let b = null;
        try {
          b = fs.statSync(path.join(this.cache, name));
        } catch {}
        if (!b || b.size !== a.size || Math.abs(b.mtimeMs - a.mtimeMs) > 2000) this.keep(name, fs.readFileSync(f.file), a.mtime);
      } catch {}
    }
  }
  // De qual filtro e um arquivo gerado: o que tem os mesmos ajustes salvos
  match(gen, byBase, taken) {
    let best = "", top = 0;
    if (!gen.blocks.length) return best;
    const have = new Set(gen.blocks);
    const model = lootfilter.buildModel(lootfilter.parseFilter(gen.base), this.gearBases());
    for (const [id, ov] of Object.entries(byBase)) {
      if (taken.has(id)) continue;
      const mine = splitGenerated(lootfilter.makeFilter(gen.base, model, lootfilter.cleanOverrides(ov, model)).text).blocks;
      const score = mine.filter((b) => have.has(b)).length / Math.max(mine.length, have.size);
      if (score > top) (top = score), (best = id);
    }
    return top >= 0.5 ? best : "";
  }
  list(byBase = {}) {
    const dir = this.dir();
    const online = this.read(path.join(dir, "OnlineFilters"), true);
    this.keepOnline(online);
    let files = [];
    try {
      files = fs.readdirSync(dir).filter((f) => /\.filter$/i.test(f) && FILE_OK.test(f));
    } catch {}
    const local = files.filter((f) => !f.startsWith(OUT_PREFIX)).map((f) => ({ id: "local:" + f, name: f.replace(/\.filter$/i, "").slice(0, 80), online: false, file: path.join(dir, f) }));
    const now = [...online, ...local];
    let saved = this.read(this.cache, true);

    // Filtros gerados sem o original em lugar nenhum: o original esta inteiro dentro deles
    const made = files.filter((f) => f.startsWith(OUT_PREFIX));
    const known = new Set([...now, ...saved].map((f) => outName(f.name).toLowerCase()));
    const taken = new Set([...now, ...saved].map((f) => f.id));
    let found = false;
    for (const f of made) {
      if (known.has(f.toLowerCase())) continue;
      try {
        const file = path.join(dir, f);
        const gen = splitGenerated(fs.readFileSync(file, "utf8"));
        const h = gen && headOf(gen.base, "");
        if (!h || outName(h.name).toLowerCase() !== f.toLowerCase()) continue;
        const id = this.match(gen, byBase, taken) || "online:" + f.slice(OUT_PREFIX.length).replace(/\.filter$/i, "");
        if (!id.startsWith("online:") || taken.has(id)) continue;
        if (this.keep(id.slice(7), gen.base, fs.statSync(file).mtime)) taken.add(id), (found = true);
      } catch {}
    }
    if (found) saved = this.read(this.cache, true);

    const ids = new Set(now.map((f) => f.id));
    const names = new Set(now.map((f) => f.name.toLowerCase()));
    const gens = new Set(made.map((f) => f.toLowerCase()));
    return now.concat(
      saved
        .filter((f) => !ids.has(f.id) && !names.has(f.name.toLowerCase()))
        // Com a pasta do jogo cheia, um filtro que saiu de la so continua se a pessoa mexeu nele
        .filter((f) => !online.length || Object.keys(byBase[f.id] || {}).length || gens.has(outName(f.name).toLowerCase()))
        .map((f) => ({ ...f, saved: true })),
    );
  }
  // O filtro voltou com outro codigo: os ajustes feitos na copia de mesmo nome valem para ele
  twin(info, byBase) {
    const t = this.read(this.cache, true).find((f) => f.id !== info.id && f.name.toLowerCase() === info.name.toLowerCase() && Object.keys(byBase[f.id] || {}).length);
    return t ? byBase[t.id] : null;
  }
}

module.exports = { FilterStore, splitGenerated, outName, OUT_PREFIX, FILE_OK };
