"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { plan, normalize, toSave, cleanText, BUILTIN } = require("../src/commands");
const ok = (k) => /^(Control\+)?F\d+$/.test(k);

test("comando simples, @last no fim e no comeco", () => {
  assert.deepStrictEqual(plan("/hideout"), { how: "plain", text: "/hideout" });
  assert.deepStrictEqual(plan("/invite @last"), { how: "end", text: "/invite " });
  assert.deepStrictEqual(plan("/invite @Último"), { how: "end", text: "/invite " });
  assert.deepStrictEqual(plan("@last ty, gl!"), { how: "start", text: "ty, gl!" });
  assert.strictEqual(plan("oi @last tudo"), null);
  assert.strictEqual(plan("@last @last"), null);
  assert.strictEqual(plan("  "), null);
  assert.strictEqual(plan("/kills @lastro").how, "plain");
});
test("um comando por tecla: quebra de linha vira espaco", () => assert.strictEqual(cleanText("/leave\n/hideout\t"), "/leave /hideout"));
test("lista: prontos sem tecla, tecla repetida ou invalida cai, lixo sai", () => {
  const list = normalize([{ id: "hideout", text: "/trocado", key: "F5" }, { id: "c1", text: "/played", key: "F5" }, { id: "c2", text: "/age", key: "A" }, { id: "c3", text: "x @last y" }, { id: "c4", regex: "abc", key: "F2" }, null, 7, { id: "../x", text: "/a" }], ok);
  assert.strictEqual(list[0].text, "/hideout");
  assert.deepStrictEqual(list.slice(BUILTIN.length).map((c) => [c.id, c.key]), [["c1", ""], ["c2", ""], ["c4", "F2"]]);
  assert.deepStrictEqual(toSave(list), [{ id: "hideout", key: "F5" }, { id: "c1", text: "/played", name: "", key: "" }, { id: "c2", text: "/age", name: "", key: "" }, { id: "c4", regex: "abc", key: "F2" }]);
  assert.deepStrictEqual(normalize("lixo", ok).map((c) => c.key), BUILTIN.map(() => ""));
});
