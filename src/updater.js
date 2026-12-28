"use strict";
// Atualizacao com um clique. Entre versoes so muda o app.asar (o codigo do app): o atualizador baixa so
// ele, comprimido, confere a assinatura e guarda em %APPDATA%\Chacal Wiki\versoes\<versao>\app.asar.
// Os arquivos do programa nao mudam. Ao abrir, o boot.js escolhe a versao mais nova que esteja inteira.
//
// Assinatura: a chave publica fica aqui; a particular fica so no PC do Chacal. Sem ela, ninguem faz uma
// atualizacao que o app aceite, nem quem entrar na conta do GitHub.
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const { promisify } = require("util");
const { newer } = require("./update");

// O fs do Electron trata "app.asar" como pasta; aqui ele e um arquivo comum
let fs;
try {
  fs = require("original-fs");
} catch {
  fs = require("fs");
}

// Numero da base (Electron + koffi + boot.js). Quando a base muda, sobe este numero, e a versao nova
// so sai como download completo: o app antigo abre a pagina de download.
const BASE = 1;
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAnR6beT6Nko/fuAhJK4Fqf8V79nq5uENyyKioDm90jPQ=
-----END PUBLIC KEY-----
`;
const SITE = "https://github.com/ChacalCoach/Chacal-Wiki/releases/download";
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const SHA = /^[0-9a-f]{64}$/;
const MAX = 200 * 1024 * 1024;
const MAX_TRIES = 3; // aberturas sem confirmar antes de desistir de uma versao
const STALL_MS = 30000;

class UpdateError extends Error {}
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

// Le o manifesto {dados, assinatura}. Devolve os dados so se a assinatura for do Chacal.
function readManifest(text, key = PUBLIC_KEY) {
  let d = null;
  try {
    const m = JSON.parse(text);
    if (crypto.verify(null, Buffer.from(m.dados, "utf8"), key, Buffer.from(m.assinatura, "base64"))) d = JSON.parse(m.dados);
  } catch {}
  const size = (n) => Number.isInteger(n) && n > 0 && n <= MAX;
  if (!d || d.app !== "chacal-wiki" || !VERSION.test(d.version) || !Number.isInteger(d.base) || !size(d.gzSize) || !size(d.size) || !SHA.test(d.sha256))
    throw new UpdateError("A atualização não tem a assinatura do Chacal.");
  return d;
}

// Versoes baixadas neste PC
class Store {
  constructor({ dir, bundled, base = BASE, key = PUBLIC_KEY }) {
    Object.assign(this, { dir, bundled, base, key });
  }

  // {tries: {versao: n}, ok: [versoes que ja abriram], bad: [versoes que nao abriram]}
  state() {
    let s = {};
    try {
      s = JSON.parse(fs.readFileSync(path.join(this.dir, "estado.json"), "utf8")) || {};
    } catch {}
    const list = (a) => (Array.isArray(a) ? a.filter((v) => VERSION.test(v)) : []);
    return { tries: s.tries && typeof s.tries === "object" ? s.tries : {}, ok: list(s.ok), bad: list(s.bad) };
  }

  save(s) {
    fs.mkdirSync(this.dir, { recursive: true });
    const f = path.join(this.dir, "estado.json");
    fs.writeFileSync(f + ".tmp", JSON.stringify(s));
    fs.renameSync(f + ".tmp", f);
  }

  file(version) {
    return path.join(this.dir, version, "app.asar");
  }

  folders() {
    try {
      return fs.readdirSync(this.dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    } catch {
      return [];
    }
  }

  // A versao baixada esta inteira, assinada, e serve para esta base?
  valid(version) {
    try {
      const d = readManifest(fs.readFileSync(path.join(this.dir, version, "manifesto.json"), "utf8"), this.key);
      return d.version === version && d.base === this.base && sha256(fs.readFileSync(this.file(version))) === d.sha256;
    } catch {
      return false;
    }
  }

  // A mais nova que da para abrir, ou null (usa a que veio com o programa)
  pick() {
    const { bad } = this.state();
    const list = this.folders().filter((v) => VERSION.test(v) && newer(v, this.bundled) && !bad.includes(v));
    list.sort((a, b) => (newer(a, b) ? -1 : 1));
    return list.find((v) => this.valid(v)) || null;
  }

  // Vai abrir a versao. false = ja tentou demais sem dar certo
  opening(version) {
    const s = this.state();
    if (s.ok.includes(version)) return true;
    s.tries[version] = (Number(s.tries[version]) || 0) + 1;
    if (s.tries[version] > MAX_TRIES) {
      this.fail(version);
      return false;
    }
    this.save(s);
    return true;
  }

  // Abriu e a tela respondeu: fica com ela e a anterior; o resto pode sair
  confirm(version) {
    const s = this.state();
    delete s.tries[version];
    if (!s.ok.includes(version)) s.ok.push(version);
    s.bad = s.bad.filter((v) => v !== version);
    const keep = s.ok.filter((v) => v === version || newer(version, v)).sort((a, b) => (newer(a, b) ? -1 : 1)).slice(0, 2);
    s.ok = keep;
    this.save(s);
    for (const name of this.folders()) {
      if (keep.includes(name) || (VERSION.test(name) && newer(name, version))) continue;
      try {
        fs.rmSync(path.join(this.dir, name), { recursive: true, force: true });
      } catch {}
    }
  }

  fail(version) {
    const s = this.state();
    delete s.tries[version];
    s.ok = s.ok.filter((v) => v !== version);
    if (!s.bad.includes(version)) s.bad.push(version);
    this.save(s);
  }

  // Grava a versao nova numa pasta provisoria e so entao da o nome certo
  add(version, manifest, asar) {
    const dir = path.join(this.dir, version), tmp = dir + ".tmp";
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    fs.writeFileSync(path.join(tmp, "app.asar"), asar);
    fs.writeFileSync(path.join(tmp, "manifesto.json"), manifest);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(tmp, dir);
    if (!this.valid(version)) throw new UpdateError("O arquivo baixado veio com defeito. Tente de novo.");
    const s = this.state(); // baixou de novo: vale tentar de novo
    delete s.tries[version];
    s.bad = s.bad.filter((v) => v !== version);
    this.save(s);
  }
}

class Updater {
  constructor({ store, current, fetchFn = (...a) => globalThis.fetch(...a), onProgress = () => {}, stallMs = STALL_MS }) {
    Object.assign(this, { store, current, fetch: fetchFn, onProgress, stallMs });
    this.busy = false;
    this.known = null; // {version, light}
  }

  // Baixa ate "max" bytes; desiste se ficar parado. null = nao existe (404)
  async get(name, version, max, progress) {
    const ac = new AbortController();
    let timer;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => ac.abort(), this.stallMs);
    };
    try {
      arm();
      const r = await this.fetch(`${SITE}/v${version}/${name}`, { headers: { "User-Agent": `ChacalWiki/${this.current}` }, signal: ac.signal });
      if (r.status === 404) return null;
      if (!r.ok || !r.body) throw new Error(`GitHub ${r.status}`);
      const parts = [];
      let got = 0;
      for await (const chunk of r.body) {
        arm();
        got += chunk.length;
        if (got > max) throw new UpdateError("O arquivo baixado é maior do que o esperado.");
        parts.push(chunk);
        if (progress) progress(got);
      }
      return Buffer.concat(parts);
    } catch (e) {
      if (e instanceof UpdateError) throw e;
      throw new UpdateError(ac.signal.aborted ? "O download parou. Tente de novo." : "Não consegui falar com o GitHub.");
    } finally {
      clearTimeout(timer);
    }
  }

  async manifest(version) {
    if (!VERSION.test(String(version))) throw new UpdateError("Versão inválida.");
    const raw = await this.get(`atualizacao-${version}.json`, version, 10000);
    if (!raw) return null;
    const text = raw.toString("utf8");
    const d = readManifest(text, this.store.key);
    if (d.version !== version || !newer(version, this.current)) throw new UpdateError("Versão inválida.");
    return d.base === this.store.base ? { d, text } : null;
  }

  // Da para atualizar com um clique? (senao, a tela leva para a pagina de download)
  async info(version) {
    const failed = this.store.state().bad.includes(version);
    if (!this.known || this.known.version !== version) {
      try {
        this.known = { version, light: !!(await this.manifest(version)) };
      } catch {
        return { version, light: false, failed };
      }
    }
    return { ...this.known, failed };
  }

  async run(version) {
    if (this.busy) throw new UpdateError("A atualização já está em andamento.");
    this.busy = true;
    try {
      this.onProgress(0);
      const m = await this.manifest(version);
      const gz = m && (await this.get(`atualizacao-${version}.asar.gz`, version, m.d.gzSize, (n) => this.onProgress(Math.floor((n / m.d.gzSize) * 100))));
      if (!gz) throw new UpdateError("Esta versão precisa do download completo.");
      const asar = await promisify(zlib.gunzip)(gz, { maxOutputLength: m.d.size }).catch(() => null);
      if (!asar || asar.length !== m.d.size || sha256(asar) !== m.d.sha256) throw new UpdateError("O arquivo baixado veio com defeito. Tente de novo.");
      this.store.add(version, m.text, asar);
    } catch (e) {
      throw e instanceof UpdateError ? e : Object.assign(new UpdateError("Não consegui atualizar."), { cause: e });
    } finally {
      this.busy = false;
    }
  }
}

module.exports = { BASE, PUBLIC_KEY, Store, Updater, UpdateError, readManifest, sha256 };
