"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { CATEGORIES, MODS_VERSION, categoryList, extractView, readMods, mergeMods } = require("../src/mods");
const { isItem, parseItem, findCategory, matchMods } = require("../src/item");
const { Wiki } = require("../src/wiki");
const game = require("../src/game");

const DATA = path.join(__dirname, "..", "data");
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(DATA, ...p), "utf8"));
const index = readJson("index.json");
const bases = readJson("bases.json");
const load = (id) => readJson("mods", id + ".json");

const mod = (name, level, str, more = {}) => ({
  Name: `<a href="${name.replace(/ /g, "_")}">${name}</a>`, Level: String(level), ModGenerationTypeID: "1", ModFamilyList: ["Fam"],
  DropChance: 1000, str, spawn_no: ["wand"], fossil_no: [], mod_no: ["Fire"], hover: "?x=" + Math.random(), ...more,
});
const page = (view) => `<html><script>var a = new ModsView(${JSON.stringify(view)}); foo({});</script></html>`;

test("recorta o ModsView mesmo com chaves e aspas no texto", () => {
  const v = extractView(page({ normal: [{ str: 'a } { "x" \\ ' }], z: {} }));
  assert.equal(v.normal[0].str, 'a } { "x" \\ ');
  assert.equal(extractView("<html></html>"), null);
  assert.equal(extractView('new ModsView({"a": quebrado})'), null);
});

test("listas do PoE1, mods sem texto e TBD nunca entram", () => {
  const s = readMods(page({ normal: [mod("Bom", 1, "+5 to Mana"), mod("TBD", 1, "+9 to Mana"), mod("Vazio", 1, "")], shaper: [mod("Velho", 1, "PoE1")], delve: [mod("Velho", 1, "PoE1")] }));
  assert.deepEqual(Object.keys(s), ["normal"]);
  assert.deepEqual(s.normal.map((m) => m.names[0]), ["Bom"]);
  assert.equal(readMods(page({ normal: [] })), null);
});

test("mods de joia do Orbe do Sacrificio so aparecem em joias", () => {
  const html = page({ normal: [mod("A", 1, "+5 to Mana")], corruption_upgrade: [mod("X", 1, "+9 to Dexterity", { Name: "CorruptionUpgradeJewelDex1", ModGenerationTypeID: "3" })] });
  assert.ok(readMods(html, "Ruby").corruption_upgrade);
  assert.equal(readMods(html, "Temple_Tablet").corruption_upgrade, undefined);
  const has = (id) => load(id).sections.some((s) => s.key === "corruption_upgrade");
  assert.deepEqual(["Ruby", "Wands", "Temple_Tablet", "Urn_Relic", "Traps"].map(has), [true, true, false, false, true]); // Traps ganhou os proprios
});

test("agrupa por texto, separa prefixo de sufixo e poe o melhor em T1", () => {
  const us = readMods(
    page({
      normal: [
        mod("Fraco", 1, "+(1–5) to Mana"), mod("Forte", 80, "+(50–60) to Mana", { DropChance: 25 }), mod("Outro", 5, "+(1–5) to Life"),
        mod("Suf", 1, "+(1–5) to Mana", { ModGenerationTypeID: "2" }),
      ],
    }),
  );
  const [s] = mergeMods(us, null);
  assert.equal(s.groups.length, 3);
  assert.deepEqual(s.groups[0].tiers.map((t) => [t.names[0], t.level, t.weight]), [["Forte", 80, 25], ["Fraco", 1, 1000]]);
  assert.deepEqual(s.groups.map((g) => g.gen), [1, 1, 2]);
  assert.equal(s.groups[0].tiers[0].pt, null);
});

test("portugues: casa mesmo com codigo diferente, mas recusa numero diferente", () => {
  const us = readMods(page({ normal: [mod("A", 1, "+(1–5) to Mana"), mod("B", 9, "+(6–9) to Mana")] }));
  const pt = readMods(page({ normal: [mod("A", 1, "+(1–5) de mana"), mod("B", 9, "+(7–9) de mana")] }));
  const t = mergeMods(us, pt)[0].groups[0].tiers;
  assert.deepEqual(t.map((x) => x.pt), [null, ["+(1–5) de mana"]]);
});

test("nome em portugues que muda com o genero vira varias opcoes", () => {
  const m = readMods(page({ normal: [mod("A", 1, "x 1", { Name: '<a href="A"><if:MS>{Mortal}<elif:MP>{Mortais}</a>' })] }));
  assert.deepEqual(m.normal[0].names, ["Mortal", "Mortais"]);
});

