"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const lf = require("../src/lootfilter");
const { FilterStore, splitGenerated, outName } = require("../src/filterstore");

const text = (name, realm = "poe2") => `#name:${name}\n#realm:${realm}\n${"#".repeat(60)}\nShow # $type->currency $tier->s\n\tBaseType == "Mirror of Kalandra" "Divine Orb"\n\tSetFontSize 45\nShow # $type->currency $tier->d\n\tBaseType == "Scroll of Wisdom"\n\tSetFontSize 30\n`;
const A = { "Divine Orb": { hide: true }, "Scroll of Wisdom": { hide: true } };
const B = { "Mirror of Kalandra": { hide: true } };
function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "filtros-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, "jogo"), on = path.join(dir, "OnlineFilters");
  fs.mkdirSync(on, { recursive: true });
  const gen = (name, ov) => {
    const m = lf.buildModel(lf.parseFilter(text(name)), new Map());
    fs.writeFileSync(path.join(dir, outName(name)), lf.makeFilter(text(name), m, ov).text);
  };
  return { dir, on, gen, store: new FilterStore({ dir: () => dir, cache: path.join(root, "copia"), gearBases: () => new Map() }) };
}
const ids = (l) => l.map((f) => f.id + (f.saved ? "*" : "")).sort();

test("o jogo esvazia a pasta: o filtro continua na lista pela copia, igual ao original", (t) => {
  const { on, store } = setup(t);
  fs.writeFileSync(path.join(on, "abc"), text("Um"));
  fs.writeFileSync(path.join(on, "poe1"), text("Outro", "pc"));
  assert.deepEqual(ids(store.list()), ["online:abc"]);
  fs.unlinkSync(path.join(on, "abc"));
  const l = store.list();
  assert.deepEqual(ids(l), ["online:abc*"]);
  assert.equal(fs.readFileSync(l[0].file, "utf8"), text("Um"));
});

test("sem copia: recupera do filtro gerado e acha os ajustes certos de cada um", (t) => {
  const { dir, gen, store } = setup(t);
  gen("Um", A);
  gen("Dois", B);
  gen("Limpo", {});
  const before = fs.readdirSync(dir).sort();
  const l = store.list({ "online:x1": B, "online:x2": A });
  assert.deepEqual(l.map((f) => [f.name, f.id]).sort(), [["Dois", "online:x1"], ["Limpo", "online:Limpo"], ["Um", "online:x2"]]);
  for (const f of l) assert.equal(fs.readFileSync(f.file, "utf8"), text(f.name));
  assert.deepEqual(fs.readdirSync(dir).sort(), before); // nada gravado na pasta do jogo
});

test("o filtro volta: vale o do jogo, sem repetir, e os ajustes da copia passam para ele", (t) => {
  const { on, gen, store } = setup(t);
  gen("Limpo", {});
  store.list();
  fs.writeFileSync(path.join(on, "novo"), text("Limpo") + "# atualizado\n");
  const l = store.list({ "online:Limpo": A });
  assert.deepEqual(ids(l), ["online:novo"]);
  assert.deepEqual(store.twin(l[0], { "online:Limpo": A }), A);
});

test("filtro que a pessoa largou e nunca ajustou nao fica na lista; atualizacao renova a copia", (t) => {
  const { on, store } = setup(t);
  fs.writeFileSync(path.join(on, "a"), text("Um"));
  fs.writeFileSync(path.join(on, "b"), text("Dois"));
  store.list();
  fs.unlinkSync(path.join(on, "a"));
  fs.writeFileSync(path.join(on, "b"), text("Dois") + "# v2\n");
  assert.deepEqual(ids(store.list()), ["online:b"]);
  assert.deepEqual(ids(store.list({ "online:a": A })), ["online:a*", "online:b"]);
  fs.unlinkSync(path.join(on, "b"));
  assert.match(fs.readFileSync(store.list().find((f) => f.id === "online:b").file, "utf8"), /# v2/);
});

test("arquivo que nao e do app nao e aberto como gerado", () => {
  assert.equal(splitGenerated("Show\n" + "#".repeat(60) + "\nx"), null);
});
