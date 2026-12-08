"use strict";
// 0.9.0: raridade, base do item (defesas com 20% de qualidade), tiers e mods livres
const test = require("node:test");
const assert = require("node:assert");
const { parseItem } = require("../src/item");
const { itemDefences, openAffixes, planDefaults, fullChoice, buildQuery, rollInfo, slimListing, tradeUrl } = require("../src/trade");

const ROBE = `Item Class: Body Armours
Rarity: Magic
Unfaltering Vile Robe
--------
Quality: +10% (augmented)
Energy Shield: 345 (augmented)
--------
Requires: Level 75
--------
Item Level: 82
--------
{ Prefix Modifier "Unfaltering" (Tier: 1) — Defences }
109(101-110)% increased Energy Shield`;

const ROBE_PT = `Classe do Item: Peitorais
Raridade: Mágico
Manto Vil Inabalável
--------
Qualidade: +20% (aumentado)
Escudo de Energia: 414 (aumentado)
--------
Nível do Item: 82
--------
{ Modificador de Sufixo "da Baleia" (Nível: 3) }
+80(70-89) de Vida máxima`;

test("item: qualidade, defesas e faixa de cada mod", () => {
  const it = parseItem(ROBE);
  assert.deepEqual([it.quality, it.def], [10, { ar: 0, ev: 0, es: 345 }]);
  assert.deepEqual(it.mods[0].rolls, [[[109, 101, 110]]]);
  assert.equal(it.mods[0].gameTier, 1);
  const pt = parseItem(ROBE_PT);
  assert.deepEqual([pt.quality, pt.def.es, pt.mods[0].rolls[0][0]], [20, 414, [80, 70, 89]]);
});

test("defesas como o trade compara: qualidade multiplica a parte (345 com 0% = 414 com 20%)", () => {
  assert.deepEqual(itemDefences({ def: { es: 345 }, quality: 0 }), [{ key: "es", now: 345, at20: 414 }]);
  assert.deepEqual(itemDefences({ def: { es: 345 }, quality: 10 }), [{ key: "es", now: 345, at20: 376 }]);
  assert.deepEqual(itemDefences({ def: { ar: 500, ev: 0 }, quality: 29 }), [{ key: "ar", now: 500, at20: 500 }]);
  assert.deepEqual(itemDefences({ def: {} }), []);
});

test("rolagem: faixa e quao perto do maximo", () => {
  assert.deepEqual(rollInfo([[109, 101, 110]]), { range: "101–110", frac: 0.89 });
  assert.deepEqual(rollInfo([[110, 101, 110]]).frac, 1);
  assert.deepEqual(rollInfo([[1, 1, 4], [66, 46, 66]]), { range: "1–4 / 46–66", frac: 0 });
  assert.equal(rollInfo([]), null);
});

test("mods livres: magico 1+1, raro 3+3, joia 2+2; sem copia avancada nao sabe", () => {
  const it = parseItem(ROBE);
  assert.deepEqual(openAffixes(it, "armour.chest"), { prefix: 0, suffix: 1, max: 1 });
  assert.deepEqual(openAffixes({ ...it, rarity: "rare" }, "armour.chest"), { prefix: 2, suffix: 3, max: 3 });
  assert.deepEqual(openAffixes({ ...it, rarity: "rare" }, "jewel"), { prefix: 1, suffix: 2, max: 2 });
  assert.equal(openAffixes({ ...it, advanced: false }, "armour.chest"), null);
  assert.equal(openAffixes({ ...it, rarity: "normal" }, "armour.chest"), null);
});

const PLAN = {
  category: "armour.chest", base: "Vile Robe", rarity: "magic", ilvl: 82, quality: 10,
  defs: [{ key: "es", now: 345, at20: 376 }], open: { prefix: 0, suffix: 1, max: 1 },
  mods: [{ id: "explicit.stat_4015621042", value: 109, kind: "prefix", tier: 1 }],
};