test("os 81 tipos vieram com o app, completos e mais novos que a lista", () => {
  assert.equal(CATEGORIES.size, 81);
  let total = 0;
  let pt = 0;
  for (const id of CATEGORIES.keys()) {
    const d = load(id);
    assert.equal(d.version, MODS_VERSION, id);
    assert.ok(d.ptOk && d.savedAt >= index.updatedAt, id + " abriria baixando de novo");
    const normal = d.sections.find((s) => s.key === "normal");
    assert.ok(normal.groups.some((g) => g.gen === 1) && normal.groups.some((g) => g.gen === 2), id);
    for (const s of d.sections)
      for (const g of s.groups) {
        g.tiers.forEach((t, i) => assert.ok(t.en.length && (!i || t.level <= g.tiers[i - 1].level), id));
        total += g.tiers.length;
        pt += g.tiers.filter((t) => t.pt).length;
      }
  }
  assert.ok(total > 20000 && pt / total > 0.98, `${pt} de ${total}`);
  const list = categoryList(index.entries);
  assert.ok(list.every((c) => c.en && c.pt && c.group));
  assert.equal(new Set(list.map((c) => c.en)).size, 81);
});

const text = (cls, rarity, names, level, rest = "") =>
  `Item Class: ${cls}\r\nRarity: ${rarity}\r\n${names.join("\r\n")}\r\n--------\r\nItem Level: ${level}\r\n${rest}`;
const textPt = (cls, rarity, names, level, rest = "") =>
  `Classe do Item: ${cls}\r\nRaridade: ${rarity}\r\n${names.join("\r\n")}\r\n--------\r\nNível do Item: ${level}\r\n${rest}`;
const catOf = (t) => findCategory(parseItem(t), index.entries, bases);

test("descobre o tipo: todos os 81, em ingles e em portugues", () => {
  const names = new Map(index.entries.map((e) => [e[0], e]));
  const clsName = { Waystones: ["Waystones", "Pedras-guia"], Tablet: ["Tablet", (names.get("Tablet") || names.get("Tablets") || [, , "Tábuas"])[2]] };
  const failed = [];
  for (const c of CATEGORIES.values()) {
    const [en, pt] = clsName[c.cls] || [names.get(c.cls)?.[1] || c.cls.replace(/_/g, " "), names.get(c.cls)?.[2]];
    const base = (l) => {
      if (c.attr) return null;
      if (c.tier) return (l ? "Pedra-guia (Nível " : "Waystone (Tier ") + { low: 5, mid: 6, top: 15 }[c.tier] + ")";
      return (names.get(c.id) || [])[l + 1] || c.id.replace(/_/g, " ");
    };
    // Armadura sem base conhecida: cai nas defesas
    const def = [["str", "Armour", "Armadura"], ["dex", "Evasion Rating", "Evasão"], ["int", "Energy Shield", "Escudo de Energia"]].filter((d) => c.attr && c.attr.split("_").includes(d[0]));
    const r1 = catOf(text(en, "Normal", [base(0) || "Base Nova"], 80, "--------\r\n" + def.map((d) => d[1] + ": 50").join("\r\n")));
    if (r1 !== c.id) failed.push(`EN ${c.id} -> ${r1}`);
    if (!pt) failed.push("sem nome PT: " + c.cls);
    else {
      const r2 = catOf(textPt(pt, "Normal", [base(1) || "Base Nova"], 80, "--------\r\n" + def.map((d) => d[2] + ": 50").join("\r\n")));
      if (r2 !== c.id) failed.push(`PT ${c.id} (${pt}) -> ${r2}`);
    }
  }
  assert.deepEqual(failed, []);
});

test("armadura: a tabela de bases vale mais que as defesas; sem nada, pede o tipo", () => {
  const [en, pt, attr] = bases.find((b) => b[2] === "str" && /Cuirass/.test(b[0]));
  assert.equal(catOf(text("Body Armours", "Rare", ["Nome", en], 80, "--------\r\nEnergy Shield: 90")), "Body_Armours_" + attr);
  assert.equal(catOf(text("Body Armours", "Magic", [`Sturdy ${en} of the Bear`], 80)), "Body_Armours_" + attr);
  assert.ok(pt);
  assert.equal(catOf(text("Body Armours", "Normal", ["Base Nova"], 80)), null);
  assert.equal(catOf(text("Stackable Currency", "Currency", ["Divine Orb"], 0)), null);
});

