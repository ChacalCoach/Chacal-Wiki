"use strict";
// Precos medios do poe.ninja (so PoE2), com copia salva no PC.
// Todos os valores do poe.ninja vem em Divine Orb.
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");

const API = "https://poe.ninja/poe2/api";
const GAP_MS = 1000; // pausa minima entre pedidos
const COOLDOWN_MS = 5 * 60 * 1000; // se o site recusar, esperar 5 min
const FRESH_MS = 30 * 60 * 1000; // precos mais novos que isso nao sao baixados de novo
const EXCHANGE_FRESH_MS = 10 * 60 * 1000; // Faustus: o poe.ninja atualiza de hora em hora, entao confere mais vezes
const LEAGUES_MS = 6 * 60 * 60 * 1000;
const FEW_LISTINGS = 20; // abaixo disso o preco medio nao e confiavel
const FORMAT = 3; // versao do arquivo salvo; copias de versoes antigas sao baixadas de novo

// Categorias do poe.ninja. "exchange" = troca de moedas; "stash" = anuncios de itens
const EXCHANGE = [
  ["Currency", "currency"], ["Fragments", "fragments"], ["Abyss", "abyssal-bones"], ["UncutGems", "uncut-gems"],
  ["LineageSupportGems", "lineage-support-gems"], ["Essences", "essences"], ["SoulCores", "soul-cores"], ["Idols", "idols"],
  ["Runes", "runes"], ["Ritual", "omens"], ["Expedition", "expedition"], ["Delirium", "distilled-emotions"],
  ["Breach", "breach-catalyst"], ["Verisium", "verisium"],
].map(([type, page]) => ({ type, page, kind: "exchange" }));
const UNIQUES = [
  ["UniqueWeapons", "unique-weapons"], ["UniqueArmours", "unique-armours"], ["UniqueAccessories", "unique-accessories"],
  ["UniqueFlasks", "unique-flasks"], ["UniqueCharms", "unique-charms"], ["UniqueJewels", "unique-jewels"],
  ["UniqueTablets", "unique-tablets"], ["UniqueSanctumRelics", "unique-relics"],
].map(([type, page]) => ({ type, page, kind: "stash" }));
const ALL = new Map([...EXCHANGE, ...UNIQUES].map((c) => [c.type, c]));

// Grupo da aba Mods -> categoria de unicos, para baixar so a lista certa primeiro
const UNIQUE_BY_GROUP = {
  "Armas de uma mão": "UniqueWeapons", "Armas de duas mãos": "UniqueWeapons", "Mão secundária": "UniqueArmours",
  Elmos: "UniqueArmours", Peitorais: "UniqueArmours", Luvas: "UniqueArmours", Botas: "UniqueArmours",
  Acessórios: "UniqueAccessories", Joias: "UniqueJewels", Tábuas: "UniqueTablets", Relíquias: "UniqueSanctumRelics",
};

