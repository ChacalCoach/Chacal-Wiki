"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { Updates, newer } = require("../src/update");

test("versao nova: compara numero por numero", () => {
  assert.strictEqual(newer("0.9.15", "0.9.14"), true);
  assert.strictEqual(newer("0.10.0", "0.9.14"), true);
  assert.strictEqual(newer("0.9.14", "0.9.14"), false);
  assert.strictEqual(newer("0.9.9", "0.9.14"), false);
  assert.strictEqual(newer("abc", "0.9.14"), false);
});

test("versao nova: le o link do GitHub e fica quieto sem internet", async () => {
  const to = (loc) => async () => ({ status: 302, headers: new Headers(loc ? { location: loc } : {}) });
  const tag = (v) => "https://github.com/ChacalCoach/Chacal-Wiki/releases/tag/" + v;
  assert.strictEqual(await new Updates("0.9.14", to(tag("v0.9.15"))).check(), "0.9.15");
  assert.strictEqual(await new Updates("0.9.14", to(tag("v0.9.14"))).check(), null);
  assert.strictEqual(await new Updates("0.9.14", to("https://outro.site/releases/tag/v9.9.9")).check(), null);
  assert.strictEqual(await new Updates("0.9.14", to(tag("v0.9.15<b>"))).check(), null);
  assert.strictEqual(await new Updates("0.9.14", to(null)).check(), null);
  assert.strictEqual(await new Updates("0.9.14", async () => { throw new Error("sem rede"); }).check(), null);
  // So pergunta de novo depois de 6 h
  let calls = 0, t = 0;
  const u = new Updates("0.9.14", async () => (calls++, { status: 302, headers: new Headers({ location: tag("v0.9.15") }) }), () => t);
  await u.check();
  t += 60 * 60 * 1000;
  await u.check();
  assert.strictEqual(calls, 1);
  t += 6 * 60 * 60 * 1000;
  await u.check();
  assert.strictEqual(calls, 2);
});
