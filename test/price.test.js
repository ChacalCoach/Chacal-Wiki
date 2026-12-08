"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { Prices, pickLeague, englishNames, plan, findIn, slim, ninjaUrl, EXCHANGE, UNIQUES } = require("../src/price");
const { parseItem } = require("../src/item");

const core = (primary = "divine") => ({ items: [], rates: { exalted: 500, chaos: 7.5 }, primary, secondary: "chaos" });
const spark = { totalChange: 9.9, data: [0, 1, null, 2, 5, 4, 9.9] };
const exchange = (rows) => ({
  core: core(),
  lines: rows.map(([id, v]) => ({ id, primaryValue: v, volumePrimaryValue: 30, sparkline: spark })),
  items: rows.map(([id, , name]) => ({ id, name, detailsId: id + "-x" })),
});
const stash = (rows) => ({
  core: core(),
  lines: rows.map(([name, base, v, listings, corrupted = false]) => ({ name, baseType: base, primaryValue: v, listingCount: listings, corrupted, detailsId: (name + "-" + base).toLowerCase().replace(/\W+/g, "-"), category: "[Sword|One Hand Sword]", sparkLine: spark })),
});

test("le os dois formatos do poe.ninja e recusa formato estranho", () => {
  const ex = slim("exchange", exchange([["divine", 1, "Divine Orb"], ["exalted", 0.002, "Exalted Orb"], ["sem", 0, "Sem Preco"]]));
  assert.deepEqual(ex.rates, { exalted: 500, chaos: 7.5 });
  assert.deepEqual(ex.lines.map((l) => [l.name, l.value, l.details]), [["Divine Orb", 1, "divine-x"], ["Exalted Orb", 0.002, "exalted-x"]]);
  assert.equal(ex.lines[0].spark.data[2], null);
  const st = slim("stash", stash([["Quill Rain", "Shortbow", 0.03, 1988]]));
  assert.deepEqual([st.lines[0].base, st.lines[0].listings, st.lines[0].category], ["Shortbow", 1988, "One Hand Sword"]);
  assert.throws(() => slim("stash", { lines: [] }), /formato/);
  assert.throws(() => slim("stash", { ...stash([]), core: core("chaos") }), /moeda base/);
});

test("liga padrao: a de desafio com dados, nunca hardcore", () => {
  const list = [
    { name: "Forbidden Rites", hardcore: false, indexed: false }, { name: "Runes of Aldur", hardcore: false, indexed: true },
    { name: "HC Runes of Aldur", hardcore: true, indexed: true }, { name: "Standard", hardcore: false, indexed: true },
  ];
  assert.equal(pickLeague(list), "Runes of Aldur");
  assert.equal(pickLeague(list, "Forbidden Rites"), "Forbidden Rites");
  assert.equal(pickLeague(list, "Liga que acabou"), "Runes of Aldur");
  assert.equal(pickLeague([{ name: "Standard", indexed: true }]), "Standard");
});

test("ordem das listas: raro e magico vao para o trade; unico comeca pelo grupo certo", () => {
  assert.deepEqual(plan({ rarity: "rare", cls: "Wands" }, "Armas de uma mão"), []);
  assert.deepEqual(plan({ rarity: "magic", cls: "Rings" }, "Acessórios"), []);
  assert.equal(plan({ rarity: "unique", cls: "Wands" }, "Armas de uma mão")[0], "UniqueWeapons");
  assert.equal(plan({ rarity: "unique", cls: "Rings" }, "Acessórios")[0], "UniqueAccessories");
  assert.equal(plan({ rarity: "unique", cls: "Charms" }, "")[0], "UniqueCharms");
  assert.equal(plan({ rarity: "unique", cls: "?" }, "").length, UNIQUES.length);
  assert.equal(plan({ rarity: "currency", cls: "Stackable Currency" }, "")[0], "Currency");
  assert.deepEqual(plan({ rarity: "gem", cls: "Uncut Skill Gems" }, "").slice(0, 2), ["UncutGems", "LineageSupportGems"]);
  assert.equal(plan({ rarity: "currency", cls: "Stackable Currency" }, "").length, EXCHANGE.length);
});

test("unico: mesma base, mesmo corrompido; base diferente mostra as versoes", () => {
  const data = slim("stash", stash([["Quill Rain", "Shortbow", 0.03, 1988], ["Quill Rain", "Runeforged Shortbow", 4, 26], ["Quill Rain", "Shortbow", 0.5, 40, true]]));
  const cat = UNIQUES[0];
  const hit = (base, corrupted) => findIn(cat, data, { name: "Quill Rain", base }, { corrupted });
  assert.equal(hit("Shortbow", false).line.value, 0.03);
  assert.equal(hit("Shortbow", true).line.value, 0.5);
  assert.equal(hit("Runeforged Shortbow", false).line.value, 4);
  assert.equal(hit("Runeforged Shortbow", false).variants.length, 2);
  const none = hit("Base Nova", false);
  assert.deepEqual([none.line, none.variants.length], [null, 3]);
  assert.equal(findIn(cat, data, { name: "Outro", base: "Shortbow" }, {}), null);
});