// "[Sword|One Hand Sword]" -> "One Hand Sword"
const plain = (s) => String(s || "").replace(/\[([^\]|]*)\|?([^\]]*)\]/g, (_, a, b) => b || a);
const num = (v) => (Number.isFinite(+v) ? +v : 0);
// Icone do item no CDN da GGG (o poe.ninja manda "/gen/image/..." ou o endereco completo)
const img = (s) => {
  s = String(s || "");
  if (s.startsWith("/gen/image/")) s = "https://web.poecdn.com" + s;
  return /^https:\/\/web\.poecdn\.com\/gen\/image\/[^?#\s]+\.png$/.test(s) ? s : "";
};

// Deixa so o que o app usa (o arquivo dos unicos tem 280 KB)
function slim(kind, raw) {
  if (!raw || !Array.isArray(raw.lines) || !raw.core || typeof raw.core.rates !== "object") throw new Error("O poe.ninja mudou o formato dos preços.");
  const rates = { exalted: num(raw.core.rates.exalted), chaos: num(raw.core.rates.chaos) };
  if (raw.core.primary !== "divine") throw new Error("O poe.ninja mudou a moeda base dos preços.");
  const spark = (s) => (s && Array.isArray(s.data) ? { change: num(s.totalChange), data: s.data.map((x) => (x === null ? null : num(x))) } : null);
  let lines;
  if (kind === "exchange") {
    const items = new Map((raw.items || []).map((i) => [i.id, i]));
    lines = raw.lines
      .filter((l) => items.has(l.id))
      .map((l) => ({
        id: String(l.id), name: items.get(l.id).name, value: num(l.primaryValue), volume: num(l.volumePrimaryValue), spark: spark(l.sparkline),
        details: items.get(l.id).detailsId, icon: img(items.get(l.id).image),
        // Par mais negociado no Faustus: quantos deste item saem por 1 da outra moeda
        pair: /^[a-z0-9-]{1,80}$/.test(String(l.maxVolumeCurrency || "")) && num(l.maxVolumeRate) > 0 ? { cur: String(l.maxVolumeCurrency), rate: num(l.maxVolumeRate) } : null,
      }));
  } else {
    lines = raw.lines.map((l) => ({
      name: l.name, base: l.baseType || "", value: num(l.primaryValue), listings: num(l.listingCount), corrupted: l.corrupted === true,
      spark: spark(l.sparkLine), details: l.detailsId, category: plain(l.category), icon: img(l.icon), level: num(l.levelRequired),
    }));
  }
  return { rates, lines: lines.filter((l) => l.name && l.value > 0) };
}

// Liga padrao: a liga de desafio com dados (nao hardcore, nao Standard)
function pickLeague(leagues, wanted) {
  const ok = (leagues || []).filter((l) => l && l.name && !l.isPrivate);
  if (wanted && ok.some((l) => l.name === wanted)) return wanted;
  const main = ok.find((l) => !l.hardcore && l.indexed && l.name !== "Standard");
  return (main || ok.find((l) => l.name === "Standard") || ok[0] || { name: "Standard" }).name;
}

// ---------- Item -> nome em ingles ----------

const strip = (s) => String(s || "").trim();

// Texto em portugues -> nomes em ingles (o poe.ninja so tem ingles)
function englishNames(item, entries) {
  if (item.lang !== "pt") return { name: item.name, base: item.base };
  const en = (pt, isUnique) => {
    const e = entries.find((x) => x[2] === pt && (isUnique ? x[3] === "Unique" : x[3] !== "Unique"));
    return e ? e[1] : null;
  };
  // "Gema de Habilidade Bruta (Nível 19)": traduz o nome e devolve o nivel
  const withLevel = (s) => {
    const m = /^(.*) \((?:Nível|Nivel) (\d+)\)$/.exec(s);
    if (!m) return en(s, false);
    const base = en(m[1], false);
    return base ? `${base} (Level ${m[2]})` : null;
  };
  if (item.rarity === "unique") return { name: en(item.name, true), base: en(item.base, false) };
  return { name: withLevel(item.name), base: item.base === item.name ? withLevel(item.base) : en(item.base, false) };
}

// Ordem das categorias a procurar
function plan(item, group) {
  if (item.rarity === "unique") {
    const first = UNIQUE_BY_GROUP[group] || (/charm/i.test(item.cls) ? "UniqueCharms" : /flask/i.test(item.cls) ? "UniqueFlasks" : "");
    return [...UNIQUES].sort((a, b) => (b.type === first) - (a.type === first)).map((c) => c.type);
  }
  if (["magic", "rare", "normal"].includes(item.rarity) && !/gem|gema/i.test(item.cls)) return [];
  const hint = /gem|gema/i.test(item.cls) ? ["UncutGems", "LineageSupportGems"] : /omen|pressági/i.test(item.cls) ? ["Ritual"] : /rune|runa|socket|encaix/i.test(item.cls) ? ["Runes", "SoulCores", "Idols"] : /essence|essência/i.test(item.name) ? ["Essences"] : ["Currency"];
  return [...hint, ...EXCHANGE.map((c) => c.type).filter((t) => !hint.includes(t))];
}

// Procura o item numa categoria ja baixada
function findIn(cat, data, names, item) {
  if (cat.kind === "exchange") {
    const l = data.lines.find((x) => x.name === names.name);
    return l ? { line: l, variants: [] } : null;
  }
  const same = data.lines.filter((x) => x.name === names.name);
  if (!same.length) return null;
  // Mesma base e o mesmo "corrompido", se houver; senao a base certa; senao mostra as opcoes
  const base = same.filter((x) => x.base === names.base);
  const pick = base.find((x) => x.corrupted === !!item.corrupted) || base[0];
  return { line: pick || null, variants: pick ? same.filter((x) => x !== pick) : same };
}

// ---------- Downloads ----------

class Prices {
  constructor({ cacheDir, fetchImpl = fetch, now = Date.now }) {
    this.dir = cacheDir;
    this.fetch = fetchImpl;
    this.now = now;
    this.queue = Promise.resolve();
    this.lastRequest = 0;
    this.blockedUntil = 0;
    this.memory = new Map();
    this.pending = new Map();
    this.leaguesCache = null;
  }

  request(url) {
    const job = this.queue.then(async () => {
      if (this.now() < this.blockedUntil) throw new Error("O poe.ninja pediu uma pausa. Tente de novo em alguns minutos.");
      const wait = this.lastRequest + GAP_MS - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.lastRequest = Date.now();
      let res;
      try {
        res = await this.fetch(url, { signal: AbortSignal.timeout(15000) });
      } catch {
        throw new Error("Sem conexão com o poe.ninja.");
      }
      if (res.status === 429 || res.status === 403) this.blockedUntil = this.now() + COOLDOWN_MS;
      if (!res.ok) throw new Error(`O poe.ninja respondeu com erro ${res.status}.`);
      try {
        return await res.json();
      } catch {
        throw new Error("O poe.ninja mandou uma resposta que não é de preços.");
      }
    });
    this.queue = job.catch(() => {});
    return job;
  }

  async readJson(file) {
    try {
      return JSON.parse(await fsp.readFile(file, "utf8"));
    } catch {
      return null;
    }
  }

  async writeJson(file, data) {
    await fsp.mkdir(this.dir, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(data));
    await fsp.rename(tmp, file);
  }

  async leagues(force = false) {
    const file = path.join(this.dir, "ligas.json");
    const saved = this.leaguesCache || (await this.readJson(file));
    if (saved && !force && this.now() - saved.savedAt < LEAGUES_MS) return (this.leaguesCache = saved);
    try {
      const d = await this.request(`${API}/data/index-state`);
      if (!Array.isArray(d.economyLeagues) || !d.economyLeagues.length) throw new Error("Lista de ligas vazia.");
      const list = d.economyLeagues.filter((l) => !l.isPrivate).map((l) => ({ name: String(l.name), url: String(l.url), hardcore: !!l.hardcore, indexed: !!l.indexed }));
      this.leaguesCache = { savedAt: this.now(), list };
      await this.writeJson(file, this.leaguesCache);
      return this.leaguesCache;
    } catch (e) {
      if (saved) return ((this.leaguesCache = { ...saved, old: false }), { ...saved, old: true });
      throw e;
    }
  }

  file(league, type) {
    return path.join(this.dir, `${league.replace(/[^\w]+/g, "_")}__${type}.json`);
  }

  // Uma categoria de uma liga: memoria, PC ou site
  category(league, type, force = false) {
    const key = league + "|" + type;
    if (this.pending.has(key)) return this.pending.get(key);
    const job = this.loadCategory(league, type, force).finally(() => this.pending.delete(key));
    this.pending.set(key, job);
    return job;
  }

  async loadCategory(league, type, force) {
    const cat = ALL.get(type);
    if (!cat) throw new Error("Categoria de preço desconhecida.");
    const key = league + "|" + type;
    const saved = this.memory.get(key) || (await this.readJson(this.file(league, type)));
    if (saved && saved.v === FORMAT && !force && this.now() - saved.savedAt < (cat.kind === "exchange" ? EXCHANGE_FRESH_MS : FRESH_MS)) return this.memory.set(key, saved).get(key);
    try {
      const where = cat.kind === "exchange" ? "economy/exchange/current/overview" : "economy/stash/current/item/overview";
      const raw = await this.request(`${API}/${where}?league=${encodeURIComponent(league)}&type=${type}`);
      const data = { v: FORMAT, savedAt: this.now(), league, type, ...slim(cat.kind, raw) };
      this.memory.set(key, data);
      await this.writeJson(this.file(league, type), data);
      return data;
    } catch (e) {
      // A copia continua valendo na memoria; so esta resposta avisa que nao atualizou
      if (saved) return (this.memory.set(key, { ...saved, old: false }), { ...saved, old: true });
      throw e;
    }
  }

  // Preco medio do item. group = grupo da aba Mods (ajuda a achar a lista de unicos)
  async priceOf(item, { league, entries = [], group = "", force = false }) {
    const names = englishNames(item, entries);
    const order = plan(item, group);
    if (!order.length) return { status: "trade" }; // raro/magico/normal: depende dos mods
    if (!names.name) return { status: "noname", order };
    let rates = null;
    let lastError = null;
    let tried = 0;
    for (const type of order) {
      let data;
      try {
        data = await this.category(league, type, force);
      } catch (e) {
        lastError = e;
        continue;
      }
      tried++;
      if (data.rates && data.rates.exalted > 0) rates = data.rates;
      const hit = findIn(ALL.get(type), data, names, item);
      if (hit) return { status: "ok", league, type, page: ALL.get(type).page, names, ...hit, rates, savedAt: data.savedAt, old: !!data.old, few: !!(hit.line && hit.line.listings !== undefined && hit.line.listings < FEW_LISTINGS) };
    }
    if (!tried && lastError) throw lastError;
    return { status: "missing", league, names, rates, error: lastError ? lastError.message : "" };
  }
}

// Endereco da pagina do item no poe.ninja (so esse formato pode ser aberto)
// Pagina de uma categoria inteira no poe.ninja (ex.: .../economy/forbiddenrites/currency)
function ninjaPage(leagueUrl, page) {
  const ok = (s) => typeof s === "string" && /^[a-z0-9-]{1,120}$/.test(s);
  return ok(leagueUrl) && ok(page) ? `https://poe.ninja/poe2/economy/${leagueUrl}/${page}` : null;
}

function ninjaUrl(leagueUrl, page, details) {
  const ok = (s) => typeof s === "string" && /^[a-z0-9-]{1,120}$/.test(s);
  return ok(leagueUrl) && ok(page) && ok(details) ? `https://poe.ninja/poe2/economy/${leagueUrl}/${page}/${details}` : null;
}

module.exports = { Prices, pickLeague, englishNames, plan, findIn, slim, ninjaUrl, ninjaPage, FEW_LISTINGS, EXCHANGE, UNIQUES, ALL, FORMAT };
