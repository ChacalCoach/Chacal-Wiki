"use strict";
// 0.9.4: viagem ao hideout (login do site + botao "Ir ao hideout"), com trade falso
const test = require("node:test");
const assert = require("node:assert");
const os = require("os");
const path = require("path");
const { Trade, slimListing, tokenExp } = require("../src/trade");
const { say } = require("../src/i18n");

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "HS256" })}.${b64({ exp: 2000000000, x: 1 })}.assinaturaFalsa_123`;

function fakeTrade(reply, cookie = "POESESSID=abc12345") {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const r = typeof reply === "function" ? reply(url, init) : reply;
    return {
      ok: r.status ? r.status < 400 : true,
      status: r.status || 200,
      headers: { get: () => null },
      json: async () => r.body,
    };
  };
  const t = new Trade({ cacheDir: path.join(os.tmpdir(), "chacal-travel-test"), fetchImpl, userAgent: "ChacalWiki/teste", sleep: async () => {}, cookie: async () => cookie });
  return { t, calls };
}

test("anuncio com codigo de viagem: guarda o codigo e a validade", () => {
  const l = slimListing({ id: "a1", listing: { hideout_token: TOKEN, price: { amount: 1, currency: "divine" } }, item: { typeLine: "Vile Robe" } });
  assert.equal(l.hideout, TOKEN);
  assert.equal(l.exp, 2000000000);
  assert.equal(tokenExp("lixo"), 0);
  const sem = slimListing({ id: "a2", listing: { hideout_token: "nao é um código" }, item: {} });
  assert.equal(sem.hideout, "");
});

test("ir ao hideout: manda o codigo com o login e o nome do app", async () => {
  const { t, calls } = fakeTrade({ body: { success: true } });
  assert.deepEqual(await t.travel(TOKEN), { ok: true });
  const c = calls[0];
  assert.equal(c.url, "https://www.pathofexile.com/api/trade2/whisper");
  assert.equal(c.init.method, "POST");
  assert.equal(c.init.headers.Cookie, "POESESSID=abc12345");
  assert.equal(c.init.headers["User-Agent"], "ChacalWiki/teste");
  assert.deepEqual(JSON.parse(c.init.body), { token: TOKEN });
});

test("item muito procurado: devolve o codigo para ir mesmo assim", async () => {
  const { t, calls } = fakeTrade((u, init) => (JSON.parse(init.body).continue ? { body: { success: true } } : { body: { continue: "seguir.mesmo_assim" } }));
  assert.deepEqual(await t.travel(TOKEN), { demand: "seguir.mesmo_assim" });
  assert.deepEqual(await t.travel(TOKEN, "seguir.mesmo_assim"), { ok: true });
  assert.equal(JSON.parse(calls[1].init.body).continue, "seguir.mesmo_assim");
});

test("sem login ou login recusado: pede para entrar de novo", async () => {
  const sem = fakeTrade({ body: { success: true } }, "");
  await assert.rejects(sem.t.travel(TOKEN), (e) => e.login === true && /Entre na conta/.test(e.message));
  assert.equal(sem.calls.length, 0);
  const recusado = fakeTrade({ status: 401, body: {} });
  await assert.rejects(recusado.t.travel(TOKEN), (e) => e.login === true && /não aceitou/.test(e.message));
  const erro = fakeTrade({ body: { error: { message: "Seller is offline" } } });
  await assert.rejects(erro.t.travel(TOKEN), /O trade respondeu: Seller is offline/);
  assert.equal(say("en", "O trade respondeu: Seller is offline"), "The trade site replied: Seller is offline");
});

test("codigo estranho nao sai do app", async () => {
  const { t, calls } = fakeTrade({ body: { success: true } });
  await assert.rejects(t.travel("https://evil.example"), /sem viagem/);
  await assert.rejects(t.travel(TOKEN, "com espaço"), /sem viagem/);
  assert.equal(calls.length, 0);
});

test("busca com login manda o cookie; sem login nao manda", async () => {
  const reply = (u) => (u.includes("/search/") ? { body: { id: "Q1", total: 1, result: ["abc"] } } : { body: { result: [{ id: "abc", listing: { hideout_token: TOKEN }, item: {} }] } });
  const com = fakeTrade(reply);
  const r = await com.t.search("Standard", { query: {} });
  assert.equal(r.listings[0].hideout, TOKEN);
  assert.ok(com.calls.every((c) => c.init.headers.Cookie === "POESESSID=abc12345"));
  const sem = fakeTrade(reply, "");
  await sem.t.search("Standard", { query: {} });
  assert.ok(sem.calls.every((c) => !("Cookie" in c.init.headers)));
});
