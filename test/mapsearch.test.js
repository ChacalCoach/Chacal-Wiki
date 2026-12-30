"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { tab } = require("./regex.ajuda");
const { indexStats } = require("../src/trade");
const { cleanSpec } = require("../src/regexTab");

const S = (id, text, type = "explicit") => ({ id, text, type });
const index = indexStats({ result: [{ entries: [
  S("explicit.a", "Monsters deal #% of Damage as Extra Cold"), S("explicit.b", "Monsters have #% increased Stun Buildup"),
  S("explicit.c", "Players have #% more Cooldown Recovery Rate"), S("explicit.d", "Area contains # additional Abysses"),
  S("explicit.e", "Players are Marked for Death for # seconds\nafter killing a Rare or Unique monster"), S("enchant.f", "Players in Area are #% Delirious", "enchant"),
] }] });
const COLD = "Monsters deal #% of Damage as Extra Cold", STUN = "Monsters have #% increased Stun Buildup", COOL = "Players have #% less Cooldown Recovery Rate", ABYSS = "Area contains # additional Abysses";
const make = (spec) => tab.market(cleanSpec(spec), index);

test("waystones no trade: numeros, raridade, estado e mods que nao quero", async () => {
  const { body, missing } = await make({ num: { tier: { min: 15 }, effect: { min: 32 }, revives: { max: 0 }, rarity: { min: 20 }, pack: { min: 5 }, monster: { min: 6 }, drop: { min: 7 } }, rarity: ["rare"], corrupted: -1, avoid: [COLD, STUN, COOL] });
  assert.deepStrictEqual(missing, []);
  assert.deepStrictEqual(body.query.filters, {
    type_filters: { filters: { category: { option: "map.waystone" }, rarity: { option: "rare" } } },
    map_filters: { filters: { map_tier: { min: 15 }, map_packsize: { min: 5 }, map_magic_monsters: { min: 32 }, map_iir: { min: 20 }, map_rare_monsters: { min: 6 }, map_revives: { max: 0 }, map_bonus: { min: 7 } } },
    misc_filters: { filters: { corrupted: { option: "false" } } },
  });
  assert.deepStrictEqual(body.query.stats.map((g) => [g.type, g.filters.map((f) => f.id)]), [["not", ["explicit.a", "explicit.b", "explicit.c"]]]);
  assert.strictEqual(body.query.status.option, "securable");
});
test("quero: qualquer um, todos e minimo ('less' vira maximo negativo)", async () => {
  const any = (await make({ want: { [COLD]: 0, [ABYSS]: 2 } })).body.query.stats;
  assert.deepStrictEqual(any, [{ type: "count", value: { min: 1 }, filters: [{ id: "explicit.a", value: {}, disabled: false }, { id: "explicit.d", value: { min: 2 }, disabled: false }] }]);
  const all = (await make({ mode: "all", want: { [ABYSS]: 2, [COOL]: 20 }, delirious: 1 })).body.query.stats;
  assert.deepStrictEqual(all.map((g) => [g.type, g.filters.map((f) => [f.id, f.value])]), [["and", [["explicit.d", { min: 2 }], ["explicit.c", { max: -20 }], ["enchant.f", {}]]]]);
});
test("mod que o trade nao tem e avisado; mod de duas linhas e achado; vazio nao manda grupos", async () => {
  const dead = "Players are Marked for Death for # seconds";
  const r = await make({ avoid: [dead, "Monsters are Armoured"] });
  assert.deepStrictEqual(r.missing, ["Monsters are Armoured"]);
  assert.deepStrictEqual(r.body.query.stats[0].filters.map((f) => f.id), ["explicit.e"]);
  const none = (await make({ rarity: ["rare", "magic"] })).body.query;
  assert.ok(!none.stats && !none.filters.type_filters.filters.rarity);
});
