"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const { cleanSpec } = require("../src/regexTab");
const { numberAlts, factor } = require("../src/rxsolve");
const { tab, make, finds, file } = require("./regex.ajuda");

const WAY = (o = {}) => `Item Class: Waystones
Rarity: ${o.rarity || "Rare"}
Desolate Route
Waystone (Tier ${o.tier || 15})
--------
Revives Available: ${o.revives ?? 2} (augmented)
Pack Size: +${o.pack || 34}% (augmented)
Item Rarity: +${o.iir || 17}% (augmented)
Monster Rarity: +${o.monster || 32}% (augmented)
Monster Effectiveness: +${o.effect || 45}% (augmented)
Waystone Drop Chance: +${o.drop || 75}% (augmented)
--------
Item Level: 80
--------
${(o.mods || ["28% increased Monster Damage", "Monsters fire 2 additional Projectiles"]).join("\n")}
--------
Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.${o.corrupted ? "\n--------\nCorrupted" : ""}`;

test("numeros: a menor lista de faixas, conferida valor por valor", () => {
  for (const [lo, hi, max] of [[15, 299, 299], [5, 16, 16], [120, 299, 299], [65, 82, 100], [1, 9, 60], [37, 299, 299]]) {
    for (const tight of [0, 1, 2]) {
      const re = new RegExp("^(" + numberAlts(lo, hi, 0, max, "\\d", tight).join("|") + ")$");
      for (let v = 0; v <= max; v++) assert.strictEqual(re.test(String(v)), v >= lo && v <= hi, `${v} em ${lo}-${hi} (${tight})`);
    }
  }
  assert.deepStrictEqual(factor(["s: ri", "s: am", "s: be"]), ["s: (ri|am|be)"]);
  assert.deepStrictEqual(factor(["y: r", "y: m"]), ["y: [mr]"]);
});

test("waystones: numeros do topo, tier, revives e estado", async () => {
  for (const [key, field] of [["rarity", "iir"], ["pack", "pack"], ["monster", "monster"], ["effect", "effect"], ["drop", "drop"]]) {
    for (const min of [15, 20, 37, 100, 120]) {
      const s = await make("waystones", "", { num: { [key]: { min } } });
      for (const v of [1, 9, 14, 15, 19, 20, 36, 37, 99, 100, 119, 120, 199, 200, 285]) assert.strictEqual(finds(s, WAY({ iir: 1, pack: 1, monster: 1, effect: 1, drop: 1, [field]: v })), v >= min, `${s} com ${v}`);
    }
  }
  for (const [a, b] of [[15, null], [16, null], [5, null], [11, 14], [null, 10]]) {
    const s = await make("waystones", "", { num: { tier: { min: a, max: b } } });
    for (let t = 1; t <= 16; t++) assert.strictEqual(finds(s, WAY({ tier: t })), t >= (a || 1) && t <= (b || 16), `${s} tier ${t}`);
  }
  for (const [a, b] of [[5, null], [null, 0], [null, 5], [2, 4]]) {
    const s = await make("waystones", "", { num: { revives: { min: a, max: b } } });
    for (let r = 0; r <= 6; r++) assert.strictEqual(finds(s, WAY({ revives: r })), r >= (a || 0) && r <= (b ?? 6), `${s} revives ${r}`);
  }
  assert.ok(finds(await make("waystones", "", { corrupted: 1 }), WAY({ corrupted: true })));
  assert.ok(!finds(await make("waystones", "", { corrupted: 1 }), WAY()));
  assert.ok(!finds(await make("waystones", "", { corrupted: -1 }), WAY({ corrupted: true })));
  assert.ok(finds(await make("waystones", "", { delirious: 1 }), WAY({ mods: ["Players in Area are 30% Delirious"] })));
});

