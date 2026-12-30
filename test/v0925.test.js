"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const lf = require("../src/lootfilter");

const CLS = `Show # $type->maplike->special $tier->superkeys
\tClass == "Pinnacle Keys"
\tSetFontSize 44
Show # $type->maplike->special $tier->logbookshigh
\tClass == "Expedition Logbook"
\tSetFontSize 45
\tSetTextColor 255 0 0 255
`;
const bases = new Map([["Pinnacle Keys", ["Primary Calamity Fragment"]]]);

test("Logbook citado so pela classe aparece na lista e aceita ajuste", () => {
  const m = lf.buildModel(lf.parseFilter(CLS), bases);
  const it = m.items.get("Expedition Logbook");
  assert.deepEqual([it.cat, it.tier, it.show, it.style.font, it.style.text], ["fragments", "logbookshigh", true, 45, [255, 0, 0, 255]]);
  assert.equal(m.items.get("Primary Calamity Fragment").tier, "superkeys");
  const ov = lf.cleanOverrides({ "Expedition Logbook": { hide: true } }, m);
  const out = lf.makeFilter(CLS, m, ov);
  assert.equal(out.count, 1);
  assert.match(out.text, /^Hide # ajuste do Chacal Wiki\n\tBaseType == "Expedition Logbook"\n/m);
  assert.ok(out.text.endsWith(CLS)); // o filtro original vai inteiro
});

test("Logbook citado pelo nome vale a regra do nome, tambem em Fragmentos", () => {
  const m = lf.buildModel(lf.parseFilter(`Show # $type->xenotiering $tier->s\n\tBaseType == "Expedition Logbook"\n\tSetFontSize 40\n` + CLS), bases);
  const it = m.items.get("Expedition Logbook");
  assert.deepEqual([it.cat, it.tier, it.style.font], ["fragments", "s", 40]);
});

test("filtro que nao fala do Logbook nao ganha o item", () => {
  const m = lf.buildModel(lf.parseFilter(`Show # $type->currency $tier->s\n\tBaseType == "Mirror of Kalandra"\n`), bases);
  assert.ok(!m.items.has("Expedition Logbook") && !m.items.has("Primary Calamity Fragment"));
});
