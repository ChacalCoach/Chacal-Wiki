"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { typical, slimOffers, indexStatic, exchangeUrl } = require("../src/trade");

test("preco tipico ignora iscas muito abaixo do resto", () => {
  const offers = [1, 65, 65, 70, 75, 80, 100, 150].map((unit) => ({ unit }));
  assert.strictEqual(typical(offers), 70);
  assert.strictEqual(typical([]), null);
  assert.strictEqual(typical([{ unit: 3 }]), 3);
});

test("oferta da troca de moedas vira preco por unidade", () => {
  const r = { id: "abc", listing: { indexed: "2026-12-12T19:23:55+00:00", account: { lastCharacterName: "Main", online: { status: "afk" } },
    offers: [{ exchange: { currency: "exalted", amount: 65 }, item: { currency: "divine", amount: 1, stock: 3 } }] } };
  const [o] = slimOffers(r);
  assert.deepStrictEqual([o.unit, o.payCur, o.getCur, o.stock, o.seller, o.afk], [65, "exalted", "divine", 3, "Main", true]);
  assert.deepStrictEqual(slimOffers({ listing: { offers: [{ exchange: { amount: 0 }, item: { amount: 1 } }] } }), []);
});

test("lista de moedas do trade pula separadores e codigos estranhos", () => {
  const list = indexStatic({ result: [{ id: "Currency", entries: [{ id: "sep", text: "x" }, { id: "divine", text: "Divine Orb", image: "/gen/image/a/b.png" }, { id: "bad id", text: "y" }] }] });
  assert.deepStrictEqual(list, [{ id: "divine", text: "Divine Orb", image: "https://web.poecdn.com/gen/image/a/b.png", group: "Currency" }]);
  assert.strictEqual(exchangeUrl("pt", "Standard", "abc"), "https://br.pathofexile.com/trade2/exchange/poe2/Standard/abc");
  assert.strictEqual(exchangeUrl("en", "Standard", "a/b"), null);
});

test("faustus: guarda o par mais negociado e recusa moeda estranha", () => {
  const { slim } = require("../src/price");
  const raw = {
    core: { primary: "divine", rates: { exalted: 144.9, chaos: 27.05 } },
    items: [{ id: "alch", name: "Orb of Alchemy", detailsId: "orb-of-alchemy" }, { id: "x", name: "X", detailsId: "x" }],
    lines: [
      { id: "alch", primaryValue: 0.01108, volumePrimaryValue: 249.5, maxVolumeCurrency: "exalted", maxVolumeRate: 0.6229 },
      { id: "x", primaryValue: 1, maxVolumeCurrency: "<b>", maxVolumeRate: 2 },
    ],
  };
  const d = slim("exchange", raw);
  assert.deepStrictEqual(d.lines[0].pair, { cur: "exalted", rate: 0.6229 });
  assert.strictEqual(d.lines[1].pair, null);
  assert.strictEqual(d.rates.exalted, 144.9);
});

test("arma: DPS total, fisico e elemental; base Exceptional com encaixes", () => {
  const { parseItem } = require("../src/item");
  const { itemDefences, planDefaults, buildQuery } = require("../src/trade");
  const dagger = parseItem("Item Class: Daggers\nRarity: Rare\nX\nCrescent Dagger\n--------\nQuality: +20% (augmented)\nPhysical Damage: 44-101 (augmented)\nElemental Damage: 80-120 (augmented), 10-263 (augmented)\nAttacks per Second: 2.27 (augmented)\n--------\nItem Level: 82");
  const d = Object.fromEntries(itemDefences(dagger).map((x) => [x.key, x.now]));
  assert.deepStrictEqual(d, { dps: 701.4, pdps: 164.6, edps: 536.9 });
  const pt = parseItem("Classe do Item: Talismãs\nRaridade: Normal\nTalismã Pesado Excepcional\n--------\nDano Físico: 1.065-1.098\nAtaques por Segundo: 1,10\n--------\nEncaixes: S S S\n--------\nArmadura: 1.234");
  assert.strictEqual(pt.exceptional, true);
  assert.strictEqual(pt.base, "Talismã Pesado");
  assert.strictEqual(pt.sockets, 3);
  assert.strictEqual(pt.def.ar, 1234);
  assert.strictEqual(pt.weapon.phys, 1081.5);
  const plan = { rarity: "normal", defs: itemDefences(pt), exceptional: true, mods: [], category: "weapon.talisman" };
  const q = buildQuery(plan, planDefaults(plan)).query;
  assert.deepStrictEqual(q.filters.equipment_filters.filters.rune_sockets, { min: 3 });
});

test("mod repetido no trade: a busca aceita qualquer versao (grupo count)", () => {
  const { indexStats, findStat, buildQuery } = require("../src/trade");
  const raw = { result: [{ entries: [
    { id: "explicit.stat_1", text: "#% more Spell Damage", type: "explicit" },
    { id: "explicit.stat_2", text: "#% more Spell Damage", type: "explicit" },
    { id: "explicit.stat_3", text: "Recover #% of maximum Mana on Kill", type: "explicit" },
    { id: "explicit.stat_4", text: "Recover #% of maximum Mana on Kill (Jewel)", type: "explicit" },
    { id: "explicit.stat_5", text: "+# to Armour", type: "explicit" },
    { id: "explicit.stat_6", text: "+# to Armour (Local)", type: "explicit" },
  ] }] };
  const idx = indexStats(raw);
  assert.deepStrictEqual(findStat(idx, "30% more Spell Damage", ["explicit"]).ids, ["explicit.stat_1", "explicit.stat_2"]);
  assert.deepStrictEqual(findStat(idx, "Recover 2% of maximum Mana on Kill", ["explicit"]).ids, ["explicit.stat_3", "explicit.stat_4"]);
  assert.deepStrictEqual(findStat(idx, "+50 to Armour", ["explicit"]).ids, ["explicit.stat_5"]); // (local) e outro mod
  const plan = { rarity: "rare", defs: [], mods: [
    { id: "explicit.stat_1", ids: ["explicit.stat_1", "explicit.stat_2"], value: 30 },
    { id: "explicit.stat_5", value: 50 },
  ] };
  const q = buildQuery(plan, { rarity: "any", mods: [{ on: true, min: 27 }, { on: true, min: 45 }] }).query;
  assert.deepStrictEqual(q.stats, [
    { type: "and", filters: [{ id: "explicit.stat_5", value: { min: 45 }, disabled: false }] },
    { type: "count", value: { min: 1 }, filters: [
      { id: "explicit.stat_1", value: { min: 27 }, disabled: false },
      { id: "explicit.stat_2", value: { min: 27 }, disabled: false },
    ] },
  ]);
});

test("nivel de skill: o minimo marcado e o valor exato do item", () => {
  const { defaultFilter } = require("../src/trade");
  assert.deepStrictEqual(defaultFilter({ text: "+3 to Level of all Spell Skills", value: 3 }), { min: 3 });
  assert.deepStrictEqual(defaultFilter({ text: "+2 to Level of all Melee Skills", value: 2 }), { min: 2 });
  assert.deepStrictEqual(defaultFilter({ text: "+4 ao nível de todas as habilidades de magia", value: 4 }), { min: 4 });
  assert.deepStrictEqual(defaultFilter({ text: "+1 to Level of all Tornado Shot Skills", value: 1 }), { min: 1 });
  assert.deepStrictEqual(defaultFilter({ text: "+100 to maximum Life", value: 100 }), { min: 90 }); // o resto continua 90%
});