test("quero e nao quero juntos, qualquer um, todos, prefixo e sufixo", async () => {
  const poison = "Monsters have #% chance to Poison on Hit", flask = "Players gain #% reduced Flask Charges", abyss = "Abysses lead to an Abyssal Boss", fire = "Monsters deal #% of Damage as Extra Fire";
  const real = { [poison]: "Monsters have 30% chance to Poison on Hit", [flask]: "Players gain 33% reduced Flask Charges", [abyss]: abyss, [fire]: "Monsters deal 17% of Damage as Extra Fire" };
  const any = await make("waystones", "", { want: { [abyss]: 0, [fire]: 0 }, avoid: [poison, flask] });
  const all = await make("waystones", "", { mode: "all", want: { [abyss]: 0, [fire]: 0 } });
  const w = (...m) => WAY({ mods: m.map((x) => real[x]) });
  assert.ok(finds(any, w(abyss)) && finds(any, w(fire)) && !finds(any, w(fire, poison)) && !finds(any, w(abyss, flask)) && !finds(any, WAY()));
  assert.ok(finds(all, w(abyss, fire)) && !finds(all, w(abyss)) && !finds(all, w(fire)));
  const both = await make("items", "Rings", { mode: "both", want: { "+# to maximum Life": 0, "+# to maximum Mana": 0, "+#% to Fire Resistance": 0 } });
  assert.ok(finds(both, "+50 to maximum Mana\n+20% to Fire Resistance") && !finds(both, "+50 to maximum Mana\n+60 to maximum Life") && !finds(both, "+20% to Fire Resistance"));
});

test("vendedor: classe, raridade, nivel e velocidade", async () => {
  const item = (o) => `Item Class: ${o.cls || "Boots"}\nRarity: ${o.rar || "Rare"}\nHate Pelt\nRough Greaves\n--------\nArmour: 45\n--------\nRequires: Level ${o.lvl || 20}, 70 Str\n--------\nItem Level: ${o.ilvl || 30}\n--------\n${o.mod || "10% increased Movement Speed"}`;
  const s = await make("vendor", "", { classes: ["Boots", "Rings"], rarity: ["rare", "magic"], num: { clvl: { max: 60 } }, want: { move: 25 } });
  const speed = (n) => ({ mod: `${n}% increased Movement Speed` });
  assert.ok(finds(s, item(speed(25))) && finds(s, item(speed(35))) && finds(s, item({ ...speed(30), cls: "Rings", rar: "Magic" })));
  assert.ok(!finds(s, item(speed(20))) && !finds(s, item({ ...speed(30), cls: "Gloves" })) && !finds(s, item({ ...speed(30), rar: "Normal" })) && !finds(s, item({ ...speed(30), lvl: 61 })) && !finds(s, item({ ...speed(30), lvl: 75 })));
  const l = await make("vendor", "", { num: { ilvl: { min: 65, max: 82 } } });
  for (let v = 1; v <= 100; v++) assert.strictEqual(finds(l, item({ ilvl: v, lvl: 70 })), v >= 65 && v <= 82, `${l} ilvl ${v}`);
});

test("cada classe de item acha so ela, em EN e PT", async () => {
  const ctx = await tab.context("vendor", "");
  for (const [lang, head] of [["en", "Item Class: "], ["pt", "Classe do Item: "]]) {
    for (const c of ctx.classes) {
      const s = await make("vendor", "", { classes: [c.id] }, lang);
      assert.deepStrictEqual(ctx.classes.filter((x) => finds(s, head + x[lang])).map((x) => x.id), [c.id], s);
    }
  }
});

