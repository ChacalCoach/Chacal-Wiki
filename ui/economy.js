"use strict";
// Aba Economia: as tabelas do poe.ninja (moedas, fragmentos, unicos...) dentro do app.
// Usa $, esc, notice, tab, setTab, coin, bestCoin, amount, sparkSvg, change, ago, iconSrc, entries e P/T/loadPrice (price.js).

// [grupo PT, grupo EN, [[tipo do poe.ninja, nome PT, nome EN], ...]]
const ECO_CATS = [
  ["Geral", "General", [
    ["Currency", "Moedas", "Currency"], ["Fragments", "Fragmentos", "Fragments"], ["Abyss", "Ossos Abissais", "Abyssal Bones"],
    ["UncutGems", "Gemas Brutas", "Uncut Gems"], ["LineageSupportGems", "Gemas de Linhagem", "Lineage Gems"], ["Essences", "Essências", "Essences"],
    ["SoulCores", "Núcleos de Alma", "Soul Cores"], ["Idols", "Ídolos", "Idols"], ["Runes", "Runas", "Runes"], ["Ritual", "Presságios", "Omens"],
    ["Expedition", "Expedição", "Expedition"], ["Delirium", "Emoções Líquidas", "Liquid Emotions"], ["Breach", "Catalisadores", "Catalysts"],
    ["Verisium", "Verisium", "Verisium"],
  ]],
  ["Equipamento", "Equipment", [
    ["UniqueWeapons", "Armas Únicas", "Unique Weapons"], ["UniqueArmours", "Armaduras Únicas", "Unique Armours"],
    ["UniqueAccessories", "Acessórios Únicos", "Unique Accessories"], ["UniqueFlasks", "Frascos Únicos", "Unique Flasks"],
    ["UniqueCharms", "Patuás Únicos", "Unique Charms"], ["UniqueJewels", "Joias Únicas", "Unique Jewels"],
    ["UniqueTablets", "Tábuas Únicas", "Unique Tablets"], ["UniqueSanctumRelics", "Relíquias Únicas", "Unique Relics"],
  ]],
];
const ECO_NAME = new Map(ECO_CATS.flatMap(([, , list]) => list.map(([id, pt, en]) => [id, [pt, en]])));
const ecoName = (id) => (ECO_NAME.has(id) ? L(...ECO_NAME.get(id)) : id);
const E = { type: "Currency", data: null, error: "", loading: false, ask: 0, q: "", show: "auto", sort: { key: "value", dir: -1 }, leagues: [], league: "" };

