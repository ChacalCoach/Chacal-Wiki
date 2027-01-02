"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { indexUniques, planDefaults, fullChoice, buildQuery, slimListing } = require("../src/trade");
const { parseItem } = require("../src/item");

const U = (type, name) => ({ type, name, text: name + " " + type, flags: { unique: true } });
const list = indexUniques({ result: [{ entries: [U("Heavy Belt", "Headhunter"), U("Heavy Belt", "Waistgate"), U("Heavy Belt", "Headhunter"), U("Sturdy Crossbow", "Gatecrasher"), U("X", "INCOMPLETE"), { type: "Heavy Belt", text: "Heavy Belt" }] }] });
const plan = (...names) => ({ unique: { name: "", base: "Heavy Belt" }, unid: { base: "Heavy Belt", options: names.map((name) => ({ name })) }, mods: [] });

test("lista do trade: unicos por base, sem repetir e sem item incompleto", () => {
  assert.deepStrictEqual(list, [["Heavy Belt", ["Headhunter", "Waistgate"]], ["Sturdy Crossbow", ["Gatecrasher"]]]);
  assert.throws(() => indexUniques({}), /formato/);
});
test("um unico so na base: ja vem escolhido e busca so os nao identificados", () => {
  assert.deepStrictEqual(buildQuery(plan("Headhunter")).query, { status: { option: "securable" }, filters: { misc_filters: { filters: { identified: { option: "false" } } } }, name: "Headhunter", type: "Heavy Belt" });
});
test("varios: nenhum escolhido no comeco; nome de fora da lista nao passa", () => {
  const p = plan("Headhunter", "Waistgate");
  assert.strictEqual(planDefaults(p).name, "");
  assert.strictEqual(fullChoice({ name: "Outro" }, p).name, "");
  const q = buildQuery(p, fullChoice({ name: "Waistgate", unid: false, noCorrupt: true }, p)).query;
  assert.deepStrictEqual([q.name, q.type, q.filters], ["Waistgate", "Heavy Belt", { misc_filters: { filters: { corrupted: { option: "false" } } } }]);
  const both = buildQuery(p, fullChoice({ name: "Waistgate", noCorrupt: true }, p)).query;
  assert.deepStrictEqual(both.filters.misc_filters.filters, { identified: { option: "false" }, corrupted: { option: "false" } });
});
test("base sem unico conhecido: busca todos os unicos nao identificados dela", () => {
  const q = buildQuery(plan()).query;
  assert.deepStrictEqual([q.name, q.type, q.filters.type_filters.filters], [undefined, "Heavy Belt", { rarity: { option: "unique" } }]);
});
test("unico identificado continua igual", () => {
  const q = buildQuery({ unique: { name: "Headhunter", base: "Heavy Belt" }, mods: [] }).query;
  assert.deepStrictEqual([q.name, q.type, q.filters], ["Headhunter", "Heavy Belt", {}]);
});
test("texto do jogo em EN e PT; anuncio marcado", () => {
  assert.strictEqual(parseItem("Item Class: Belts\r\nRarity: Unique\r\nHeavy Belt\r\n--------\r\nItem Level: 80\r\n--------\r\nUnidentified").unidentified, true);
  assert.strictEqual(parseItem("Classe do Item: Cintos\r\nRaridade: Único\r\nCinto Pesado\r\n--------\r\nNível do Item: 80\r\n--------\r\nSem Identificação").unidentified, true);
  assert.deepStrictEqual([slimListing({ item: { identified: false } }).unidentified, slimListing({ item: { identified: true } }).unidentified], [true, false]);
});
