"use strict";
// 0.9.22: o portugues do poe2db mudou de /pt/ para /br/
const test = require("node:test");
const assert = require("node:assert/strict");
const { linkTarget } = require("../src/text");

test("links das paginas em us, pt e br levam a mesma pagina", () => {
  const known = new Map([["Ignite", "Keywords"]]);
  for (const l of ["us", "pt", "br"]) assert.equal(linkTarget(`/${l}/Ignite`, known), linkTarget("Ignite", known));
  assert.ok(linkTarget("/br/Ignite", known));
});