const plainText = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
let ptNames = null;
let wikiKeys = null;
// Lista de busca nova: os nomes sao montados de novo
const clearNames = () => (ptNames = wikiKeys = null);
// "Uncut Spirit Gem (Level 13)" -> "uncut spirit gem"; apostrofos e maiusculas iguais
const wikiName = (s) => String(s || "").replace(/\s*\(Level \d+\)$/i, "").replace(/[‘’ʼ`]/g, "'").trim().toLowerCase();
// Pagina da Wiki pelo nome em ingles (unicos e itens comuns separados; sem diferenca de maiusculas)
function wikiKey(en, unique) {
  if (!wikiKeys) {
    if (!entries.length) return "";
    wikiKeys = new Map();
    for (const e of entries) {
      if (!e.en || !e.v) continue;
      const k = (e.t === "Unique" ? "u|" : "i|") + wikiName(e.en);
      if (!wikiKeys.has(k)) wikiKeys.set(k, e.v);
    }
  }
  const n = wikiName(en);
  // se nao achar no grupo certo, tenta no outro (alguns unicos aparecem como item comum no poe2db)
  return wikiKeys.get((unique ? "u|" : "i|") + n) || wikiKeys.get((unique ? "i|" : "u|") + n) || "";
}
// Nome em portugues pela lista do poe2db (unicos e itens comuns separados). Em EN nao aparece.
function ptName(en, unique) {
  if (lang === "en") return "";
  if (!ptNames) {
    if (!entries.length) return "";
    ptNames = new Map();
    for (const e of entries) if (e.en && e.pt && e.pt !== e.en) ptNames.set((e.t === "Unique" ? "u|" : "i|") + e.en, e.pt);
  }
  return ptNames.get((unique ? "u|" : "i|") + en) || "";
}

// Valor na moeda escolhida
function ecoValue(l, rates) {
  const d = l.value;
  if (E.show === "divine" || !rates || !rates.exalted) return coin(d, "divine");
  if (E.show === "exalted") return coin(d * rates.exalted, "exalted");
  if (E.show === "chaos" && rates.chaos) return coin(d * rates.chaos, "chaos");
  if (l.id === "divine") return coin(rates.exalted, "exalted"); // 1 Divine em Exalted
  return bestCoin(d, rates);
}
const smallSpark = (s) => sparkSvg(s).replace('class="spark"', 'class="espark"');

function drawEcoNav() {
  $("#enav").innerHTML = ECO_CATS.map(
    ([gpt, gen, list]) => `<h4>${esc(L(gpt, gen))}</h4>` + list.map(([id, pt, en]) => `<button data-ecat="${id}"${id === E.type ? ' class="on" aria-current="true"' : ""}>${esc(L(pt, en))}</button>`).join(""),
  ).join("");
}

function ecoRows() {
  const d = E.data;
  const uniq = d.kind === "stash";
  const q = plainText(E.q.trim());
  let rows = d.lines.map((l) => ({ ...l, pt: ptName(l.name, uniq) }));
  if (q) rows = rows.filter((l) => [l.name, l.pt, l.base].some((s) => plainText(s).includes(q)));
  const k = E.sort.key;
  const val = (l) => (k === "name" ? plainText(l.pt || l.name) : k === "change" ? (l.spark ? l.spark.change : -Infinity) : k === "count" ? (uniq ? l.listings : l.volume) : k === "level" ? l.level : l.value);
  rows.sort((a, b) => {
    const x = val(a), y = val(b);
    return (typeof x === "string" ? x.localeCompare(y, LOCALE()) : x - y) * E.sort.dir;
  });
  return rows;
}

function drawEcoList() {
  const box = $("#elist");
  const d = E.data;
  if (!d) {
    box.innerHTML = E.loading ? `<p class="tp vazio">${L("Buscando no poe.ninja…", "Loading from poe.ninja…")}</p>` : E.error ? `<div class="vazio">${notice(esc(E.error))}<button data-eact="retry">${L("Tentar de novo", "Try again")}</button></div>` : "";
    return;
  }
  const uniq = d.kind === "stash";
  const rows = ecoRows();
  const th = (key, label, cls = "") => {
    const on = E.sort.key === key;
    return `<th class="${cls}"><button data-esort="${key}"${on ? ' class="on"' : ""} aria-sort="${on ? (E.sort.dir < 0 ? "descending" : "ascending") : "none"}">${label}${on ? (E.sort.dir < 0 ? " ▼" : " ▲") : ""}</button></th>`;
  };
  const head = `<tr><th class="eic"></th>${th("name", L("Nome", "Name"))}${uniq ? th("level", L("Nível", "Level"), "rt elv") : ""}${th("value", L("Valor", "Value"), "rt")}${th("change", L("Últimos 7 dias", "Last 7 days"), "rt")}${uniq ? th("count", L("Anúncios", "Listings"), "rt") : th("count", L("Volume 24 h", "24 h volume"), "rt")}${uniq ? "<th></th>" : ""}</tr>`;
  const body = rows
    .slice(0, 1000)
    .map((l, i) => {
      const icon = l.icon ? `<img loading="lazy" src="${esc(iconSrc(l.icon))}" alt="">` : "";
      const sub = [l.pt, uniq ? l.base : "", l.corrupted ? L("corrompido", "corrupted") : ""].filter(Boolean).map(esc).join(" · ");
      const wk = wikiKey(l.name, uniq);
      const name = wk ? `<button class="elink" data-openwiki="${esc(wk)}" title="${L("Ver na Wiki", "See in the Wiki")}">${esc(l.name)}</button>` : esc(l.name);
      const few = uniq && l.listings < 20 ? ` class="efew" title="${L("Poucos anúncios: o preço pode estar errado ou manipulado", "Few listings: the price may be wrong or manipulated")}"` : "";
      return `<tr><td class="eic">${icon}</td><td>${name}${sub ? `<div class="sub">${sub}</div>` : ""}</td>${uniq ? `<td class="rt elv">${l.level || ""}</td>` : ""}<td class="rt">${ecoValue(l, d.rates)}</td><td class="rt esp">${smallSpark(l.spark)}${change(l.spark)}</td><td class="rt"><span${few}>${uniq ? l.listings.toLocaleString(LOCALE()) : amount(l.volume) + " div"}</span></td>${uniq ? `<td class="rt"><button data-etrade="${i}">Trade</button></td>` : ""}</tr>`;
    })
    .join("");
  E.shown = rows;
  box.innerHTML = rows.length ? `<table class="etab">${head}${body}</table>${rows.length > 1000 ? `<p class="sub">${L(`Mostrando 1000 de ${rows.length}. Use o filtro.`, `Showing 1000 of ${rows.length}. Use the filter.`)}</p>` : ""}` : `<p class="tp vazio">${L(`Nada com “${esc(E.q)}” nesta categoria.`, `Nothing matching “${esc(E.q)}” in this category.`)}</p>`;
}

function drawEco() {
  if (tab !== "eco") return;
  drawEcoNav();
  const d = E.data;
  $("#etit").textContent = ecoName(E.type);
  $("#esub").textContent = d ? `poe.ninja · ${d.league} · ${ago(d.savedAt)} · ${d.lines.length} ${L("itens", "items")}` : "";
  $("#eliga").innerHTML = E.leagues.length ? E.leagues.map((l) => `<option${l.name === E.league ? " selected" : ""}>${esc(l.name)}</option>`).join("") : `<option>${L("Carregando…", "Loading…")}</option>`;
  $("#eliga").disabled = !E.leagues.length;
  $("#eninja").disabled = !(d && d.page);
  $("#enotes").innerHTML = d && d.old ? notice(L(`Não consegui atualizar agora. Mostrando os preços salvos ${esc(ago(d.savedAt))}.`, `Could not update now. Showing prices saved ${esc(ago(d.savedAt))}.`)) : "";
  drawEcoList();
}

async function loadEco(force) {
  const ask = ++E.ask;
  E.loading = true;
  E.error = "";
  E.data = null;
  drawEco();
  try {
    const data = await window.wiki.economy(E.type, !!force);
    if (ask !== E.ask) return;
    E.data = data;
    E.league = data.league;
  } catch (e) {
    if (ask !== E.ask) return;
    E.error = e.message;
  }
  E.loading = false;
  drawEco();
}

async function ecoLeagues() {
  try {
    const r = await window.wiki.leagues();
    E.leagues = r.list;
    E.league = r.current;
  } catch {}
  drawEco();
}

// Abre a Economia numa categoria, ja filtrada (usado pelo Price Check)
function ecoOpen(type, q) {
  if (ECO_NAME.has(type) && type !== E.type) {
    E.type = type;
    E.data = null;
  }
  E.q = q || "";
  $("#eq").value = E.q;
  setTab("eco");
  if (!E.leagues.length) ecoLeagues();
  if (!E.data && !E.loading) loadEco(false);
}

$("#enav").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-ecat]");
  if (!b || b.dataset.ecat === E.type) return;
  E.type = b.dataset.ecat;
  E.sort = { key: "value", dir: -1 };
  loadEco(false);
});
$("#eq").addEventListener("input", (ev) => {
  E.q = ev.target.value;
  if (E.data) drawEcoList();
});
$("#eshow").addEventListener("change", (ev) => {
  E.show = ev.target.value;
  if (E.data) drawEcoList();
});
$("#eatt").addEventListener("click", () => loadEco(true));
// Abre a mesma categoria e liga no site do poe.ninja
$("#eninja").addEventListener("click", () => {
  if (E.data && E.data.page) window.wiki.open(E.data.page).catch(() => {});
});
$("#eliga").addEventListener("change", async (ev) => {
  try {
    leagueChanged(await window.wiki.setLeague(ev.target.value));
  } catch (e) {
    $("#enotes").innerHTML = notice(esc(e.message));
  }
});

// Liga trocada (Economia, Price Check ou engrenagem): as tres usam a mesma
function leagueChanged(name) {
  E.league = P.league = name;
  E.data = null;
  P.data = null;
  T.data = null;
  if (tab === "eco") loadEco(false);
  else if (tab === "price" && P.item) loadPrice(false);
  else drawPrice();
}
$("#elist").addEventListener("click", async (ev) => {
  const s = ev.target.closest("[data-esort]");
  if (s) {
    const key = s.dataset.esort;
    E.sort = E.sort.key === key ? { key, dir: -E.sort.dir } : { key, dir: key === "name" ? 1 : -1 };
    return drawEcoList();
  }
  if (ev.target.closest("[data-eact=retry]")) return loadEco(false);
  const t = ev.target.closest("[data-etrade]");
  if (t && E.shown) {
    const l = E.shown[+t.dataset.etrade];
    if (!l) return;
    t.disabled = true;
    t.textContent = L("Abrindo…", "Opening…");
    try {
      await window.wiki.tradeOpen({ name: l.name, base: l.base });
      t.textContent = "Trade";
    } catch (e) {
      $("#enotes").innerHTML = notice(esc(e.message));
      t.textContent = "Trade";
    }
    t.disabled = false;
  }
});
document.querySelectorAll("[data-tab=eco]").forEach((b) =>
  b.addEventListener("click", () => {
    if (!E.leagues.length) ecoLeagues();
    if (!E.data && !E.loading) loadEco(false);
  }),
);