// Tamanho que o poe2.re gera para a mesma escolha (medido em 30/12/2026, jogo em ingles)
test("nunca maior que a busca do site", async () => {
  const cases = [
    ["waystones", { num: { tier: { min: 15 } } }, 12], ["waystones", { num: { tier: { min: 16 } } }, 9], ["waystones", { num: { rarity: { min: 15 } } }, 30], ["waystones", { corrupted: 1 }, 4], ["waystones", { corrupted: -1 }, 5], ["waystones", { delirious: 1 }, 5],
    ["waystones", { num: { revives: { min: 5 } } }, 10], ["waystones", { num: { revives: { max: 5 } } }, 11],
    ["vendor", { want: { quality: 0 } }, 7], ["vendor", { want: { sockets: 0 } }, 7], ["vendor", { want: { move: 30 } }, 12 + 1 /* a do site so acha 30%; a nossa acha 30% e 35% */], ["vendor", { want: { d_phys: 0 } }, 22], ["vendor", { want: { spirit: 0 } }, 6], ["vendor", { want: { life: 0 } }, 12], ["vendor", { want: { mana: 0 } }, 10], ["vendor", { want: { d_spell: 0 } }, 10],
    ["vendor", { want: { lvl_minion: 0 } }, 18], ["vendor", { want: { lvl_melee: 0 } }, 17], ["vendor", { want: { lvl_spell: 0 } }, 18], ["vendor", { want: { lvl_fire: 0 } }, 17], ["vendor", { want: { lvl_proj: 0 } }, 18], ["vendor", { want: { str: 0 } }, 15], ["vendor", { want: { int: 0 } }, 15],
    ["vendor", { rarity: ["rare"] }, 6], ["vendor", { classes: ["Rings"] }, 7], ["vendor", { classes: ["One_Hand_Maces"] }, 12], ["vendor", { classes: ["Two_Hand_Axes"] }, 12], ["vendor", { classes: ["Tower_Shields", "Targes", "Crest_Shields"] }, 17], ["vendor", { classes: ["Wands"] }, 8],
    ["relics", { want: { "#% increased maximum Life": 0, "#% increased maximum Honour": 0, "#% increased Movement Speed": 0, "Bosses take #% increased Damage": 0, "Monsters take #% increased Damage": 0, "+#% to Honour Resistance": 0, "#% chance to Avoid gaining an Affliction": 0, "#% reduced Merchant Prices": 0, "Restore # Honour on room completion": 0 } }, 55],
    ["waystones", { num: { tier: { min: 5 } } }, 30], ["tablets", { num: { uses: { min: 10 } } }, 15],
    ...Object.entries({ res_fire: 8, res_cold: 8, res_light: 8, res_chaos: 8, aspd: 8, cspd: 8, d_chaos: 11, rarity: 8, dex: 13, lvl_any: 12, lvl_trap: 17 }).map(([id, n]) => ["vendor", { want: { [id]: 0 } }, n]),
    // Fogo, frio, raio e elemental ficam fora: a do site e menor, mas nao acha "#% increased" nem "Gain as Extra"
  ];
  const worse = [];
  for (const [kind, spec, site] of cases) {
    const s = await make(kind, "", spec);
    if (!s || s.length > site) worse.push([JSON.stringify(spec), s, s.length, site]);
  }
  assert.deepStrictEqual(worse, []);
});

test("salvar, trocar de idioma, editar e remover", async () => {
  const spec = { num: { tier: { min: 15 } }, custom: "abc" };
  await assert.rejects(tab.save({ name: "  ", kind: "waystones", spec }, "en"), /Dê um nome/);
  await assert.rejects(tab.save({ name: "x", kind: "waystones", spec: {} }, "en"), /Marque alguma coisa/);
  const { id, list } = await tab.save({ name: " Farm  de T15 ", kind: "waystones", spec }, "en");
  assert.strictEqual(list[0].name, "Farm de T15");
  assert.match(await tab.textOf(id, "en"), /abc$/);
  assert.ok(finds((await tab.textOf(id, "pt")).replace(" abc", ""), "Pedra-guia (Nível 16)"));
  const again = await tab.save({ id, name: "Outro", kind: "waystones", spec }, "en");
  assert.deepStrictEqual(again.list.map((s) => s.name), ["Outro"]);
  assert.deepStrictEqual(tab.remove(id), []);
  await assert.rejects(tab.textOf(id, "en"), /não existe mais/);
  fs.writeFileSync(file, "{quebrado");
  assert.deepStrictEqual(tab.list(), []);
  fs.rmSync(file, { force: true });
  await assert.rejects(tab.context("nada"), /Escolha um tipo/);
  await assert.rejects(tab.context("items", "Waystones_top_tier"), /Escolha um tipo/);
  assert.deepStrictEqual(cleanSpec({ mode: "x", num: { tier: { min: "a", max: -5 } }, want: { a: "7.9" }, corrupted: 9 }).num, { tier: { min: null, max: 0 } });
});
