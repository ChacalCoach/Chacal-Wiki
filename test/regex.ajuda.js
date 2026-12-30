"use strict";
// Ajuda dos testes da aba Regex
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { RegexTab } = require("../src/regexTab");

const ROOT = path.join(__dirname, "..");
const json = (...p) => JSON.parse(fs.readFileSync(path.join(ROOT, "data", ...p), "utf8"));
const file = path.join(os.tmpdir(), `regex-teste-${process.pid}.json`);
const tab = new RegexTab({ getMods: async (id) => json("mods", id + ".json"), entries: () => json("index.json").entries, bases: json("bases.json"), file });
const make = async (kind, type, spec, lang = "en") => (await tab.build(kind, type, spec, lang)).text;

// A busca do jogo: termos separados por espaco (todos valem), aspas juntam, "!" nega, "|" e ou; linha por linha, sem ligar para maiusculas
function finds(search, item) {
  return (search.match(/"[^"]*"|\S+/g) || []).every((t) => {
    const s = t.replace(/^"|"$/g, "");
    return new RegExp(s.replace(/^!/, ""), "im").test(item) !== s.startsWith("!");
  });
}
const fill = (line, n) => line.replace(/#/g, n);

// Cada mod sozinho: acha a linha dele e nenhuma outra da mesma lista
function each(kind, type, langs = ["en", "pt"]) {
  for (const lang of langs) test(`cada opcao acha so o que promete: ${kind} ${type} ${lang}`, async () => {
    const ctx = await tab.context(kind, type);
      for (const u of ctx.units) {
        const s = await make(kind, type, { want: { [u.id]: 0 } }, lang);
        assert.ok(s, `sem busca para ${u.id} (${lang})`);
        for (const lines of u.parts[lang]) for (const n of ["5", "23", "140"]) assert.ok(lines.some((l) => finds(s, fill(l, n))), `${s} nao acha ${lines[0]}`);
        const ok = new Set([...u.parts[lang].flat(), ...(u.near ? u.near[lang] : [])].map((l) => l.toLowerCase()));
        for (const l of [...ctx.lines[lang].keys(), ...ctx.fixed[lang]]) {
          if (ok.has(l.toLowerCase())) continue;
          for (const n of ["5", "23", "140"]) assert.ok(!finds(s, fill(l, n)), `${s} (${u.id}) acha tambem: ${fill(l, n)}`);
        }
      }
  });
}

// Valor minimo: numero por numero no proprio mod, e nenhuma outra linha com esses valores.
// loose: mods em que nao ha busca segura para o valor (a tela avisa)
function eachMin(kind, type, lang, loose = []) {
  test(`valor minimo: ${kind} ${type} ${lang}`, async () => {
    const ctx = await tab.context(kind, type);
    const failed = [];
    for (const u of ctx.units.filter((x) => x.range)) {
      const r = u.range[lang];
      const min = Math.round((r.min + r.max) / 2);
      if (min <= r.min) continue;
      const out = await tab.build(kind, type, { want: { [u.id]: min } }, lang);
      if (out.missing.length) {
        failed.push(u.id);
        continue;
      }
      for (let v = r.min; v <= r.max; v++) assert.strictEqual(finds(out.text, r.text.replace("#", v).replace(/#/g, "60")), v >= min, `${out.text} com ${v} em ${r.text}`);
      const ok = new Set([...u.parts[lang].flat(), ...(u.near ? u.near[lang] : [])].map((l) => l.toLowerCase()));
      for (const l of [...ctx.lines[lang].keys(), ...ctx.fixed[lang]]) if (!ok.has(l.toLowerCase())) for (const n of [min, r.max]) assert.ok(!finds(out.text, fill(l, n)), `${out.text} (${u.id}) acha tambem: ${fill(l, n)}`);
    }
    assert.deepStrictEqual(failed.filter((x) => !loose.includes(x)), []);
  });
}
module.exports = { tab, make, finds, fill, each, eachMin, file };
