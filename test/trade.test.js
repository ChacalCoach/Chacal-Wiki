"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { Trade, indexStats, matchStats, defaultFilter, buildQuery, slimListing, parseRules, tradeUrl, toDivine, shape } = require("../src/trade");
const { parseItem } = require("../src/item");

// Pedaco da lista real de mods do trade (mesmo formato), em EN e PT
const STATS = {
  result: [
    { id: "explicit", entries: [
      { id: "explicit.stat_736967255", text: "#% increased Chaos Damage", type: "explicit" },
      { id: "explicit.stat_3639275092", text: "#% increased Attribute Requirements", type: "explicit" },
      { id: "explicit.stat_3299347043", text: "# to maximum Life", type: "explicit" },
      { id: "explicit.stat_3484657501", text: "# to Armour (Local)", type: "explicit" },
      { id: "explicit.stat_809229260", text: "# to Armour", type: "explicit" },
      { id: "explicit.stat_1940865751", text: "Adds # to # Physical Damage (Local)", type: "explicit" },
      { id: "explicit.stat_two", text: "Linha um com #\nLinha dois", type: "explicit" },
    ] },
    { id: "implicit", entries: [{ id: "implicit.stat_2901986750", text: "+#% to all Elemental Resistances", type: "implicit" }] },
  ],
};
const STATS_PT = { result: [{ id: "explicit", entries: [
  { id: "explicit.stat_736967255", text: "Dano de caos aumentado em #%", type: "explicit" },
  { id: "explicit.stat_3639275092", text: "Requisitos de atributo aumentados em #%", type: "explicit" },
] }] };

test("texto do mod sem numeros, com + e decimais", () => {
  assert.equal(shape("+23 to maximum Mana"), "# to maximum mana");
  assert.equal(shape("Leeches 7.59% of [Physical|Physical Damage]"), "leeches #% of physical damage");
  assert.equal(shape("+#% to all Elemental Resistances"), "#% to all elemental resistances");
});

test("mods do item acham o codigo do trade: local, reduced, implicito, duas linhas", () => {
  const idx = indexStats(STATS);
  const item = {
    implicits: [["+8% to all Elemental Resistances"]],
    mods: [
      { gen: 1, lines: ["71% increased Chaos Damage", "+70 to Armour"] },
      { gen: 2, lines: ["20% reduced Attribute Requirements", "Linha um com 5", "Linha dois", "Mod que nao existe 3"] },
      { gen: 1, lines: ["Adds 54 to 94 Physical Damage"] },
    ],
  };
  const r = matchStats(item, idx, "armour.chest");
  assert.deepEqual(r.map((m) => [m.id, m.value, m.kind]), [
    ["implicit.stat_2901986750", 8, "implicit"],
    ["explicit.stat_736967255", 71, "prefix"],
    ["explicit.stat_3484657501", 70, "prefix"],
    ["explicit.stat_3639275092", -20, "suffix"],
    ["explicit.stat_two", 5, "suffix"],
    [null, 3, "suffix"],
    ["explicit.stat_1940865751", 74, "prefix"],
  ]);
  // Anel: nao e local
  assert.equal(matchStats({ mods: [{ gen: 1, lines: ["+70 to Armour"] }] }, idx, "accessory.ring")[0].id, "explicit.stat_809229260");
});

test("portugues: reduzidos vira aumentados com valor negativo", () => {
  const idx = indexStats(STATS_PT);
  const r = matchStats({ mods: [{ gen: 2, lines: ["Requisitos de atributo reduzidos em 20%", "Dano de caos aumentado em 71%"] }] }, idx, "weapon.wand");
  assert.deepEqual(r.map((m) => [m.id, m.value]), [["explicit.stat_3639275092", -20], ["explicit.stat_736967255", 71]]);
});

test("leitor de item guarda os implicitos em EN e PT", () => {
  const en = parseItem("Item Class: Rings\nRarity: Rare\nRune Loop\nPrismatic Ring\n--------\nItem Level: 79\n--------\n{ Implicit Modifier — Resistance }\n+8(7-10)% to all Elemental Resistances\n--------\n{ Prefix Modifier \"Vaporous\" (Tier: 3) — Defences }\n+143(124-151) to Evasion Rating");
  assert.deepEqual(en.implicits, [["+8% to all Elemental Resistances"]]);
  assert.equal(en.mods.length, 1);
  const pt = parseItem("Classe do Item: Anéis\nRaridade: Raro\nNome\nAnel Prismático\n--------\nNível do Item: 79\n--------\n{ Modificador Implícito — Resistência }\n+8(7-10)% de todas as resistências elementais\n--------\n{ Modificador de Prefixo \"X\" (Nível: 3) }\n+143 de evasão");
  assert.deepEqual([pt.implicits.length, pt.mods.length], [1, 1]);
});

test("minimo padrao: 90% do valor; reduced vira maximo", () => {
  assert.deepEqual(defaultFilter({ value: 71 }), { min: 63 });
  assert.deepEqual(defaultFilter({ value: 4.4 }), { min: 3.9 });
  assert.deepEqual(defaultFilter({ value: -20 }), { max: -18 });
  assert.deepEqual(defaultFilter({ value: null }), {});
});