test("magico: so magicos, mesma base e pela defesa", () => {
  const c = planDefaults(PLAN);
  assert.deepEqual([c.rarity, c.sameBase, c.defs.es, c.ilvl.on, c.openSuffix], ["magic", true, { on: true, min: 338 }, false, false]);
  const q = buildQuery(PLAN, c).query;
  assert.equal(q.filters.type_filters.filters.rarity.option, "magic");
  assert.equal(q.type, "Vile Robe");
  assert.deepEqual(q.filters.equipment_filters, { filters: { es: { min: 338 } } });
  assert.deepEqual(q.stats[0].filters.map((f) => f.id), ["explicit.stat_4015621042"]);
});

test("raro: so raros, sem base e sem defesa; normal: so normais", () => {
  const c = planDefaults({ ...PLAN, rarity: "rare" });
  assert.deepEqual([c.rarity, c.sameBase, c.defs.es.on], ["rare", false, false]);
  const q = buildQuery({ ...PLAN, rarity: "rare" }, c).query;
  assert.deepEqual([q.filters.type_filters.filters.rarity.option, q.type, q.filters.equipment_filters], ["rare", undefined, undefined]);
  assert.deepEqual([planDefaults({ ...PLAN, rarity: "normal" }).rarity, planDefaults({ ...PLAN, rarity: "normal" }).sameBase], ["normal", true]);
});

test("escolhas da tela: qualquer raridade, nivel, qualidade e sufixo livre", () => {
  const c = fullChoice({ rarity: "any", sameBase: false, defs: { es: { on: false } }, ilvl: { on: true, min: 80 }, quality: { on: true, min: 15 }, openSuffix: true, openPrefix: true, mods: [{ on: true, min: 100 }] }, PLAN);
  assert.deepEqual([c.rarity, c.openSuffix, c.openPrefix], ["any", true, false], "prefixo livre nao existe neste item");
  const q = buildQuery(PLAN, c).query;
  const f = q.filters.type_filters.filters;
  assert.deepEqual([f.rarity.option, f.ilvl, f.quality, q.filters.equipment_filters, q.type], ["nonunique", { min: 80 }, { min: 15 }, undefined, undefined]);
  assert.deepEqual(q.stats[0].filters.map((x) => [x.id, x.value]), [["pseudo.pseudo_number_of_empty_suffix_mods", { min: 1 }], ["explicit.stat_4015621042", { min: 100 }]]);
  // lixo vindo da tela nao passa
  const bad = fullChoice({ rarity: "lendario", defs: { xx: { on: true } }, ilvl: "a", mods: [1, 2] }, PLAN);
  assert.deepEqual([bad.rarity, Object.keys(bad.defs), bad.mods.length], ["magic", ["es"], 1]);
  // unico: raridade nao muda
  assert.equal(fullChoice({ rarity: "magic" }, { unique: { name: "X" }, mods: [] }).rarity, "any");
});

test("anuncio: tier de cada mod, raridade e defesa com 20%", () => {
  const l = slimListing({
    id: "a", listing: { price: { amount: 20, currency: "exalted" } },
    item: { rarity: "Magic", typeLine: "Unfaltering Vile Robe", extended: { es: 415 }, explicitMods: [{ description: "102% increased [EnergyShield|Energy Shield]", mods: [{ tier: "P1" }] }, "texto sem tier"] },
  });
  assert.deepEqual([l.mods, l.tiers, l.rarity, l.def], [["102% increased Energy Shield", "texto sem tier"], ["P1", ""], "magic", { es: 415 }]);
});

test("link do site aceita o codigo comprido das buscas com mods", () => {
  const id = "H4sIAAAAAAAAA1VNOwqAMAy9imQWD9BjOLhKLVEDNdE0HUS8u6VTfdN7vN8DybzlBO4BOY2EwYFwJEZ4e1gpGmp17T5xbnRD1SvZ_Ztg4cx05boSvOEm-k94PSTrEHZMBm9BXy-KM1HEbpSldD8wMxxtnwAAAAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";
  assert.ok(id.length > 200);
  assert.equal(tradeUrl("en", "Runes of Aldur", id), "https://www.pathofexile.com/trade2/search/poe2/Runes%20of%20Aldur/" + id);
  assert.equal(tradeUrl("en", "X", "a/b"), null);
});
