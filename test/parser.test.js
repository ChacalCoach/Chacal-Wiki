"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { parsePage, mergeLanguages, mergeCards } = require("../src/parser");
const { Wiki } = require("../src/wiki");

const known = new Map([["Ignite", "Keywords"], ["Fire_Damage", "Keywords"], ["Orb", "Stackable Currency"], ["Jewel", "Jewels"], ["Monk", "Ascendancy"]]);
const pageHtml = (body) => `<html><head><title>X - PoE2DB, Path of Exile Wiki</title></head><body>${body}</body></html>`;
const item = (text) => pageHtml(`<div class="newItemPopup"><div>${text}</div></div>`);

test("palavra-chave usa so o quadro dela e cria links internos", () => {
  const card = (v, text) => `<div class="card"><h5 class="card-header"><a href="${v}">${v}</a></h5><div><div class="keyword-body">${text}</div></div></div>`;
  const p = parsePage(pageHtml(card("Outra", "errado") + card("Ignite", 'Causa <a href="Fire_Damage">Fire</a> por 4 s. <a href="https://mau.site">fora</a>')), "Ignite", known, "Keywords");
  assert.equal(p.kind, "keyword");
  assert.deepEqual(p.lines, ["Causa [[Fire_Damage|Fire]] por 4 s. fora"]);
});

test("ignora scripts e dados internos do jogo", () => {
  const p = parsePage(item("Bom<br>stat interno [1000]<br>Id: MapX<br>base_cold_damage_%<script>alert(1)</script>"), "Orb", known, "Stackable Currency");
  assert.deepEqual(p.lines, ["Bom"]);
});

test("pula o simulador de craft", () => {
  const p = parsePage(pageHtml('<div id="ModifiersCalc"><div class="newItemPopup">Crafting Project</div></div><div class="newItemPopup">Joia certa</div>'), "Jewel", known, "Jewels");
  assert.deepEqual(p.lines, ["Joia certa"]);
});

test("ascendencia le as abas e nao so o primeiro quadro", () => {
  const p = parsePage(pageHtml('<div class="newItemPopup">Resumo</div><div class="tab-pane active" id="A"><p>Passiva 1</p><p>Passiva 2</p></div>'), "Monk", known, "Ascendancy");
  assert.deepEqual(p.lines, ["Passiva 1", "Passiva 2"]);
});

test("portugues com numero diferente nao e usado", () => {
  const us = parsePage(item("Cost: 14"), "Orb", known, "");
  assert.equal(mergeLanguages(us, parsePage(item("Custo: 14"), "Orb", known, "")).ptState, "ok");
  assert.equal(mergeLanguages(us, parsePage(item("Custo: 10"), "Orb", known, "")).ptState, "different");
});

const card = (cls, href, name, text) =>
  `<div class="col"><div class="d-flex border-top rounded"><div class="flex-shrink-0"><a href="${href}"><img src="https://cdn.poe2db.tw/image/x.webp"></a></div><div class="flex-grow-1 ms-2"><div><a class="${cls}" href="${href}">${name}</a></div><div>${text}</div></div></div></div>`;
const head = (t) => `<h5 class="card-header">${t}</h5>`;

test("relacionados: junta as abas sem repetir e so aceita paginas do PoE2", () => {
  const html = pageHtml(
    head("Ignite Ref /3") + card("UniqueItem", "/us/Orb", "Unico", "10 de dano") + card("whiteitem", "Item_do_PoE1", "Velho", "x") +
      card("gem_red", "Fire_Damage", "Gema", "Support, Fire") + card("PassiveSkills", "Pequena", "Passiva", "5%") +
      head("Unique /1") + card("UniqueItem", "/us/Orb", "Unico", "10 de dano!") + head("Supported By /1") + card("gem_red", "Fire_Damage", "Gema", "Support, Fire"),
  );
  const p = parsePage(html, "Ignite", known, "Keywords");
  assert.deepEqual(p.cards.map((c) => [c.name, c.group]), [["Unico", "unique"], ["Gema", "support"], ["Passiva", "passive"], ["Gema", "supportedBy"]]);
  assert.deepEqual(p.cards[0].lines, ["10 de dano"]);
  assert.equal(p.cards[0].icon, "https://cdn.poe2db.tw/image/x.webp");
});

test("relacionados: portugues conferido bloco por bloco", () => {
  const page = (a, b) => parsePage(pageHtml(card("UniqueItem", "Orb", "A", a) + card("gem_red", "Fire_Damage", "B", b)), "Ignite", known, "Keywords").cards;
  const m = mergeCards(page("10 damage", "5 fire"), page("10 de dano", "7 de fogo"));
  assert.deepEqual(m.map((c) => !!c.pt), [true, false]);
  assert.deepEqual(mergeCards(page("1", "2"), null).map((c) => c.pt), [null, null]);
});