test("portugues vira o nome em ingles pela lista do poe2db", () => {
  const entries = [
    ["Divine_Orb", "Divine Orb", "Orbe Divino", "Stackable Currency"],
    ["The_Eternal_Spark", "The Eternal Spark", "A Centelha Eterna", "Unique"],
    ["Crystal_Focus", "Crystal Focus", "Foco de Cristal", "Foci"],
    ["Uncut_Skill_Gem", "Uncut Skill Gem", "Gema de Habilidade Bruta", "Stackable Currency"],
  ];
  assert.deepEqual(englishNames({ lang: "pt", rarity: "currency", name: "Orbe Divino", base: "Orbe Divino" }, entries), { name: "Divine Orb", base: "Divine Orb" });
  assert.deepEqual(englishNames({ lang: "pt", rarity: "unique", name: "A Centelha Eterna", base: "Foco de Cristal" }, entries), { name: "The Eternal Spark", base: "Crystal Focus" });
  assert.equal(englishNames({ lang: "pt", rarity: "gem", name: "Gema de Habilidade Bruta (Nível 19)", base: "Gema de Habilidade Bruta (Nível 19)" }, entries).name, "Uncut Skill Gem (Level 19)");
  assert.equal(englishNames({ lang: "pt", rarity: "currency", name: "Nome Novo", base: "Nome Novo" }, entries).name, null);
  assert.deepEqual(englishNames({ lang: "en", rarity: "unique", name: "A", base: "B" }, entries), { name: "A", base: "B" });
});

test("le o tamanho da pilha em ingles e em portugues", () => {
  const en = parseItem("Item Class: Stackable Currency\nRarity: Currency\nDivine Orb\n--------\nStack Size: 12/40\n--------\nRandomises the numeric values");
  assert.deepEqual([en.rarity, en.name, en.stack], ["currency", "Divine Orb", 12]);
  const pt = parseItem("Classe do Item: Moeda Empilhável\nRaridade: Moeda\nOrbe Divino\n--------\nTamanho da Pilha: 1.234/5.000\n--------\nTexto");
  assert.deepEqual([pt.rarity, pt.stack, pt.lang], ["currency", 1234, "pt"]);
  assert.equal(parseItem("Item Class: Wands\nRarity: Rare\nA\nB\n--------\nItem Level: 80").stack, 1);
});

test("so monta endereco do poe.ninja com partes seguras", () => {
  assert.equal(ninjaUrl("runesofaldur", "currency", "divine-orb"), "https://poe.ninja/poe2/economy/runesofaldur/currency/divine-orb");
  for (const bad of [["../x", "currency", "a"], ["liga", "currency", "a/b"], ["liga", "currency", undefined], ["liga", "c?x=1", "a"]]) assert.equal(ninjaUrl(...bad), null);
});

// ---------- Downloads (sem internet) ----------

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "precos-"));
function fakeSite(routes) {
  const urls = [];
  const f = async (u) => {
    urls.push(u);
    const type = /type=(\w+)/.exec(u);
    const body = routes(u, type && type[1]);
    if (body instanceof Response) return body;
    return new Response(JSON.stringify(body), { status: 200 });
  };
  f.urls = urls;
  return f;
}
const empty = { core: core(), lines: [], items: [] };

test("preco de moeda: procura na ordem, guarda e nao baixa de novo antes de 30 min", async () => {
  let clock = 1_000_000;
  const site = fakeSite((u, type) => (type === "Currency" ? exchange([["divine", 1, "Divine Orb"]]) : type === "Essences" ? exchange([["ess", 0.1, "Essence of the Breach"]]) : empty));
  const p = new Prices({ cacheDir: tmp(), fetchImpl: site, now: () => clock });
  const item = { lang: "en", rarity: "currency", cls: "Stackable Currency", name: "Essence of the Breach", base: "Essence of the Breach" };
  const r = await p.priceOf(item, { league: "Runes of Aldur" });
  assert.deepEqual([r.status, r.type, r.line.value, r.rates.exalted], ["ok", "Essences", 0.1, 500]);
  const before = site.urls.length;
  assert.ok(site.urls.every((u) => u.includes("league=Runes%20of%20Aldur")));
  await p.priceOf(item, { league: "Runes of Aldur" });
  assert.equal(site.urls.length, before, "usou a copia");
  clock += 31 * 60 * 1000;
  await p.priceOf(item, { league: "Runes of Aldur" });
  assert.ok(site.urls.length > before, "renovou depois de 30 min");
});

