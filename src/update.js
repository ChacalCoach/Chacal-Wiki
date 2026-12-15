"use strict";
// Aviso de versao nova: pergunta ao GitHub qual e a ultima versao publicada.
// So le a pagina publica do repositorio; nao baixa nem instala nada.
// O link "releases/latest" redireciona para ".../releases/tag/v0.9.15": o numero vem dali.
// (A API do GitHub tem limite de 60 consultas por hora por internet; o link nao.)

const RELEASES = "https://github.com/ChacalCoach/Chacal-Wiki/releases/latest";
const TAG = /^https:\/\/github\.com\/ChacalCoach\/Chacal-Wiki\/releases\/tag\/v(\d{1,4}\.\d{1,4}\.\d{1,4})$/;
const EVERY_MS = 6 * 60 * 60 * 1000; // confere de novo a cada 6 h
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

// "0.9.15" e mais nova que "0.9.14"?
function newer(a, b) {
  if (!VERSION.test(a) || !VERSION.test(b)) return false;
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

class Updates {
  constructor(current, fetchFn = (...a) => globalThis.fetch(...a), now = Date.now) {
    this.current = current;
    this.fetch = fetchFn;
    this.now = now;
    this.checkedAt = null;
    this.latest = null; // versao nova, ou null
    this.job = null;
  }

  // Devolve a versao nova ("0.9.15") ou null. Sem internet ou com erro: fica quieto.
  check() {
    if (this.job) return this.job;
    if (this.checkedAt !== null && this.now() - this.checkedAt < EVERY_MS) return Promise.resolve(this.latest);
    this.job = this.ask().finally(() => (this.job = null));
    return this.job;
  }

  async ask() {
    this.checkedAt = this.now();
    try {
      const r = await this.fetch(RELEASES, {
        method: "HEAD",
        redirect: "manual",
        headers: { "User-Agent": `ChacalWiki/${this.current}` },
        signal: AbortSignal.timeout(10000),
      });
      const m = TAG.exec(String((r.headers && r.headers.get("location")) || ""));
      if (m && newer(m[1], this.current)) this.latest = m[1];
    } catch {}
    return this.latest;
  }
}

module.exports = { Updates, newer, RELEASES };