const entries = Array.from({ length: 3000 }, (_, i) => ["P" + i, "P" + i, "P" + i, i ? "Keywords" : "Support Gems"]);

test("recusa a lista do PoE1 e lista incompleta", () => {
  Wiki.checkIndex(entries);
  assert.throws(() => Wiki.checkIndex([...entries, ["H", "H", "H", "Heist Targets"]]), /PoE1/);
  assert.throws(() => Wiki.checkIndex(entries.slice(0, 10)));
});

test("salva a pagina, usa a copia sem internet e recusa pagina desconhecida", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wiki-"));
  const bundledIndex = path.join(dir, "base.json");
  fs.writeFileSync(bundledIndex, JSON.stringify({ updatedAt: 1, entries: [...entries, ["Waystone_%28Tier_2%29", "W", "W", "Waystones"]] }));
  const asked = [];
  let online = true;
  const w = new Wiki({
    cacheDir: path.join(dir, "c"),
    bundledIndex,
    fetchImpl: async (u) => {
      if (!online) throw new Error("rede");
      asked.push(u);
      return new Response(item("Texto 1"));
    },
  });
  await w.init();
  const v = "Waystone_%28Tier_2%29";
  assert.equal((await w.getPage(v)).source, "site");
  assert.deepEqual(asked, [`https://poe2db.tw/us/${v}`, `https://poe2db.tw/pt/${v}`]);
  online = false;
  assert.equal((await w.getPage(v)).source, "cache");
  assert.equal((await w.getPage(v, true)).source, "old");
  await assert.rejects(w.getPage("P5"), /Sem conexão/);
  await assert.rejects(w.getPage("../x"), /desconhecida/);
  await assert.rejects(w.getIcon("https://exemplo.com/a.png"), /não permitida/);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------- 0.3.0 ----------
const { readLevel } = require("../src/sections");
const { parseHtml } = require("../src/text");
const { mergeSections } = require("../src/parser");
const levelHtml = (life, dmg) => `<div class="row"><div class="border p-2"><div class="th">Level</div><div>31</div></div><div class="border p-2"><div class="th">Life</div><div><span data-bs-toggle="tooltip" title="10(Base Stat) * 6(Monster Multiplier)">${life}</span></div></div></div>
<div class="col-monster"><div class="TitleBar">GSKingSandWhip</div><div class="Stats"><div>Deals ${dmg} Damage</div><div><span class="secondary">internal thing [5]</span></div></div></div>`;
const monsterHtml = (id, life) => `<div class="newItemPopup monsterUniquePopup"><div class="itemHeader">Boss</div><div class="content"><div>Humanoid</div><img alt="IconEnemyResistanceColdWeak" src="https://cdn.poe2db.tw/image/a.webp"></div></div>
<table><tr><th>Spectre<td><i class="fa-solid fa-xmark"></i><tr><th>Area<td>Dreadnought<tr><th>Tags<td>human</table>
<div class="border p-2"><div class="th">Life</div><div>${life}%</div></div>
<div class="border p-2"><div class="th">Resistance</div><div><span data-bs-toggle="tooltip" title="Normal 30%&lt;br&gt;"><img alt="IconEnemyResistanceFire">45%</span></div></div>
<div id="MonsterLevelSkill${id}">${levelHtml("3,822", "10 to 20")}</div>`;

test("monstro: le todas as versoes, resistencias, status e habilidades com tags abertas", () => {
  const p = parsePage(pageHtml(monsterHtml(11, 600) + monsterHtml(22, 608)), "Boss", new Map([["Boss", "Monster"]]), "Monster");
  assert.deepEqual(p.extra.monsters.map((m) => m.id), ["11", "22"]);
  const m = p.extra.monsters[1];
  assert.deepEqual(m.fields, [["Spectre", "✕"], ["Area", "Dreadnought"], ["Tags", "human"]]);
  assert.equal(m.stats.find((s) => s.name === "Life").v, "608%");
  assert.deepEqual(m.stats.find((s) => s.name === "Resistance").res.map((r) => [r.el, r.v]), [["Fire", "45%"]]);
  assert.deepEqual([m.traits[0].t, m.traits[0].s], ["ResistanceCold", "Weak"]);
  assert.equal(m.level.skills[0].name, "King Sand Whip");
  assert.deepEqual(m.level.skills[0].raw, ["internal thing [5]"]);
  assert.deepEqual(m.level.skills[0].lines, ["Deals 10 to 20 Damage"]);
});

test("monstro: o portugues nao troca a area pelo nome em ingles", () => {
  const read = (h) => parsePage(pageHtml(h), "Boss", new Map([["Boss", "Monster"]]), "Monster").extra;
  const us = read(monsterHtml(11, 600).replace("<div>Humanoid</div>", "<div>Humanoid</div><div>Area: Dreadnought</div>"));
  const pt = read(monsterHtml(11, 600).replace(">Boss<", ">Chefe<").replace("<div>Humanoid</div>", "<div>Humanoide</div><div>Boss</div>"));
  assert.deepEqual(us.monsters[0].lines, ["Humanoid", "Area: Dreadnought"]);
  assert.deepEqual(mergeSections(us, pt).monsters[0].pt, ["Humanoide"]);
});

test("nivel: portugues da habilidade so entra com os mesmos numeros", () => {
  const us = parsePage(pageHtml(monsterHtml(11, 600)), "Boss", new Map([["Boss", "Monster"]]), "Monster").extra;
  const same = parsePage(pageHtml(monsterHtml(11, 600).replace("Deals 10 to 20 Damage", "Causa 10 a 20 de dano")), "Boss", new Map([["Boss", "Monster"]]), "Monster").extra;
  const other = parsePage(pageHtml(monsterHtml(11, 600).replace("Deals 10 to 20 Damage", "Causa 99 a 100 de dano")), "Boss", new Map([["Boss", "Monster"]]), "Monster").extra;
  assert.deepEqual(mergeSections(us, same).monsters[0].level.skills[0].pt, ["Causa 10 a 20 de dano"]);
  assert.equal(mergeSections(us, other).monsters[0].level.skills[0].pt, null);
  assert.equal(readLevel(parseHtml(levelHtml("188,875", "1 to 2")), new Map()).stats[1].v, "188,875");
});

test("tabelas: tira sobras do PoE1, mods sem peso e tabelas repetidas", () => {
  const card = (title, table) => `<div class="card"><h5 class="card-header">${title} /2</h5>${table}</div>`;
  const mods = "<table><tr><th>Name<th>Description<th>Weight<tr><td>Bom<td>Mais 5%<td>ring 1<br>default 0<tr><td>Teste<td>Mais 9%<td>default 0</table>";
  const misc = "<table><tr><th>Domain<th>Description<th>Weight<tr><td>Jewel<td>Vale<td>strjewel 1<tr><td>Abyss<td>Antigo<td>a 1</table>";
  const ver = "<table><tr><th>Version<th>Changes<tr><td>0.5.0<td>Mudou</table>";
  const html = pageHtml(card("Item mods", mods) + card("Heist Area mods", mods) + card("Delve Area mods", mods) + card("Misc mods", misc) + card("Version history", ver) + card("Version history", ver));
  const { tables } = parsePage(html, "Boss", new Map([["Boss", "Keywords"]]), "Keywords").extra;
  assert.deepEqual(tables.map((x) => [x.title, x.rows.length]), [["Item mods", 1], ["Misc mods", 1], ["Version history", 1]]);
  assert.equal(tables[0].rows[0][0], "Bom");
  assert.equal(tables[1].rows[0][0], "Jewel");
});

test("nivel: recusa pedido invalido, salva, usa a copia e aguenta o site fora do ar", async () => {
  const fs = require("fs"), os = require("os"), path = require("path");
  const { Wiki } = require("../src/wiki");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chacal-nivel-"));
  let online = true, ptOk = false;
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(url);
    if (!online) throw new Error("fora do ar");
    const isLevel = url.includes("/api/monsterLevelSkill");
    if (isLevel && url.includes("/pt/") && !ptOk) return { ok: false, status: 500 };
    const text = isLevel ? JSON.stringify({ code: 200, data: levelHtml("188,875", "1 to 2") }) : pageHtml(monsterHtml(11, 600));
    return { ok: true, status: 200, text: async () => text };
  };
  try {
    const w = new Wiki({ cacheDir: dir, bundledIndex: path.join(__dirname, "..", "data", "index.json"), fetchImpl });
    await w.init();
    const value = "Jamanra%2C_the_Abomination";
    for (const [id, level] of [["11", 0], ["11", 91], ["11", "80"], ["11", 1.5], ["99", 80], ["11&x=1", 80]]) await assert.rejects(w.getLevel(value, id, level));
    assert.equal(asked.filter((u) => u.includes("/api/")).length, 0);
    const first = await w.getLevel(value, "11", 80);
    assert.deepEqual([first.source, first.ptOk, first.stats[1].v, first.skills[0].pt], ["site", false, "188,875", null]);
    ptOk = true; // sem PT na primeira vez: tenta de novo
    assert.equal((await w.getLevel(value, "11", 80)).ptOk, true);
    const n = asked.length;
    assert.equal((await w.getLevel(value, "11", 80)).source, "cache");
    assert.equal(asked.length, n);
    online = false;
    await assert.rejects(w.getLevel(value, "11", 81), /Sem conexão/);
    // "Atualizar página" vence a copia do nivel; sem internet, usa a antiga com aviso
    w.getPage = async () => ({ savedAt: Date.now() + 1000, extra: { monsters: [{ id: "11" }] } });
    assert.equal((await w.getLevel(value, "11", 80)).source, "old");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