test("sem internet usa a copia velha; sem copia mostra o erro", async () => {
  let clock = 1_000_000;
  let online = true;
  const site = fakeSite((u, type) => (online ? (type === "Currency" ? exchange([["divine", 1, "Divine Orb"]]) : empty) : new Response("", { status: 500 })));
  const dir = tmp();
  const item = { lang: "en", rarity: "currency", cls: "Stackable Currency", name: "Divine Orb", base: "Divine Orb" };
  await new Prices({ cacheDir: dir, fetchImpl: site, now: () => clock }).priceOf(item, { league: "L" });
  online = false;
  clock += 60 * 60 * 1000;
  const r = await new Prices({ cacheDir: dir, fetchImpl: site, now: () => clock }).priceOf(item, { league: "L" });
  assert.deepEqual([r.status, r.old], ["ok", true]);
  await assert.rejects(new Prices({ cacheDir: tmp(), fetchImpl: site, now: () => clock }).priceOf(item, { league: "L" }), /erro 500/);
});

test("site pedindo pausa: para de pedir por 5 minutos", async () => {
  const site = fakeSite(() => new Response("", { status: 429 }));
  const p = new Prices({ cacheDir: tmp(), fetchImpl: site });
  await assert.rejects(p.category("L", "Currency"), /erro 429/);
  const n = site.urls.length;
  await assert.rejects(p.category("L", "Fragments"), /pausa/);
  assert.equal(site.urls.length, n);
  await assert.rejects(p.category("L", "NaoExiste"), /desconhecida/);
});

test("unico com poucos anuncios avisa; raro nao pede nada ao site", async () => {
  const site = fakeSite((u, type) => (type === "UniqueWeapons" ? stash([["Redbeak", "Shortsword", 5900, 12], ["Quill Rain", "Shortbow", 0.03, 1988]]) : empty));
  const p = new Prices({ cacheDir: tmp(), fetchImpl: site });
  const r = await p.priceOf({ lang: "en", rarity: "unique", cls: "One Hand Swords", name: "Redbeak", base: "Shortsword" }, { league: "L", group: "Armas de uma mão" });
  assert.deepEqual([r.status, r.few, site.urls.length], ["ok", true, 1]);
  const many = await p.priceOf({ lang: "en", rarity: "unique", cls: "Bows", name: "Quill Rain", base: "Shortbow" }, { league: "L", group: "Armas de duas mãos" });
  assert.equal(many.few, false);
  const site2 = fakeSite((u, type) => (type === "UniqueWeapons" ? stash([["Redbeak", "Shortsword", 5900, 20]]) : empty));
  const few = await new Prices({ cacheDir: tmp(), fetchImpl: site2 }).priceOf({ lang: "en", rarity: "unique", cls: "x", name: "Redbeak", base: "Shortsword" }, { league: "L", group: "Armas de uma mão" });
  assert.equal(few.few, false, "20 anuncios ja conta");
  const n = site.urls.length;
  assert.equal((await p.priceOf({ lang: "en", rarity: "rare", cls: "Wands", name: "A", base: "B" }, { league: "L" })).status, "trade");
  assert.equal(site.urls.length, n);
});

test("item que nao existe: procura em todas as listas e diz que nao achou", async () => {
  const site = fakeSite(() => empty);
  const p = new Prices({ cacheDir: tmp(), fetchImpl: site });
  const r = await p.priceOf({ lang: "en", rarity: "unique", cls: "x", name: "Nada", base: "Nada" }, { league: "L" });
  assert.equal(r.status, "missing");
  assert.equal(site.urls.length, UNIQUES.length);
});

test("lista de ligas: guarda por 6 horas e usa a salva sem internet", async () => {
  let clock = 1_000_000;
  let online = true;
  const site = fakeSite(() => (online ? { economyLeagues: [{ name: "Runes of Aldur", url: "runesofaldur", hardcore: false, indexed: true }, { name: "Privada", url: "p", isPrivate: true }] } : new Response("", { status: 503 })));
  const dir = tmp();
  const a = await new Prices({ cacheDir: dir, fetchImpl: site, now: () => clock }).leagues();
  assert.deepEqual(a.list.map((l) => l.name), ["Runes of Aldur"]);
  online = false;
  clock += 7 * 60 * 60 * 1000;
  const b = await new Prices({ cacheDir: dir, fetchImpl: site, now: () => clock }).leagues();
  assert.equal(b.old, true);
});

test("copia salva em formato antigo (sem codigos das moedas) e baixada de novo", async () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "L__Currency.json"), JSON.stringify({ savedAt: 1_000_000, league: "L", type: "Currency", rates: { exalted: 500, chaos: 7 }, lines: [{ name: "Divine Orb", value: 1 }] }));
  const site = fakeSite(() => ({ ...exchange([["divine", 1, "Divine Orb"]]), items: [{ id: "divine", name: "Divine Orb", detailsId: "divine-orb", image: "/gen/image/abc/Divine.png" }] }));
  const p = new Prices({ cacheDir: dir, fetchImpl: site, now: () => 1_000_001 });
  const d = await p.category("L", "Currency");
  assert.equal(site.urls.length, 1, "nao usou a copia antiga");
  assert.deepEqual([d.lines[0].id, d.lines[0].icon], ["divine", "https://web.poecdn.com/gen/image/abc/Divine.png"]);
  await p.category("L", "Currency");
  assert.equal(site.urls.length, 1, "a nova vale");
});
