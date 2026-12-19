"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { Installer, UpdateError, SCRIPT, findRoot } = require("../src/installer");

const ZIP = Buffer.from("conteudo-do-zip-de-mentira");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const URL_ZIP = "https://github.com/ChacalCoach/Chacal-Wiki/releases/download/v0.9.20/Chacal-Wiki-0.9.20.zip";

function release(over = {}) {
  return { assets: [{ name: "Chacal-Wiki-0.9.20.zip", state: "uploaded", size: ZIP.length, digest: "sha256:" + sha(ZIP), browser_download_url: URL_ZIP, ...over }] };
}

// Internet de mentira: a API devolve o release; o link do zip devolve o conteudo
function fakeFetch({ rel = release(), zip = ZIP, apiStatus = 200 } = {}) {
  return async (url) => {
    if (url.startsWith("https://api.github.com/")) return new Response(JSON.stringify(rel), { status: apiStatus });
    if (url === URL_ZIP) return new Response(zip, { status: 200 });
    return new Response("", { status: 404 });
  };
}

function setup(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chacal-inst-"));
  const events = [];
  const launched = [];
  const inst = new Installer({
    current: "0.9.19",
    installDir: path.join(dir, "app"),
    workDir: path.join(dir, "work"),
    logFile: path.join(dir, "atualizacao.log"),
    pid: 4242,
    fetchFn: opts.fetch || fakeFetch(),
    write: () => true,
    extract: async (_zip, to) => {
      const root = path.join(to, "Chacal Wiki 0.9.20");
      fs.mkdirSync(path.join(root, "resources"), { recursive: true });
      fs.writeFileSync(path.join(root, "Chacal Wiki.exe"), "exe");
      fs.writeFileSync(path.join(root, "resources", "app.asar"), "asar");
    },
    launch: async (a) => void launched.push(a),
    onProgress: (p) => events.push(p),
  });
  return { dir, inst, events, launched };
}

const clean = (dir) => fs.rmSync(dir, { recursive: true, force: true });

test("atualizar: baixa, confere, descompacta e entrega ao script", async () => {
  const { dir, inst, events, launched } = setup();
  try {
    await inst.run("0.9.20");
    assert.deepStrictEqual(events.map((e) => e.phase).filter((p, i, a) => a.indexOf(p) === i), ["preparing", "downloading", "extracting", "restarting"]);
    assert.strictEqual(events.find((e) => e.percent === 100).phase, "downloading");
    assert.strictEqual(launched.length, 1);
    const l = launched[0];
    assert.strictEqual(l.pid, 4242);
    assert.strictEqual(l.dest, inst.installDir);
    assert.ok(fs.existsSync(path.join(l.source, "Chacal Wiki.exe")));
    assert.ok(fs.existsSync(l.script));
    assert.ok(!fs.existsSync(path.join(inst.workDir, "Chacal-Wiki-0.9.20.zip")), "o zip e apagado depois de descompactar");
  } finally {
    clean(dir);
  }
});

test("atualizar: recusa versao torta, zip com SHA diferente e zip de outro tamanho", async () => {
  for (const [version, opts, msg] of [
    ["0.9.20<b>", {}, /Versão inválida/],
    ["0.9.20", { fetch: fakeFetch({ zip: Buffer.from("conteudo-trocado-de-mentira!") }) }, /tamanho|maior|defeito/],
    ["0.9.20", { fetch: fakeFetch({ zip: Buffer.alloc(ZIP.length, 1) }) }, /defeito/],
  ]) {
    const { dir, inst, launched } = setup(opts);
    try {
      await assert.rejects(() => inst.run(version), (e) => e instanceof UpdateError && msg.test(e.message));
      assert.strictEqual(launched.length, 0);
      assert.ok(!fs.existsSync(path.join(inst.workDir, "Chacal-Wiki-0.9.20.zip")));
      assert.strictEqual(inst.busy, false);
    } finally {
      clean(dir);
    }
  }
});

test("atualizar: recusa release sem SHA, com link de outro lugar ou sem o zip", async () => {
  for (const over of [{ digest: null }, { digest: "sha256:abc" }, { browser_download_url: "https://evil.example/Chacal-Wiki-0.9.20.zip" }, { name: "outro.zip" }, { state: "starter" }, { size: 10 ** 10 }]) {
    const { dir, inst, launched } = setup({ fetch: fakeFetch({ rel: release(over) }) });
    try {
      await assert.rejects(() => inst.run("0.9.20"), UpdateError);
      assert.strictEqual(launched.length, 0);
    } finally {
      clean(dir);
    }
  }
});

test("atualizar: GitHub fora do ar, erro de rede e extracao quebrada viram texto para a pessoa", async () => {
  for (const opts of [{ fetch: fakeFetch({ apiStatus: 403 }) }, { fetch: async () => { throw new Error("ENOTFOUND"); } }]) {
    const { dir, inst } = setup(opts);
    try {
      await assert.rejects(() => inst.run("0.9.20"), (e) => e instanceof UpdateError && /GitHub|atualizar/.test(e.message));
    } finally {
      clean(dir);
    }
  }
  const { dir, inst } = setup();
  inst.extract = async () => { throw new Error("tar: Truncated input"); };
  try {
    await assert.rejects(() => inst.run("0.9.20"), (e) => e instanceof UpdateError && e.message === "Não consegui atualizar.");
    assert.match(fs.readFileSync(inst.logFile, "utf8"), /Truncated input/);
  } finally {
    clean(dir);
  }
});

test("atualizar: nao roda duas vezes ao mesmo tempo", async () => {
  const { dir, inst } = setup();
  try {
    const first = inst.run("0.9.20");
    await assert.rejects(() => inst.run("0.9.20"), /já está em andamento/);
    await first;
  } finally {
    clean(dir);
  }
});

test("atualizar: pasta com caracteres que o cmd leria como comando fica de fora", () => {
  const { dir, inst } = setup();
  try {
    assert.strictEqual(inst.available(), true);
    for (const bad of ["C:\\Jogos & Mods\\app", "C:\\100%\\app", "C:\\a^b\\app"]) {
      inst.installDir = bad;
      assert.strictEqual(inst.available(), false, bad);
    }
  } finally {
    clean(dir);
  }
});

test("pasta do zip: acha o .exe dentro da pasta de fora e recusa zip estranho", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chacal-root-"));
  try {
    assert.throws(() => findRoot(dir), UpdateError);
    fs.mkdirSync(path.join(dir, "x", "resources"), { recursive: true });
    fs.writeFileSync(path.join(dir, "x", "Chacal Wiki.exe"), "");
    assert.throws(() => findRoot(dir), UpdateError); // falta o app.asar
    fs.writeFileSync(path.join(dir, "x", "resources", "app.asar"), "");
    assert.strictEqual(findRoot(dir), path.join(dir, "x"));
  } finally {
    clean(dir);
  }
});

test("script de troca: so ASCII, espera o app e copia por cima sem apagar nada", () => {
  assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(SCRIPT), "o PowerShell 5 le o arquivo sem BOM");
  assert.match(SCRIPT, /WaitForExit/);
  assert.match(SCRIPT, /robocopy\.exe \$Source \$Dest \/E /);
  assert.doesNotMatch(SCRIPT, /\/MIR|\/PURGE/);
});
