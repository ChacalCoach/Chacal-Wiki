"use strict";
const test = require("node:test");
const assert = require("node:assert");
const lf = require("../src/lootfilter");

const SAMPLE = `#name:Teste
Show # $type->currency->leveling $tier->rare
	Class == "Stackable Currency"
	BaseType == "Regal Orb"
	AreaLevel <= 64
	SetFontSize 30
Show # $type->currency $tier->a
	Class == "Stackable Currency"
	BaseType == "Orb of Annulment" "Greater Chaos Orb"
	SetFontSize 45
	SetTextColor 255 255 255 255
	SetBackgroundColor 245 105 90 255
	PlayEffect Red
	MinimapIcon 0 Red Circle
Show # $type->currency $tier->c
	BaseType == "Regal Orb" "Orb of Alchemy"
	SetFontSize 42
	SetBackgroundColor 245 139 87 255
Show # $type->uniques $tier->t1
	Rarity Unique
	BaseType == "Sekhema Sandals"
	SetFontSize 45
`;

test("le itens, tiers e ignora regras da campanha", () => {
  const p = lf.parseFilter(SAMPLE);
  assert.strictEqual(p.name, "Teste");
  const m = lf.buildModel(p);
  assert.strictEqual(m.items.get("Regal Orb").tier, "c");
  assert.strictEqual(m.items.get("Orb of Annulment").style.effect.color, "Red");
  assert.deepStrictEqual(m.tiers.get("currency").map((t) => t.tier), ["a", "c"]);
  assert.strictEqual(m.items.get("Sekhema Sandals").cat, "uniques");
});

