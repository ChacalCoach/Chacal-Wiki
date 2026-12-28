"use strict";
// Atualizacao com um clique: assinatura, download, troca e volta para a versao anterior
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), zlib = require("zlib");
const U = require("../src/updater");

const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const key = publicKey.export({ type: "spki", format: "pem" });
const ASAR = Buffer.from("codigo do app ".repeat(500));
const GZ = zlib.gzipSync(ASAR);
function manifest(over = {}, sign = privateKey) {
  const dados = JSON.stringify({ app: "chacal-wiki", version: "1.0.1", base: 1, gzSize: GZ.length, size: ASAR.length, sha256: U.sha256(ASAR), ...over });
  return JSON.stringify({ dados, assinatura: crypto.sign(null, Buffer.from(dados), sign).toString("base64") });
}
const net = (files) => async (url) => {
  const name = url.split("/").pop();
  if (!(name in files)) return new Response("", { status: 404 });
  if (files[name] instanceof Error) throw files[name];
  return new Response(files[name]);
};
const both = (m = manifest(), gz = GZ) => ({ "atualizacao-1.0.1.json": m, "atualizacao-1.0.1.asar.gz": gz });
function setup(t, files = both(), more = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chacal upd ç-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new U.Store({ dir: path.join(dir, "versoes"), bundled: "1.0.0", base: 1, key });
  const seen = [];
  return { store, seen, up: new U.Updater({ store, current: "1.0.0", fetchFn: net(files), onProgress: (n) => seen.push(n), ...more }) };
}

test("chave publica do app e valida e o manifesto de verdade passa por ela", () => {
  assert.equal(crypto.createPublicKey(U.PUBLIC_KEY).asymmetricKeyType, "ed25519");
  assert.throws(() => U.readManifest(manifest()), U.UpdateError); // assinado com outra chave
});

test("atualiza: baixa, confere, guarda e passa a ser a escolhida", async (t) => {
  const { store, up, seen } = setup(t);
  assert.equal(store.pick(), null);
  assert.deepEqual(await up.info("1.0.1"), { version: "1.0.1", light: true, failed: false });
  await up.run("1.0.1");
  assert.equal(store.pick(), "1.0.1");
  assert.equal(seen.at(-1), 100);
  assert.deepEqual(fs.readFileSync(store.file("1.0.1")), ASAR);
});

test("recusa: assinatura de outro, dados mudados, versao trocada, arquivo com defeito ou grande demais", async (t) => {
  const other = crypto.generateKeyPairSync("ed25519").privateKey;
  const forged = JSON.parse(manifest());
  forged.dados = forged.dados.replace('"base":1', '"base": 1');
  const bad = Buffer.from(GZ);
  bad[bad.length - 6] ^= 255;
  const bomb = zlib.gzipSync(Buffer.alloc(50e6));
  for (const [files, msg] of [
    [both(manifest({}, other)), /assinatura/],
    [both(JSON.stringify(forged)), /assinatura/],
    [both("<html>"), /assinatura/],
    [both(manifest({ version: "1.0.2" })), /inválida/],
    [both(manifest({ version: "0.9.0" })), /inválida/],
    [both(undefined, bad), /defeito/],
    [both(undefined, Buffer.concat([GZ, GZ])), /maior/],
    [both(manifest({ gzSize: bomb.length }), bomb), /defeito/],
    [both(manifest({ base: 2 })), /download completo/],
    [{}, /download completo/],
    [both(new Error("sem rede")), /GitHub/],
  ]) {
    const { store, up } = setup(t, files);
    await assert.rejects(up.run("1.0.1"), (e) => e instanceof U.UpdateError && msg.test(e.message));
    assert.equal(store.pick(), null);
    assert.equal(up.busy, false);
  }
  const { up } = setup(t, both(manifest({ base: 2 })));
  assert.equal((await up.info("1.0.1")).light, false); // base nova: vai para a pagina de download
});

test("download parado desiste; duas atualizacoes ao mesmo tempo nao", async (t) => {
  const stuck = (_u, { signal }) => new Promise((_r, no) => signal.addEventListener("abort", () => no(new Error("abort"))));
  const { up } = setup(t, {}, { fetchFn: stuck, stallMs: 50 });
  const first = up.run("1.0.1");
  await assert.rejects(up.run("1.0.1"), /andamento/);
  await assert.rejects(first, /parou/);
});

test("versao que nao abre: desiste depois de 3 vezes e volta para a anterior; baixar de novo libera", async (t) => {
  const { store, up } = setup(t);
  await up.run("1.0.1");
  assert.deepEqual([1, 2, 3, 4].map(() => store.opening("1.0.1")), [true, true, true, false]);
  assert.equal(store.pick(), null);
  assert.equal((await up.info("1.0.1")).failed, true);
  await up.run("1.0.1");
  assert.equal(store.pick(), "1.0.1");
});

test("arquivo mexido no PC, base antiga ou programa mais novo: nao abre a versao guardada", async (t) => {
  const { store, up } = setup(t);
  await up.run("1.0.1");
  const same = (o) => new U.Store({ dir: store.dir, bundled: "1.0.0", base: 1, key, ...o }).pick();
  assert.equal(same(), "1.0.1");
  assert.equal(same({ bundled: "1.0.1" }), null);
  assert.equal(same({ base: 2 }), null);
  fs.appendFileSync(store.file("1.0.1"), "x");
  assert.equal(same(), null);
});

test("depois de abrir: guarda a versao e a anterior, apaga o resto e nao conta mais tentativas", (t) => {
  const { store } = setup(t);
  for (const v of ["1.0.1", "1.0.2", "1.0.3"]) store.add(v, manifest({ version: v }), ASAR);
  fs.mkdirSync(path.join(store.dir, "1.0.4.tmp"));
  for (const v of ["1.0.1", "1.0.2", "1.0.3"]) store.confirm(v);
  assert.deepEqual(store.folders().sort(), ["1.0.2", "1.0.3"]);
  for (let i = 0; i < 9; i++) assert.equal(store.opening("1.0.3"), true);
  store.fail("1.0.3");
  assert.equal(store.pick(), "1.0.2");
});
