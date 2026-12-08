"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { toEnglish, say } = require("../src/i18n");

const SRC = path.join(__dirname, "..", "src");

test("toda mensagem fixa do motor tem versao em ingles", () => {
  const missing = [];
  for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith(".js") && x !== "i18n.js")) {
    const code = fs.readFileSync(path.join(SRC, f), "utf8");
    for (const m of code.matchAll(/Error\("([^"]+)"\)/g)) if (toEnglish(m[1]) === m[1]) missing.push(`${f}: ${m[1]}`);
  }
  assert.deepStrictEqual(missing, []);
});

test("mensagens com numero e nome do atalho", () => {
  assert.strictEqual(toEnglish("Esse atalho já é o da Wiki."), "This shortcut is already the Wiki shortcut.");
  assert.strictEqual(toEnglish("Muitas buscas seguidas no trade. Espere 7 s e tente de novo."), "Too many trade searches in a row. Wait 7 s and try again.");
  assert.strictEqual(toEnglish("O trade respondeu com erro 500. Query error"), "The trade site replied with error 500. Query error");
  assert.strictEqual(toEnglish("O poe2db respondeu com erro 502."), "poe2db replied with error 502.");
});

test("em PT nada muda; texto desconhecido passa igual", () => {
  assert.strictEqual(say("pt", "Liga desconhecida."), "Liga desconhecida.");
  assert.strictEqual(say("en", "Liga desconhecida."), "Unknown league.");
  assert.strictEqual(say("en", "texto qualquer"), "texto qualquer");
});