test("gera filtro com ajustes no topo e o original inteiro", () => {
  const m = lf.buildModel(lf.parseFilter(SAMPLE));
  const ov = lf.cleanOverrides({ "Orb of Alchemy": { hide: true }, "Regal Orb": { tier: "a" }, "Sekhema Sandals": { style: { font: 30 } }, 'Mal"vado': { hide: true }, Desconhecido: { hide: true } }, m);
  assert.deepStrictEqual(Object.keys(ov), ["Orb of Alchemy", "Regal Orb", "Sekhema Sandals"]);
  const { text, count } = lf.makeFilter(SAMPLE, m, ov);
  assert.strictEqual(count, 3);
  assert.ok(text.endsWith(SAMPLE));
  assert.match(text, /Hide # ajuste[^\n]*\n\tBaseType == "Orb of Alchemy"/);
  assert.match(text, /BaseType == "Regal Orb"\n\tSetFontSize 45\n\tSetTextColor 255 255 255 255/);
  assert.match(text, /BaseType == "Sekhema Sandals"\n\tRarity Unique\n\tSetFontSize 30/);
});

test("valores fora do limite sao cortados", () => {
  const ov = lf.cleanOverrides({ X: { style: { font: 999, text: [300, -5, 10], sound: { id: 99, vol: 9999 }, effect: { color: "Rainbow" } } } });
  assert.deepStrictEqual(ov.X.style, { font: 45, text: [255, 0, 10, 255], sound: { id: 16, vol: 300 } });
});

const GROUPS = `#name:Grupos
Show # $type->decorators->rareeg $tier->x
	Rarity Rare
	AreaLevel >= 65
	SetBackgroundColor 80 80 80 190
	Continue
Hide # $type->hidelayer $tier->raresendgame
	Rarity Rare
	Class == "Rings" "Gloves"
	AreaLevel >= 65
	SetFontSize 18
	SetBackgroundColor 20 20 0 0
Show # $type->waystones $tier->decomap1
	WaystoneTier >= 15
	Class == "Waystones"
	SetFontSize 42
	Continue
Show # $type->waystones $tier->t15
	WaystoneTier >= 15
	Class == "Waystones"
	PlayEffect Red
`;

test("equipamentos e waystones: visual do filtro, mostrar o escondido e esconder por nivel", () => {
  const m = lf.buildModel(lf.parseFilter(GROUPS));
  const rings = m.items.get("@gear:rare:Rings");
  assert.strictEqual(rings.show, false);
  assert.strictEqual(m.items.get("@gear:rare:Boots").show, true);
  assert.deepStrictEqual(m.items.get("@gear:rare:Boots").style.bg, [80, 80, 80, 190]);
  const w16 = m.items.get("@way:16");
  assert.strictEqual(w16.style.font, 42);
  assert.strictEqual(w16.style.effect.color, "Red");
  assert.strictEqual(m.items.get("@way:3").style.effect, null);
  const ov = lf.cleanOverrides({ "@gear:rare:Rings": { show: true }, "@gear:magic:Gloves": { hide: true, below: 75 }, "@way:16": { hide: true, below: 50 } }, m);
  assert.strictEqual(ov["@way:16"].below, undefined);
  const { text, count } = lf.makeFilter(GROUPS, m, ov);
  assert.strictEqual(count, 3);
  assert.match(text, /Show # ajuste do Chacal Wiki\n\tRarity Rare\n\tClass == "Rings"\n\tSetFontSize 32\n/);
  assert.match(text, /Hide # ajuste do Chacal Wiki\n\tRarity Magic\n\tClass == "Gloves"\n\tItemLevel < 75\n/);
  assert.match(text, /\tClass == "Waystones"\n\tWaystoneTier == 16\n\tSetFontSize 18/);
  assert.ok(text.endsWith(GROUPS));
});

const BASES = `#name:Bases
Show # $type->ut->rare $tier->gear2b
	UnidentifiedItemTier >= 2
	Rarity Rare
	BaseType == "Vaal Gloves" "Gold Ring"
	AreaLevel >= 65
	SetFontSize 40
Hide # $type->hidelayer $tier->raresendgame
	Rarity Rare
	Class == "Rings" "Gloves"
	AreaLevel >= 65
	SetFontSize 18
`;

test("bases de equipamento: destaque do filtro, ajuste por base antes do tipo", () => {
  const bases = new Map([["Gloves", ["Vaal Gloves", "Rope Cuffs"]], ["Rings", ["Gold Ring", "Iron Ring"]]]);
  const m = lf.buildModel(lf.parseFilter(BASES), bases);
  const vaal = m.items.get("@base:rare:Gloves:Vaal Gloves");
  assert.strictEqual(vaal.hl, true);
  assert.strictEqual(vaal.show, true);
  assert.strictEqual(vaal.style.font, 40);
  assert.strictEqual(vaal.group, "@gear:rare:Gloves");
  const rope = m.items.get("@base:rare:Gloves:Rope Cuffs");
  assert.strictEqual(rope.hl, false);
  assert.strictEqual(rope.show, false);
  assert.strictEqual(m.items.get("@base:magic:Gloves:Vaal Gloves").hl, false);
  // Sem lista de bases continua como antes
  assert.ok(!lf.buildModel(lf.parseFilter(BASES)).items.has("@base:rare:Gloves:Vaal Gloves"));
  const ov = lf.cleanOverrides({ "@gear:rare:Gloves": { hide: true }, "@base:rare:Gloves:Rope Cuffs": { show: true }, "@base:rare:Rings:Iron Ring": { hide: true, below: 80 }, "@base:rare:Gloves:Nada": { hide: true } }, m);
  assert.strictEqual(ov["@base:rare:Rings:Iron Ring"].below, 80);
  assert.strictEqual(ov["@base:rare:Gloves:Nada"], undefined);
  const { text, count } = lf.makeFilter(BASES, m, ov);
  assert.strictEqual(count, 3);
  const a = text.indexOf('BaseType == "Rope Cuffs"'), b = text.indexOf('Class == "Gloves"\n\tSetFontSize 18');
  assert.ok(a > 0 && b > a, "a base vem antes do tipo");
  assert.match(text, /Show # ajuste do Chacal Wiki\n\tRarity Rare\n\tClass == "Gloves"\n\tBaseType == "Rope Cuffs"\n\tSetFontSize 32\n/);
  assert.match(text, /\tBaseType == "Iron Ring"\n\tItemLevel < 80\n/);
  assert.ok(text.endsWith(BASES));
});