test("le o item: texto comum, sem identificar, corrompido e unico", () => {
  assert.equal(isItem("qualquer texto"), false);
  assert.equal(parseItem(""), null);
  assert.equal(parseItem(undefined), null);
  const plain = parseItem(text("Wands", "Rare", ["Nome", "Withered Wand"], 79, "--------\r\n+5 to Mana\r\n--------\r\nCorrupted"));
  assert.deepEqual([plain.level, plain.advanced, plain.corrupted, plain.mods.length], [79, false, true, 0]);
  assert.equal(parseItem(text("Rings", "Magic", ["Sapphire Ring"], 54, "--------\r\nUnidentified (Tier 3)")).unidentified, true);
  assert.equal(parseItem(text("Foci", "Unique", ["The Eternal Spark", "Crystal Focus"], 81)).rarity, "unique");
  const blocked = parseItem("Item Class: Wands\nRarity: Rare\nYou cannot use this item. Its stats will be ignored\n--------\nNome\nWithered Wand\n--------\nItem Level: 70");
  assert.deepEqual([blocked.name, blocked.base], ["Nome", "Withered Wand"]);
});

test("marca os mods do item no tier certo e avisa o que nao achou", () => {
  const item = parseItem(
    text("Wands", "Rare", ["Doom Bite", "Withered Wand"], 82, [
      "--------", '{ Fractured Prefix Modifier "Frostbound" (Tier: 1) — Damage, Elemental, Cold }', "Gain 29(28-30)% of Damage as Extra Cold Damage (fractured)",
      "(explicacao", "em duas linhas)", '{ Suffix Modifier "of the Apt" (Tier: 4) }', "20% reduced Attribute Requirements",
      '{ Suffix Modifier "of Nada" (Tier: 1) }', "Texto que nao existe 7",
    ].join("\r\n")),
  );
  assert.equal(item.advanced, true);
  const sections = load("Wands").sections;
  const found = matchMods(item, sections);
  assert.deepEqual(found.map((f) => f.at && [f.at.section, f.at.tier + 1]), [["normal", 1], ["normal", 4], null]);
  const g = sections.find((s) => s.key === "normal").groups[found[0].at.group];
  assert.equal(g.tiers[0].names[0], "Frostbound");
});

test("marca os mods de um item em portugues", () => {
  const sections = load("Wands").sections;
  const normal = sections.find((s) => s.key === "normal");
  const gi = normal.groups.findIndex((g) => g.tiers.length > 5 && /more Spell Damage$/.test(g.tiers[0].en[0]));
  const t = normal.groups[gi].tiers[2];
  const line = t.pt[0].replace(/\((\d+)–(\d+)\)/, "$1($1-$2)");
  const item = parseItem(textPt("Varinhas", "Raro", ["Nome", "Varinha"], 82, `--------\r\n{ Modificador de Prefixo "${t.ptNames[0]}" (Nível: 3) — Dano }\r\n${line}`));
  assert.deepEqual(matchMods(item, sections)[0].at, { section: "normal", group: gi, tier: 2 });
});

// ---------- Dados salvos ----------

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "mods-"));
const saved = (dir, id, data) => fs.writeFileSync(path.join(dir, id + ".json"), JSON.stringify({ id, version: MODS_VERSION, ptOk: true, sections: [], ...data }));
function makeWiki(fetchImpl, bundled = tmp()) {
  const w = new Wiki({ cacheDir: tmp(), bundledIndex: "", bundledMods: bundled, fetchImpl });
  fs.mkdirSync(w.pagesDir, { recursive: true });
  w.index = { updatedAt: 1000, entries: [] };
  return w;
}
const offline = async () => {
  throw new Error("sem internet");
};

test("mods: usa a copia do app sem internet e recusa tipo desconhecido", async () => {
  const dir = tmp();
  saved(dir, "Wands", { savedAt: 2000 });
  const w = makeWiki(offline, dir);
  assert.equal((await w.getMods("Wands")).source, "cache");
  assert.equal((await w.getMods("Wands", true)).source, "old");
  await assert.rejects(w.getMods("Bows"), /Sem conexão/);
  for (const bad of ["../x", "Ignite", undefined]) await assert.rejects(w.getMods(bad), /desconhecido/);
});

test("mods: copia velha e renovada, salva no PC, e o portugues com erro e tentado de novo", async () => {
  const dir = tmp();
  saved(dir, "Wands", { savedAt: 500 });
  let ptOk = false;
  const urls = [];
  const w = makeWiki(async (u) => {
    urls.push(u);
    if (u.includes("/pt/") && !ptOk) return new Response("", { status: 500 });
    return new Response(page({ normal: [mod("A", 1, u.includes("/pt/") ? "+5 de mana" : "+5 to Mana")] }));
  }, dir);
  const [a, b] = await Promise.all([w.getMods("Wands"), w.getMods("Wands")]);
  assert.equal(a, b);
  assert.deepEqual([a.source, a.stale, urls.length], ["cache", true, 0]); // mostra a salva na hora e pede a nova
  const f = await w.getMods("Wands", true);
  assert.deepEqual([f.source, f.ptOk, urls.length], ["site", false, 2]);
  ptOk = true;
  assert.deepEqual((await w.getMods("Wands")).sections[0].groups[0].tiers[0].pt, ["+5 de mana"]);
  assert.equal((await w.getMods("Wands")).source, "cache");
  assert.equal(urls.length, 4);
});