test("busca montada: categoria, mods marcados, base e tipo de compra", () => {
  const plan = { category: "weapon.wand", base: "Withered Wand", mods: [{ id: "a", value: 71 }, { id: null, value: 3 }, { id: "b", value: -20 }] };
  const q = buildQuery(plan);
  assert.equal(q.query.status.option, "securable", "padrao: Instant Buyout");
  assert.equal(q.query.filters.type_filters.filters.category.option, "weapon.wand");
  assert.equal(q.query.type, undefined);
  assert.deepEqual(q.query.stats[0].filters.map((f) => [f.id, f.value]), [["a", { min: 63 }], ["b", { max: -18 }]]);
  assert.deepEqual(q.sort, { price: "asc" });
  const q2 = buildQuery(plan, { sameBase: true, online: false, mods: [{ on: false }, { on: true }, { on: true, max: -10 }] });
  assert.deepEqual([q2.query.type, q2.query.status.option], ["Withered Wand", "securable"]);
  assert.deepEqual(q2.query.stats[0].filters.map((f) => [f.id, f.value]), [["b", { max: -10 }]]);
  const u = buildQuery({ unique: { name: "Kaom's Heart", base: "Conqueror Plate" }, mods: [] });
  assert.deepEqual([u.query.name, u.query.type, u.query.filters.type_filters, u.query.stats], ["Kaom's Heart", "Conqueror Plate", undefined, undefined]);
});

test("anuncio: preco, mods sem marcacao e data", () => {
  const l = slimListing({ id: "abc", listing: { indexed: "2026-12-01T10:00:00Z", price: { amount: 5, currency: "exalted" }, account: { online: { league: "X" } } },
    item: { name: "Doom Bite", typeLine: "Withered Wand", ilvl: 82, explicitMods: [{ description: "20% increased [Spell] Damage" }, "+5 to [Strength|Strength]"] } });
  assert.deepEqual([l.price, l.name, l.ilvl, l.online, l.mods], [{ amount: 5, currency: "exalted" }, "Doom Bite Withered Wand", 82, true, ["20% increased Spell Damage", "+5 to Strength"]]);
  assert.equal(slimListing({ listing: {}, item: {} }).price, null);
  const values = new Map([["exalted", 0.002], ["chaos", 0.13]]);
  assert.equal(toDivine({ amount: 5, currency: "exalted" }, values), 0.01);
  assert.equal(toDivine({ amount: 2, currency: "divine" }, values), 2);
  assert.equal(toDivine({ amount: 1, currency: "moeda-nova" }, values), null);
});

test("endereco do site do trade so com partes seguras", () => {
  assert.equal(tradeUrl("en", "Runes of Aldur", "Ab12_x"), "https://www.pathofexile.com/trade2/search/poe2/Runes%20of%20Aldur/Ab12_x");
  assert.equal(tradeUrl("pt", "Standard", "Q1"), "https://br.pathofexile.com/trade2/search/poe2/Standard/Q1");
  assert.equal(tradeUrl("en", "L", "../x"), null);
  assert.deepEqual(parseRules("5:10:60,15:60:300"), [[5, 10], [15, 60]]);
});

// ---------- Pedidos (sem internet) ----------

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "trade-"));
const resp = (body, status = 200, headers = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers });
function fakeSite(handler) {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init, calls.length);
  };
  f.calls = calls;
  return f;
}
const listing = (i, amount, currency) => ({ id: "id" + i, listing: { indexed: "2026-12-01T10:00:00Z", price: { amount, currency } }, item: { ilvl: 80, explicitMods: [] } });

test("busca: POST com identificacao, depois os 10 mais baratos; repetida usa a guardada", async () => {
  let clock = 1_000_000;
  const site = fakeSite((url) => {
    if (url.includes("/search/")) return resp({ id: "Q1", total: 37, result: Array.from({ length: 37 }, (_, i) => "id" + i) }, 200, { "x-rate-limit-ip": "5:10:60", "x-rate-limit-ip-state": "1:10:0" });
    return resp({ result: Array.from({ length: 10 }, (_, i) => listing(i, i + 1, "exalted")) });
  });
  const t = new Trade({ cacheDir: tmp(), fetchImpl: site, now: () => clock, userAgent: "ChacalWiki/test", sleep: async () => {} });
  const r = await t.search("Runes of Aldur", { query: { a: 1 } });
  assert.deepEqual([r.id, r.total, r.listings.length, r.listings[0].price.amount], ["Q1", 37, 10, 1]);
  const [s, f] = site.calls;
  assert.equal(s.url, "https://www.pathofexile.com/api/trade2/search/poe2/Runes%20of%20Aldur");
  assert.equal(s.init.method, "POST");
  assert.equal(s.init.headers["User-Agent"], "ChacalWiki/test");
  assert.equal(JSON.parse(s.init.body).query.a, 1);
  assert.match(f.url, /\/fetch\/id0,id1,.*id9\?query=Q1&realm=poe2$/);
  await t.search("Runes of Aldur", { query: { a: 1 } });
  assert.equal(site.calls.length, 2, "mesma busca em menos de 90 s");
  clock += 91 * 1000;
  await t.search("Runes of Aldur", { query: { a: 1 } });
  assert.equal(site.calls.length, 4);
});

