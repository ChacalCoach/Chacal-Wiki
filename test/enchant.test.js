"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { parseItem } = require("../src/item");
const { indexStats, matchStats, buildQuery, planDefaults } = require("../src/trade");

const S = (type, id, text) => ({ id: `${type}.${id}`, text, type });
const index = indexStats({ result: [{ entries: [
  S("explicit", "sp", "# to Spirit"), S("enchant", "sp", "# to Spirit"), S("explicit", "life", "# to maximum Life"), S("enchant", "cook", "Allocates Cooked"),
  S("implicit", "sp", "# to Spirit"), S("enchant", "arm", "#% increased Armour (local)"),
] }] });
const HELM = (head, extra = "") => `Item Class: Helmets\r\nRarity: Rare\r\nHate Crown\r\nIron Crown\r\n--------\r\nArmour: 100 (augmented)\r\n--------\r\nItem Level: 80\r\n--------\r\n${head}\r\n--------\r\n{ Prefix Modifier "Rotund" (Tier: 3) — Life }\r\n+90(85-99) to maximum Life\r\n--------\r\nCorrupted${extra}`;

test("mod da corrupcao e lido, vai para o tipo enchant do trade e comeca marcado", () => {
  const it = parseItem(HELM("{ Corruption Enhancement }\r\n+27(20-30) to Spirit (enchant)"));
  assert.deepStrictEqual(it.enchants, [{ lines: ["+27 to Spirit"], rolls: [[[27, 20, 30]]], corruption: true }]);
  assert.strictEqual(it.corrupted, true);
  assert.strictEqual(it.implicits.length, 0);
  assert.strictEqual(it.mods.length, 1);
  const mods = matchStats(it, index, "armour.helmet");
  assert.deepStrictEqual(mods.map((m) => [m.kind, m.id, m.value]), [["corruption", "enchant.sp", 27], ["prefix", "explicit.life", 90]]);
  const plan = { rarity: "rare", category: "armour.helmet", defs: [], mods };
  assert.deepStrictEqual(planDefaults(plan).mods.map((m) => [m.on, m.min]), [[true, 24], [true, 81]]);
  assert.deepStrictEqual(buildQuery(plan).query.stats[0].filters.map((f) => [f.id, f.value]), [["enchant.sp", { min: 24 }], ["explicit.life", { min: 81 }]]);
});
test("corrompido duas vezes: os dois mods; mod local", () => {
  const it = parseItem(HELM("{ Corruption Enhancement }\r\n+27(20-30) to Spirit\r\n{ Corruption Enhancement }\r\n20(15-25)% increased Armour").replace(/Corrupted$/, "Twice Corrupted"));
  assert.deepStrictEqual(matchStats(it, index, "armour.helmet").map((m) => m.id), ["enchant.sp", "enchant.arm", "explicit.life"]);
});
test("jogo em portugues", () => {
  const it = parseItem("Classe do Item: Elmos\r\nRaridade: Raro\r\nX\r\nCoroa\r\n--------\r\nNível do Item: 80\r\n--------\r\n{ Melhoria de Corrupção }\r\n+27(20-30) de espírito\r\n--------\r\nCorrompido");
  assert.deepStrictEqual(it.enchants.map((e) => [e.lines, e.corruption]), [[["+27 de espírito"], true]]);
});
test("encantamento do amuleto (com e sem cabecalho) aparece desmarcado; runa continua fora", () => {
  for (const head of ["Allocates Cooked (enchant)", "{ Enhancement }\r\nAllocates Cooked"]) {
    const it = parseItem(HELM(head + "\r\n--------\r\n18% increased Armour (rune)").replace("Helmets", "Amulets"));
    const mods = matchStats(it, index, "accessory.amulet");
    assert.deepStrictEqual(mods.map((m) => [m.kind, m.id]), [["enchant", "enchant.cook"], ["prefix", "explicit.life"]]);
    assert.deepStrictEqual(planDefaults({ rarity: "rare", mods }).mods.map((m) => m.on), [false, true]);
  }
});
test("anuncio mostra o mod da corrupcao antes dos outros, com os tiers alinhados", () => {
  const { slimListing } = require("../src/trade");
  const l = slimListing({ id: "a", listing: {}, item: { corrupted: true, enchantMods: [{ description: "+26 to [Spirit|Spirit]", mods: [{ magnitudes: [] }] }], explicitMods: [{ description: "+92 to maximum Mana", mods: [{ tier: "P4" }] }] } });
  assert.deepStrictEqual([l.mods, l.tiers], [["+26 to Spirit", "+92 to maximum Mana"], ["", "P4"]]);
});