test("mods: pagina em formato novo nao estraga a copia salva", async () => {
  const dir = tmp();
  saved(dir, "Wands", { savedAt: 500, marca: "velha" });
  const w = makeWiki(async () => new Response("<html>mudou</html>"), dir);
  const r = await w.getMods("Wands", true);
  assert.deepEqual([r.source, r.marca], ["old", "velha"]);
  assert.equal(fs.readdirSync(w.pagesDir).length, 0);
});

// ---------- Teclado (nenhuma tecla e enviada aqui) ----------

test("tecla dos detalhes vem da configuracao do jogo, com Alt como padrao", () => {
  const docs = tmp();
  assert.equal(game.detailsKey(docs), 0x12);
  const dir = path.join(docs, "My Games", "Path of Exile 2");
  fs.mkdirSync(dir, { recursive: true });
  const ini = path.join(dir, "poe2_production_Config.ini");
  fs.writeFileSync(ini, "[ACTION_KEYS]\r\nshow_advanced_item_descriptions=16\r\n");
  assert.equal(game.detailsKey(docs), 16);
  fs.writeFileSync(ini, "show_advanced_item_descriptions=99999\r\n");
  assert.equal(game.detailsKey(docs), 0x12);
});

test("formato da tecla para o Windows", { skip: !game.available() }, () => {
  const b = game.keyInput(0x43, true);
  assert.deepEqual([b.length, b.readUInt32LE(0), b.readUInt16LE(8), b.readUInt32LE(12)], [40, 1, 0x43, 2]);
  assert.equal(game.keyInput(0x43, false).readUInt32LE(12), 0);
});

test("Marcas de Sangue, runas separadas e listas novas do site aparecem", () => {
  const rune = (str) => ({ type: "socketable", Level: 1, ModGenerationTypeID: 0, Name: "Runa", str, mod_no: [], fossil_no: [], DropChance: 0 });
  const view = (bm, title) => ({
    config: { novidade: { title } }, normal: [mod("A", 1, "+5 to Mana")],
    bloodmark: [mod("of Blood", 65, bm, { ModGenerationTypeID: "2", mod_no: ["conquerors_maraketh", "Gem"] })],
    Rune: [rune("+10 to Mana")], SoulCore: [rune("+20 to Life")], novidade: [mod("N", 1, "+7 to Life")], elder: [mod("Velho", 1, "PoE1 1")],
  });
  const out = mergeMods(readMods(page(view("+3 to Life", "<a>New Thing</a>"))), readMods(page(view("+3 de vida", "Coisa Nova"))));
  assert.deepEqual(out.map((s) => [s.key, s.groups.length]), [["normal", 1], ["bloodmark", 1], ["socketable", 2], ["novidade", 1]]);
  assert.deepEqual([out[1].title, out[1].groups[0].gen, out[1].groups[0].tags], ["Marcas de Sangue", 2, ["Gem"]]);
  assert.deepEqual([out[3].title, out[3].en], ["Coisa Nova", "New Thing"]);
  for (const id of ["Belts", "Rings", "Wands"]) assert.ok(load(id).sections.some((s) => s.key === "bloodmark"), id);
});

test("escudos usam a pagina propria e a classe nova do jogo", async () => {
  const urls = [];
  const w = makeWiki(async (u) => (urls.push(u), new Response(page({ normal: [mod("A", 1, "+5 to Mana")] }))));
  await w.getMods("Shields_str_int");
  assert.deepEqual(urls.map((u) => u.split("/").pop()), ["Crest_Shields", "Crest_Shields"]);
  assert.equal(catOf(text("Tower Shields", "Normal", ["Base Nova"], 80, "--------\r\nArmour: 50")), "Shields_str");
});

test("lista de busca velha se renova sozinha, uma vez, e nao quebra sem internet", async () => {
  const w = makeWiki(offline);
  let n = 0;
  w.updateIndex = async () => { n++; throw new Error("x"); };
  assert.equal(await w.refreshIfOld(), null);
  assert.equal(await w.refreshIfOld(), null);
  assert.equal(n, 1); // falhou: espera 1 h
  w.autoAt = 0;
  w.updateIndex = async () => (w.index = { updatedAt: Date.now(), entries: [] });
  assert.ok(await w.refreshIfOld());
  w.autoAt = 0;
  assert.equal(await w.refreshIfOld(), null); // ja esta nova
});