test("limite: espera dentro da janela e avisa quando a espera e longa", async () => {
  let clock = 1_000_000;
  const waits = [];
  const site = fakeSite(() => resp({ id: "Q", total: 0, result: [] }, 200, { "x-rate-limit-ip": "3:10:60,10:300:600" }));
  const t = new Trade({ cacheDir: tmp(), fetchImpl: site, now: () => clock, userAgent: "x", sleep: async (ms) => { waits.push(ms); clock += ms; } });
  // Regra 3 por 10 s vira 2 (folga de 1): o terceiro pedido espera a janela
  await t.search("L", { n: 1 });
  await t.search("L", { n: 2 });
  await t.search("L", { n: 3 });
  assert.equal(waits.length, 1);
  assert.ok(waits[0] > 9000 && waits[0] <= 10100, String(waits[0]));
  // 429: pausa pedida pelo site
  const busy = fakeSite(() => resp("", 429, { "retry-after": "120" }));
  const t2 = new Trade({ cacheDir: tmp(), fetchImpl: busy, now: () => clock, userAgent: "x", sleep: async () => {} });
  await assert.rejects(t2.search("L", { n: 1 }), /pausa de 120 s/);
  await assert.rejects(t2.search("L", { n: 2 }), /Espere 120 s/);
  assert.equal(busy.calls.length, 1);
});

test("erros do site viram mensagens em portugues", async () => {
  const t = (h) => new Trade({ cacheDir: tmp(), fetchImpl: fakeSite(h), userAgent: "x", sleep: async () => {} });
  await assert.rejects(t(() => resp("", 403)).search("L", {}), /recusou/);
  await assert.rejects(t(() => resp({ error: { message: "Invalid query" } }, 400)).search("L", {}), /erro 400\. Invalid query/);
  await assert.rejects(t(() => Promise.reject(new Error("x"))).search("L", {}), /Sem conexão/);
  await assert.rejects(t(() => resp({ nada: 1 })).search("L", {}), /formato/);
});

test("lista de mods: baixa no idioma do jogo, guarda 1 dia e usa a salva sem internet", async () => {
  let clock = 1_000_000;
  let online = true;
  const site = fakeSite((url) => (online ? resp(url.includes("br.") ? STATS_PT : STATS) : Promise.reject(new Error("off"))));
  const dir = tmp();
  const a = await new Trade({ cacheDir: dir, fetchImpl: site, now: () => clock, userAgent: "x", sleep: async () => {} }).statIndex("pt");
  assert.ok(a.has("explicit|dano de caos aumentado em #%"));
  assert.equal(site.calls[0].url, "https://br.pathofexile.com/api/trade2/data/stats");
  online = false;
  const b = await new Trade({ cacheDir: dir, fetchImpl: site, now: () => clock + 1000, userAgent: "x", sleep: async () => {} }).statIndex("pt");
  assert.equal(b.size, a.size);
  assert.equal(site.calls.length, 1, "usou o arquivo salvo");
  clock += 2 * 24 * 60 * 60 * 1000;
  const c = await new Trade({ cacheDir: dir, fetchImpl: site, now: () => clock, userAgent: "x", sleep: async () => {} }).statIndex("pt");
  assert.equal(c.size, a.size, "sem internet, usa a velha");
  await assert.rejects(new Trade({ cacheDir: tmp(), fetchImpl: site, userAgent: "x", sleep: async () => {} }).statIndex("en"), /Sem conexão/);
});

test("unico: le os mods, comeca desmarcado e busca com os mods marcados", () => {
  const it = parseItem("Item Class: Foci\nRarity: Unique\nThe Eternal Spark\nCrystal Focus\n--------\nItem Level: 81\n--------\n{ Unique Modifier — Defences }\n56(50-70)% increased Energy Shield\n{ Unique Modifier — Mana }\n40% increased Mana Regeneration Rate");
  assert.deepEqual(it.uniqueMods, [["56% increased Energy Shield"], ["40% increased Mana Regeneration Rate"]]);
  const idx = indexStats({ result: [{ entries: [{ id: "explicit.es", text: "#% increased Energy Shield (Local)", type: "explicit" }, { id: "explicit.mana", text: "#% increased Mana Regeneration Rate", type: "explicit" }] }] });
  const mods = matchStats(it, idx, "armour.focus");
  assert.deepEqual(mods.map((m) => [m.id, m.kind]), [["explicit.es", "unique"], ["explicit.mana", "unique"]]);
  const plan = { unique: { name: "The Eternal Spark", base: "Crystal Focus" }, mods };
  assert.equal(buildQuery(plan).query.stats, undefined, "comeca so pelo nome");
  const q = buildQuery(plan, { mods: [{ on: true, min: 60 }, { on: false }] }).query;
  assert.deepEqual([q.name, q.type, q.stats[0].filters], ["The Eternal Spark", "Crystal Focus", [{ id: "explicit.es", value: { min: 60 }, disabled: false }]]);
});
