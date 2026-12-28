"use strict";
// Correcoes da 0.9.21
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const X = require("../src/trade");
const lf = require("../src/lootfilter");
const { parseItem, findCategory } = require("../src/item");
const { Wiki } = require("../src/wiki");
const { PARSER_VERSION } = require("../src/parser");
const data = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", f), "utf8"));

const mods = (n) => Array.from({ length: n }, (_, i) => ({ id: "explicit.s" + i, text: "m" + i, value: 10 }));
const plan = (n, more) => ({ category: "accessory.ring", base: "Iron Ring", rarity: "rare", defs: [], corrupted: false, mods: mods(n), ...more });

test("raro com muitos mods comeca pedindo so uma parte deles", () => {
  assert.deepEqual([1, 3, 4, 5, 6, 8].map(X.defaultNeed), [0, 0, 3, 3, 4, 5]);
  const p = plan(6);
  p.mods[0].ids = ["explicit.s0", "explicit.s0b"]; // mod repetido no trade entra no mesmo grupo
  const q = X.buildQuery(p, X.planDefaults(p)).query;
  assert.equal(q.stats.length, 1);
  assert.deepEqual([q.stats[0].type, q.stats[0].value.min, q.stats[0].filters.length], ["count", 4, 7]);
  const all = X.buildQuery(p, X.fullChoice({ need: 0 }, p)).query; // "todos"
  assert.deepEqual(all.stats.map((g) => [g.type, g.filters.length]), [["and", 5], ["count", 2]]);
  const few = X.fullChoice({ need: 4, mods: p.mods.map((_, i) => ({ on: i < 3, min: 1 })) }, p); // 3 marcados, pede 4: valem os 3
  assert.deepEqual(X.buildQuery(p, few).query.stats.map((g) => [g.type, g.filters.length]), [["and", 2], ["count", 2]]);
  assert.equal(X.planDefaults({ unique: { name: "X" }, mods: mods(6) }).need, 0);
});

test("item limpo tira os corrompidos; a pessoa pode desligar", () => {
  const f = (p, c) => X.buildQuery(p, c ? X.fullChoice(c, p) : X.planDefaults(p)).query.filters.misc_filters;
  assert.deepEqual(f(plan(2)), { filters: { corrupted: { option: "false" } } });
  assert.equal(f(plan(2, { corrupted: true })), undefined);
  assert.equal(f(plan(2), { noCorrupt: false }), undefined);
});

test("mods no plural acham o par no singular; textos ambiguos nao", () => {
  const e = (id, text) => ({ id, text, type: "explicit" });
  const idx = X.indexStats({ result: [{ entries: [e("a", "Grenade Skills have +# Cooldown Use"), e("b", "Loads an additional bolt"), e("c", "# Minion Life"), e("d", "# Minions Life")] }] });
  assert.equal(X.findStat(idx, "Grenade Skills have +2 Cooldown Uses", ["explicit"]).id, "a");
  assert.equal(X.findStat(idx, "Loads 2 additional bolts", ["explicit"]).id, "b");
  assert.equal(X.findStat(idx, "5 Minion Life", ["explicit"]).id, "c");
  assert.equal(X.findStat(idx, "5 Minion Lifes", ["explicit"]), null);
});

test("escudos novos e armadilhas: tipo e categoria do trade", () => {
  const entries = data("index.json").entries, bases = data("bases.json");
  const cat = (cls, base) => findCategory(parseItem(`Item Class: ${cls}\nRarity: Rare\nTeste\n${base}\n--------\nItem Level: 80`), entries, bases);
  for (const [cls, id] of [["Tower Shields", "Shields_str"], ["Targes", "Shields_str_dex"], ["Crest Shields", "Shields_str_int"]])
    for (const e of entries.filter((x) => x[3] === cls)) assert.equal(cat(cls, e[1]), id, e[1]);
  assert.equal(X.tradeCat("Shields_str_dex", "Shields"), "armour.targe");
  assert.equal(X.tradeCat("Traps", "Traps"), "weapon.trap");
  assert.equal(X.tradeCat("Rings", "Rings"), "accessory.ring");
  assert.equal(X.isLocal("armour.towershield"), true);
});

test("Filtro: tipos novos, tipos raros so se o filtro citar, ajustes antigos de escudo", () => {
  const model = (extra) => lf.buildModel(lf.parseFilter(`Show # $type->rares $tier->t1\n\tClass == "Rings"${extra}\n\tRarity Rare\n`), new Map([["Targes", ["Leather Targe"]]]));
  const m = model("");
  for (const c of ["Tower Shields", "Targes", "Crest Shields", "One Hand Swords", "Daggers", "Traps"]) assert.ok(m.items.has("@gear:rare:" + c), c);
  assert.ok(!m.items.has("@gear:rare:Shields") && !m.items.has("@gear:rare:Flails"));
  assert.ok(model(' "Flails"').items.has("@gear:rare:Flails"));
  const ov = lf.cleanOverrides({ "@gear:normal:Shields": { hide: true }, "@gear:normal:Targes": { show: true }, "@base:rare:Shields:Leather Targe": { hide: true } }, m);
  assert.deepEqual(ov, { "@gear:normal:Tower Shields": { hide: true }, "@gear:normal:Crest Shields": { hide: true }, "@gear:normal:Targes": { show: true }, "@base:rare:Targes:Leather Targe": { hide: true } });
  assert.ok(!lf.makeFilter("", m, ov).text.includes('"Shields"'));
});

test("Wiki: pagina salva antiga abre na hora, sem esperar o site", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cw-"));
  let asked = 0;
  const w = new Wiki({ cacheDir: dir, bundledIndex: "", fetchImpl: async () => (asked++, Promise.reject(new Error("x"))) });
  fs.mkdirSync(w.pagesDir, { recursive: true });
  w.setIndex({ updatedAt: 1000, entries: [["Ignite", "Ignite", "Ignite", "Keywords"]] });
  fs.writeFileSync(w.pageFile("Ignite"), JSON.stringify({ parser: PARSER_VERSION, savedAt: 1, us: ["texto"], cards: [], extra: {} }));
  const p = await w.getPage("Ignite");
  assert.deepEqual([p.stale, p.source, asked], [true, "cache", 0]);
  assert.equal((await w.getPage("Ignite", true)).source, "old");
  fs.rmSync(dir, { recursive: true });
});
