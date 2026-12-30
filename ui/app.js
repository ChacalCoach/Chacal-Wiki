"use strict";
// Trocar aqui quando o Chacal passar a chave Pix
const PIX = "f08f5afe-14ad-405b-a80a-7e667efae36d";
const PAYPAL = "erickglsantos@hotmail.com";

// Filtros da busca: id -> [tipos, nome PT, nome EN]
const FILTERS = {
  all: [null, "Tudo", "All"],
  keywords: [["Keywords"], "Palavras-chave", "Keywords"],
  gems: [["Skill Gems", "Support Gems", "Meta Skill Gem"], "Gemas", "Gems"],
  uniques: [["Unique"], "Únicos", "Uniques"],
  passives: [["Passive"], "Passivas", "Passives"],
  currency: [["Stackable Currency", "Omen", "Augment"], "Moedas", "Currency"],
  monsters: [["Monster"], "Monstros", "Monsters"],
  areas: [["WorldAreas"], "Áreas", "Areas"],
};
// Tipos traduzidos (so em PT); os outros aparecem em ingles, como no poe2db
const TYPES = {
  Keywords: "Palavra-chave", "Skill Gems": "Gema de habilidade", "Support Gems": "Gema de suporte", "Meta Skill Gem": "Gema meta",
  Unique: "Único", Passive: "Passiva", "Stackable Currency": "Moeda", Omen: "Presságio", Augment: "Aprimoramento",
  Monster: "Monstro", WorldAreas: "Área", "Body Armours": "Peitoral", Belts: "Cinto", Quest: "Missão", Ascendancy: "Ascendência",
  Gloves: "Luvas", Boots: "Botas", Helmets: "Elmo", Shields: "Escudo", Rings: "Anel", Amulets: "Amuleto", Wands: "Varinha",
  Bows: "Arco", Jewels: "Joia", Achievements: "Conquista", Character: "Personagem", "Item Classes": "Tipo de item",
};

// Grupos dos relacionados, na ordem em que aparecem
const GROUPS = {
  unique: ["Únicos", "Uniques"], gem: ["Gemas", "Gems"], support: ["Suportes", "Supports"], passive: ["Passivas", "Passives"], item: ["Itens", "Items"],
  augment: ["Aprimoramentos", "Augments"], currency: ["Moedas", "Currency"], timeless: ["Joia atemporal", "Timeless jewel"], keyword: ["Palavras-chave", "Keywords"],
  supportedBy: ["Suportes compatíveis", "Supported by"], supports: ["Gemas compatíveis", "Supports gems"], quality: ["Qualidade das gemas", "Gem quality"],
};

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const date = (t) => new Date(t).toLocaleDateString(LOCALE());
const typeName = (e) => (lang === "pt" && TYPES[e.t]) || e.t || L("Página", "Page");

let entries = [], byValue = new Map(), updatedAt = 0;
let lang = "pt", filter = "all";
let cur = null, page = null, pageError = "", loading = false;
let results = [];
const STEP = 40; // blocos mostrados por vez
let group = "", cardFilter = "", shown = STEP;
let mon = 0, level = 0, levelError = "", levelTimer = 0; // monstro: versao e nivel escolhidos
const levels = new Map(); // niveis ja buscados nesta pagina
const history = [];

function setIndex(data) {
  entries = data.entries.map(([v, en, pt, t]) => ({ v, en, pt, t, a: norm(en), b: norm(pt) }));
  byValue = new Map(entries.map((e) => [e.v, e]));
  updatedAt = data.updatedAt;
  clearNames();
  $("#lista").textContent = L("Lista de ", "List from ") + date(updatedAt);
}

const score = (s, q) => (s === q ? 0 : s.startsWith(q) ? 1 : s.includes(" " + q) ? 2 : s.includes(q) ? 3 : 9);

function find(text, types) {
  const q = norm(text.trim());
  const pool = types ? entries.filter((e) => types.includes(e.t)) : entries;
  if (!q) return [...pool].sort((x, y) => x[lang].localeCompare(y[lang], LOCALE()));
  return pool
    .map((e) => [Math.min(score(e.a, q), score(e.b, q)), e])
    .filter((x) => x[0] < 9)
    .sort((x, y) => x[0] - y[0] || x[1].a.length - y[1].a.length || x[1].a.localeCompare(y[1].a))
    .map((x) => x[1]);
}

function drawList() {
  const q = $("#q").value.trim();
  results = find(q, (FILTERS[filter] || FILTERS.all)[0]);
  const n = results.length.toLocaleString(LOCALE());
  const head = q ? `${n} ${L("resultado", "result")}${results.length === 1 ? "" : "s"}` : `${n} ${L("páginas na busca", "pages to search")}`;
  $("#res").innerHTML =
    `<div class="n">${head}</div>` +
    results
      .slice(0, 60)
      .map((e) => `<button class="r ${e.v === cur ? "sel" : ""}" data-v="${esc(e.v)}">${esc(e[lang])}<small>${esc(typeName(e))}</small></button>`)
      .join("") +
    (results.length > 60 ? `<div class="n">${L("Digite mais para filtrar", "Type more to narrow it down")}</div>` : "");
}

// Icones dos filtros (tema)
const FICON = {
  all: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.2"/></svg>',
  keywords: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 12.5V4.2C3 3.5 3.5 3 4.2 3h8.3l9 9-9.5 9.5z"/><circle cx="8" cy="8" r="1.8" fill="#0d0a08"/></svg>',
  gems: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 3h11l4 5.5L12 21 2.5 8.5z"/><path d="M2.5 8.5h19M9 3l3 18 3-18" stroke="#0d0a08" stroke-width="1.2" fill="none"/></svg>',
  uniques: '<svg class="c-gold" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.6L12 17.1l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z"/></svg>',
  passives: '<svg class="c-or" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="4.5" r="2.5"/><circle cx="4.5" cy="18.5" r="2.5"/><circle cx="19.5" cy="18.5" r="2.5"/><circle cx="12" cy="13" r="2"/><path d="M11 6.5h2V11h-2zM10.6 14.3l1.4 1.4-5.4 2.6-.9-1.6zM13.4 14.3l-1.4 1.4 5.4 2.6.9-1.6z"/></svg>',
  currency: '<svg class="c-gold" viewBox="0 0 24 24" fill="currentColor"><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 7.5c0 1.7 3.6 3 8 3s8-1.3 8-3v3c0 1.7-3.6 3-8 3s-8-1.3-8-3zM4 12.5c0 1.7 3.6 3 8 3s8-1.3 8-3v3c0 1.7-3.6 3-8 3s-8-1.3-8-3z"/></svg>',
  monsters: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c-4.9 0-8.5 3.3-8.5 8 0 2.6 1.2 4.5 3 5.6V20c0 .8.7 1.5 1.5 1.5h8c.8 0 1.5-.7 1.5-1.5v-3.9c1.8-1.1 3-3 3-5.6 0-4.7-3.6-8-8.5-8z"/><circle cx="8.6" cy="11" r="2.3" fill="#0d0a08"/><circle cx="15.4" cy="11" r="2.3" fill="#0d0a08"/><path d="M11 15.5h2l-1-2z" fill="#0d0a08"/></svg>',
  areas: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7.5 7.5 0 0 0-7.5 7.5C4.5 15 12 22 12 22s7.5-7 7.5-12.5A7.5 7.5 0 0 0 12 2z"/><circle cx="12" cy="9.5" r="2.8" fill="#0d0a08"/></svg>',
};

function drawBars() {
  $("#fil").innerHTML = Object.entries(FILTERS)
    .map(([k, f]) => `<button data-f="${k}" class="${k === filter ? "on" : ""}" aria-pressed="${k === filter}">${FICON[k] || ""}${L(f[1], f[2])}</button>`)
    .join("");
  $("#bk").disabled = !history.length;
}

const plain = (s) => s.replace(/\[\[[^|\]]+\|([^\]]*)\]\]/g, "$1");
const rich = (s) =>
  esc(s).replace(/\[\[([^|\]]+)\|([^\]]*)\]\]/g, (_, v, t) => (v === cur ? t : `<a role="link" tabindex="0" data-v="${v}">${t}</a>`));
const iconSrc = (url) => "icone://" + encodeURIComponent(url);
const EN_BADGE = ` <span class="en" title="Sem português confiável: mostrando o inglês">EN</span>`;

function cardHtml(c) {
  const d = lang === "pt" && c.pt ? c.pt : c;
  const name = c.v && c.v !== cur ? `<a role="link" tabindex="0" class="cn ${c.group}" data-v="${esc(c.v)}">${esc(d.name)}</a>` : `<span class="cn ${c.group}">${esc(d.name)}</span>`;
  const en = lang === "pt" && !c.pt ? EN_BADGE : "";
  return `<div class="c"><div class="ci">${c.icon ? `<img src="${iconSrc(c.icon)}" alt="">` : ""}</div><div>${name}${d.base ? ` <small>${esc(d.base)}</small>` : ""}${en}${d.lines.map((l) => `<p>${rich(l)}</p>`).join("")}</div></div>`;
}


function boxHtml(b) {
  const d = lang === "pt" && b.pt ? b.pt : b;
  return `<div class="c"><div class="ci">${b.icon ? `<img src="${iconSrc(b.icon)}" alt="">` : ""}</div><div><span class="cn">${esc(sectionTitle(d.title || b.title))}</span>${lang === "pt" && !b.pt ? EN_BADGE : ""}${d.lines.map((l) => `<p>${rich(l)}</p>`).join("")}</div></div>`;
}

function tableHtml(t, q) {
  const usePt = lang === "pt" && t.pt;
  const cols = usePt ? t.pt.cols : t.cols;
  const rows = t.rows.map((r, i) => [usePt && t.pt.rows[i] ? t.pt.rows[i] : r, r]).filter(([a, b]) => !q || norm(plain(a.join(" "))).includes(q) || norm(plain(b.join(" "))).includes(q));
  const notes =
    (t.market ? notice(L(`Preços salvos em ${date(page.savedAt)} e podem ter mudado. Para renovar, use "Atualizar página".`, `Prices saved on ${date(page.savedAt)} and may have changed. To refresh, use "Refresh page".`)) : "") +
    (lang === "pt" && !t.pt ? `<p class="tp">${EN_BADGE} Tabela em inglês, porque o português não pôde ser conferido.</p>` : "") +
    (t.cut ? notice(L("Esta tabela é muito grande. O resto está no poe2db.", "This table is very large. The rest is on poe2db.")) : "");
  return {
    total: rows.length,
    html: rows.length
      ? `${notes}<div class="tb"><table>${cols.length ? `<thead><tr>${cols.map((c) => `<th>${esc(colTitle(c, lang))}</th>`).join("")}</tr></thead>` : ""}<tbody>${rows
          .slice(0, shown)
          .map(([r]) => `<tr>${r.map((c) => `<td>${c.split("\n").map(rich).join("<br>")}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`
      : "",
  };
}

// Barra unica: relacionados por grupo, tabelas e outros quadros da pagina
function pageTabs() {
  const count = {};
  for (const c of page.cards) count[c.group] = (count[c.group] || 0) + 1;
  const list = Object.keys(GROUPS).filter((g) => count[g]).map((g) => [g, L(...GROUPS[g]), count[g]]);
  const used = {};
  page.extra.tables.forEach((t, i) => {
    const title = tableTitle(t);
    used[title] = (used[title] || 0) + 1;
    list.push(["t" + i, used[title] > 1 ? `${title} (${used[title]})` : title, t.rows.length]);
  });
  if (page.extra.boxes.length) list.push(["boxes", L("Mais informações", "More information"), page.extra.boxes.length]);
  return list;
}

function relatedHtml() {
  const tabs = pageTabs();
  if (!tabs.length) return "";
  if (!tabs.some((t) => t[0] === group)) group = tabs[0][0];
  return `<h3>${L("Nesta página do poe2db", "On this poe2db page")}</h3><div class="rel" id="grupos">${tabs
    .map(([g, name, n]) => `<button data-g="${g}" class="${g === group ? "on" : ""}" aria-pressed="${g === group}">${esc(name)} <small>${n}</small></button>`)
    .join("")}</div><input id="cf" placeholder="${L("Filtrar esta lista…", "Filter this list…")}" aria-label="${L("Filtrar esta lista", "Filter this list")}" autocomplete="off" spellcheck="false" value="${esc(cardFilter)}"><div id="cards"></div><button id="mais" data-a="more" hidden></button>`;
}

function drawCards() {
  const box = $("#cards");
  if (!box || !page) return;
  const q = norm(cardFilter.trim());
  const text = (d) => norm([d.name || d.title, d.base || "", ...d.lines.map(plain)].join(" "));
  const match = (c) => !q || text(c).includes(q) || (c.pt && text(c.pt).includes(q));
  const table = /^t\d+$/.test(group) ? page.extra.tables[+group.slice(1)] : null;
  let html, total;
  if (table) ({ html, total } = tableHtml(table, q));
  else {
    const list = (group === "boxes" ? page.extra.boxes : page.cards.filter((c) => c.group === group)).filter(match);
    html = list.slice(0, shown).map(group === "boxes" ? boxHtml : cardHtml).join("");
    total = list.length;
  }
  box.classList.toggle("wide", !!table);
  box.innerHTML = html || `<p class="tp">${L("Nada encontrado nesta lista.", "Nothing found in this list.")}</p>`;
  const more = total - shown;
  $("#mais").hidden = more <= 0;
  $("#mais").textContent = `${L("Mostrar mais", "Show more")} (${more})`;
  document.querySelectorAll("[data-g]").forEach((b) => {
    b.classList.toggle("on", b.dataset.g === group);
    b.setAttribute("aria-pressed", b.dataset.g === group);
  });
}

// ---------- Monstros ----------

const statValue = (s) =>
  s.res.length
    ? s.res.map((r) => `<span class="res ${r.el}" title="${esc([elName(r.el), rarityText(r.tip)].filter(Boolean).join(": "))}">${elName(r.el)} ${esc(r.v)}</span>`).join(" ")
    : rich(s.v.replace(/ Second$/, " s"));
const statsHtml = (stats) =>
  `<div class="st">${stats
    .map((s) => `<div class="${s.res.length ? "big" : ""}"${s.tip ? ` title="${esc(s.tip)}"` : ""}><small>${rich(statLabel(s, lang))}</small><b>${statValue(s)}</b></div>`)
    .join("")}</div>`;

const baseLevel = (m) => parseInt((m.level.stats.find((s) => s.name === "Level") || { v: "1" }).v, 10) || 1;
const areaOf = (m) => {
  const i = m.fields.findIndex((f) => f[0] === "Area");
  return i < 0 ? "" : plain(((lang === "pt" && m.fieldsPt) || m.fields)[i][1]);
};

function skillHtml(s) {
  const usePt = lang === "pt" && s.pt;
  return `<div class="c sk" title="${L("Nome interno no jogo", "Internal game name")}: ${esc(s.code)}"><div><span class="cn gem">${esc(s.name)}</span>${lang === "pt" && !s.pt ? EN_BADGE : ""}${(usePt ? s.pt : s.lines).map((l) => `<p>${rich(l)}</p>`).join("")}</div></div>`;
}

function currentLevel(m) {
  return level === baseLevel(m) && !levels.has(m.id + "|" + level) ? m.level : levels.get(m.id + "|" + level);
}

function drawMonster() {
  const el = $("#mon");
  const list = page ? page.extra.monsters : [];
  if (!el || !list.length) return;
  const m = list[mon] || list[0];
  if (!level) level = baseLevel(m);
  const usePt = lang === "pt" && m.pt;
  const head = (usePt ? m.pt : m.lines).map((l) => `<p>${rich(l)}</p>`).join("") + (lang === "pt" && !m.pt && m.lines.length ? `<p>${EN_BADGE}</p>` : "");
  const traits = m.traits.map((t) => `<span class="tr ${t.s}">${t.icon ? `<img src="${iconSrc(t.icon)}" alt="">` : ""}${esc(traitText(t))}</span>`).join("");
  const fields = (lang === "pt" && m.fieldsPt) || m.fields;
  const tips = (stats) => stats.flatMap((s) => [...(s.tip ? [[statLabel(s, lang), s.tip]] : []), ...s.res.filter((r) => r.tip).map((r) => [statLabel(s, lang) + " · " + elName(r.el), rarityText(r.tip)])]);
  const now = currentLevel(m);
  let levelBody;
  if (levelError) levelBody = notice(esc(levelError)) + `<p><button data-a="level">${L("Tentar de novo", "Try again")}</button></p>`;
  else if (!now) levelBody = `<p class="tp">${L(`Buscando o nível ${level} no poe2db…`, `Loading level ${level} from poe2db…`)}</p>`;
  else {
    const full = now.skills.filter((s) => s.lines.length);
    const bare = now.skills.filter((s) => !s.lines.length);
    const formulas = [...tips(m.stats), ...tips(now.stats)];
    levelBody =
      (now.source === "old" ? notice(L(`Não consegui atualizar este nível. Mostrando a cópia salva em ${date(now.savedAt)}.`, `Could not update this level. Showing the copy saved on ${date(now.savedAt)}.`)) : "") +
      statsHtml(now.stats.filter((s) => s.name !== "Level")) +
      (formulas.length ? `<details><summary>${L("Resistência por raridade e fórmulas", "Resistance by rarity and formulas")}</summary>${formulas.map(([a, b]) => `<p><b>${esc(plain(a))}:</b> ${esc(b)}</p>`).join("")}</details>` : "") +
      (now.skills.length ? `<h3>${L("Habilidades no nível", "Skills at level")} ${level} <small>${now.skills.length}</small></h3><p class="tp">${L("Os nomes são os internos do jogo, porque o poe2db não tem os oficiais. Os valores são os básicos da habilidade.", "Names are the game's internal ones, because poe2db does not have the official names. Values are the skill's base values.")}</p>` : "") +
      `<div class="sks">${full.map(skillHtml).join("")}</div>` +
      (bare.length ? `<p class="tp">${L("Sem detalhes no site", "No details on the site")}: ${[...new Set(bare.map((s) => s.name))].map(esc).join(", ")}.</p>` : "");
  }
  el.innerHTML =
    (list.length > 1
      ? `<h3>${L("Versões deste monstro", "Versions of this monster")}</h3><div class="rel">${list
          .map((x, i) => `<button data-m="${i}" class="${x === m ? "on" : ""}" aria-pressed="${x === m}">${i + 1}. ${esc(areaOf(x) || L("Sem área", "No area"))} <small>${L("nível", "level")} ${baseLevel(x)}</small></button>`)
          .join("")}</div>`
      : "") +
    `<div class="mh">${head}</div>${traits ? `<div class="trs">${traits}</div>` : ""}` +
    (fields.length ? `<div class="fd">${fields.map(([, v], i) => (m.fields[i][0] === "Area" && (usePt ? m.pt : m.lines).some((l) => /^(Area|Área):/.test(l)) ? "" : `<p><small>${esc(fieldLabel(m.fields[i][0]))}</small> ${rich(yesNo(v))}</p>`)).join("")}</div>` : "") +
    `<h3>${L("Status base", "Base stats")}</h3>${statsHtml(m.stats)}` +
    `<h3 class="lv"><label for="nivel">${L("Status no nível", "Stats at level")}</label> <select id="nivel">${Array.from({ length: 90 }, (_, i) => `<option${i + 1 === level ? " selected" : ""}>${i + 1}</option>`).join("")}</select></h3>` +
    `<p class="tp">${L("Sem bônus de mapa, atlas, altares ou efeitos do monstro.", "Without map, atlas, altar or monster effect bonuses.")}</p>${levelBody}`;
}

async function loadLevel() {
  const asked = cur, askedPage = page, m = page && page.extra.monsters[mon], n = level;
  levelError = "";
  if (!m) return;
  const key = m.id + "|" + n;
  drawMonster();
  if (currentLevel(m)) return;
  const same = () => asked === cur && askedPage === page && m === page.extra.monsters[mon] && n === level;
  try {
    const data = await window.wiki.level(asked, m.id, n);
    if (askedPage === page) levels.set(key, data);
  } catch (e) {
    if (same()) levelError = e.message;
  }
  if (!same()) return; // ja escolheu outra coisa
  const focused = document.activeElement && document.activeElement.id === "nivel";
  drawMonster();
  if (focused) $("#nivel").focus();
}

// Codigos internos, fechados no fim da pagina
function techHtml() {
  const x = page.extra;
  const m = x.monsters[mon];
  const now = m && currentLevel(m);
  const rows = [
    ...x.tech.map(([a, b]) => `${a}: ${b}`),
    ...x.raw,
    ...(m ? m.raw : []),
    ...(now ? now.skills.flatMap((s) => [`${L("Habilidade", "Skill")} ${s.code}`, ...s.raw.map((r) => "– " + r)]) : []),
  ];
  return rows.length ? `<details id="tec"><summary>${L("Dados técnicos do jogo", "Technical game data")} <small>${rows.length}</small></summary>${rows.map((r) => `<p>${esc(r)}</p>`).join("")}</details>` : "";
}

const notice = (t) => `<div class="av">${t}</div>`;

function drawPage() {
  const e = byValue.get(cur);
  $("#pg").classList.toggle("arte", !e);
  if (!e) {
    $("#pg").innerHTML = `<article><p>${L("Digite o nome em inglês ou português e escolha um resultado.", "Type the name in English or Portuguese and pick a result.")}</p></article>`;
    return;
  }
  let body = "", notes = "", icon = "", foot = "", related = "", monster = "", tech = "";
  if (loading) body = `<p class="tp">${L("Buscando no poe2db…", "Loading from poe2db…")}</p>`;
  else if (pageError) body = notice(esc(pageError)) + `<p><button data-a="retry">${L("Tentar de novo", "Try again")}</button> <button data-a="site">${L("Abrir no poe2db", "Open on poe2db")}</button></p>`;
  else if (page) {
    const usePt = lang === "pt" && page.pt;
    if (page.source === "old") notes += notice(L(`Não consegui atualizar agora. Mostrando a cópia salva em ${date(page.savedAt)}.`, `Could not update now. Showing the copy saved on ${date(page.savedAt)}.`));
    if (lang === "pt" && !page.pt && page.us.length) {
      notes += notice(
        page.ptState === "different"
          ? "O português tem dados diferentes. Mostrando o texto em inglês, que vale como referência."
          : page.ptState === "error"
            ? "Não consegui buscar o português agora. Mostrando o texto em inglês."
            : "Esta página não tem texto em português. Mostrando em inglês.", // so aparece em PT
      );
    }
    const x = page.extra;
    // O quadro do monstro ja aparece junto dos status
    const inMonster = page.us.length && x.monsters.some((m) => page.us.every((l) => m.lines.includes(l)));
    const lines = inMonster ? [] : (usePt ? page.pt : page.us).filter((l, i) => !(i === 0 && (l === e.en || l === e.pt)));
    if (x.monsters.length) monster = `<div id="mon"></div>`;
    tech = techHtml();
    body = lines.map((l) => `<p>${rich(l)}</p>`).join("") || (page.cards.length || x.monsters.length || x.tables.length || x.boxes.length ? "" : `<p>${L("O poe2db não tem um texto simples para esta página. Abra no site para ver tudo.", "poe2db has no plain text for this page. Open it on the site to see everything.")}</p>`);
    if (x.fields.length) body += `<div class="fd">${x.fields.map(([a, b]) => `<p><small>${esc(fieldLabel(a))}</small> ${esc(fieldValue(b))}</p>`).join("")}</div>`;
    related = relatedHtml();
    if (page.cut) body += notice(L("Esta página é muito grande. O resto está no poe2db.", "This page is very large. The rest is on poe2db."));
    if (page.icon) icon = `<img src="${iconSrc(page.icon)}" alt="">`;
    foot = `<div class="pf"><button data-a="site">${L("Ver página completa no poe2db", "See full page on poe2db")}</button><button data-a="retry">${L("Atualizar página", "Refresh page")}</button><span class="tp">${L("Salva em", "Saved on")} ${date(page.savedAt)}</span></div>`;
  }
  // Palavras-chave com nome parecido (so compara o nome)
  const word = norm(e.en).split(" ")[0].slice(0, 5);
  const similar =
    e.t === "Keywords" && word.length > 4
      ? entries.filter((x) => x.v !== cur && x.a.includes(word)).sort((a, b) => a.a.length - b.a.length).slice(0, 10)
      : [];
  const other = lang === "pt" && e.en !== e.pt ? " · " + esc(e.en) : "";
  $("#pg").innerHTML =
    `<article class="${e.t === "Keywords" ? "" : "it"}"><div class="top">${icon}<div><h2>${esc(e[lang])}</h2><div class="tp">${esc(typeName(e))}${other}</div></div></div>` +
    notes + body + monster + related +
    (similar.length ? `<h3>${L("Nomes parecidos", "Similar names")}</h3><div class="rel">${similar.map((x) => `<button data-v="${esc(x.v)}">${esc(x[lang])}</button>`).join("")}</div>` : "") +
    tech + foot + `</article>`;
  drawMonster();
  drawCards();
}

async function load(force) {
  const asked = cur;
  loading = true;
  pageError = "";
  page = null;
  mon = level = 0;
  levelError = "";
  levels.clear();
  drawPage();
  $("#pg").scrollTop = 0;
  let data = null, error = "";
  try {
    data = await window.wiki.page(asked, force);
  } catch (e) {
    error = e.message;
  }
  if (asked !== cur) return; // ja abriu outra pagina
  loading = false;
  page = data;
  pageError = error;
  drawPage();
  if (data && data.stale) freshPage(asked, data);
}

// Pagina salva mais velha que a lista: busca a nova por tras e troca sem tirar a pessoa do lugar
async function freshPage(asked, old) {
  const data = await window.wiki.page(asked, true).catch(() => null);
  if (!data || asked !== cur || page !== old) return;
  page = data;
  const top = $("#pg").scrollTop;
  const typing = document.activeElement && document.activeElement.id === "cf" ? document.activeElement.selectionStart : -1;
  if (mon >= page.extra.monsters.length) mon = level = 0;
  drawPage();
  $("#pg").scrollTop = top;
  if (typing >= 0 && $("#cf")) {
    $("#cf").focus();
    $("#cf").setSelectionRange(typing, typing);
  }
}

function open(value, back) {
  if (value === cur || !byValue.has(value)) return;
  if (cur && !back) history.push(cur);
  cur = value;
  group = "";
  cardFilter = "";
  shown = STEP;
  drawBars();
  drawList();
  load(false);
}

async function goBack() {
  while (history.length) {
    const v = history.pop();
    if (byValue.has(v) && v !== cur) return open(v, true);
  }
  drawBars();
}

// Troca o idioma do app inteiro
function setLang(l) {
  lang = l === "en" ? "en" : "pt";
  window.wiki.setLang(lang).catch(() => {});
  applyStatic();
  $("#idioma").value = lang;
  drawBars();
  drawList();
  drawPage();
  drawMods();
  drawPrice();
  drawEco();
  drawFilter();
  drawSaved();
  redrawRegex();
  $("#mkmsg").textContent = "";
  window.wiki.info().then(showInfo).catch(() => {});
  if (updatedAt) $("#lista").textContent = L("Lista de ", "List from ") + date(updatedAt);
  drawNewVersion();
}

// Aviso de versao nova no rodape. Se der para atualizar com um clique, abre a janela que atualiza;
// senao (versao com a base nova do programa), leva para a pagina de download.
let newVersion = null;
let upd = { light: false, failed: false, phase: "", percent: 0, error: "" }; // phase: "", "down" ou "restart"
function drawNewVersion() {
  const b = $("#novaver");
  b.hidden = !newVersion;
  if (!newVersion) return;
  b.textContent = L(`Nova versão ${newVersion}`, `New version ${newVersion}`);
  b.title = upd.light
    ? L("Atualiza o app com um clique", "Updates the app with one click")
    : L("Abre a página de download no GitHub: baixe o zip novo e extraia.", "Opens the download page on GitHub: download the new zip and extract it.");
  drawUpdate();
}
function drawUpdate() {
  const run = upd.phase !== "";
  $("#updt").textContent = L(`Nova versão ${newVersion || ""}`, `New version ${newVersion || ""}`);
  $("#updmsg").textContent = upd.failed
    ? L("Esta versão não abriu neste PC, e o app voltou para a anterior. Você pode tentar de novo ou esperar a próxima.", "This version did not open on this PC, so the app went back to the previous one. You can try again or wait for the next one.")
    : L("O app baixa a versão nova, confere e abre de novo em alguns segundos. Suas configurações, buscas salvas e filtros continuam iguais.", "The app downloads the new version, checks it and opens again in a few seconds. Your settings, saved searches and filters stay the same.");
  $("#updbar").hidden = !run;
  $("#updbar").value = upd.phase === "restart" ? 100 : upd.percent;
  $("#updstat").textContent = upd.error || { down: L(`Baixando… ${upd.percent}%`, `Downloading… ${upd.percent}%`), restart: L("Pronto! Abrindo a versão nova…", "Done! Opening the new version…") }[upd.phase] || "";
  $("#updstat").classList.toggle("erro", !!upd.error);
  $("#updgo").disabled = run;
  $("#updgo").textContent = upd.error || upd.failed ? L("Tentar de novo", "Try again") : L("Atualizar agora", "Update now");
  $("#updsite").textContent = L("Ver novidades", "See what's new");
}
function checkNewVersion() {
  window.wiki.newVersion().then((v) => {
    newVersion = v;
    drawNewVersion();
    return v && window.wiki.updateInfo().then((r) => {
      if (!r) return;
      upd.light = r.light;
      upd.failed = r.failed;
      drawNewVersion();
    });
  }).catch(() => {});
}
$("#novaver").addEventListener("click", () => (upd.light ? $("#upd").showModal() : openLink("releases")));
$("#updsite").addEventListener("click", () => openLink("releases"));
$("#updgo").addEventListener("click", async () => {
  Object.assign(upd, { phase: "down", percent: 0, error: "", failed: false });
  drawUpdate();
  try {
    await window.wiki.updateRun();
    upd.phase = "restart";
  } catch (e) {
    Object.assign(upd, { phase: "", error: e.message });
  }
  drawUpdate();
});
window.wiki.onUpdate((percent) => {
  upd.percent = percent;
  if (upd.phase === "down") drawUpdate();
});
checkNewVersion();
// Lista de busca velha (3 dias): o app busca a nova sozinho, sem travar a tela
async function autoRefresh() {
  const data = await window.wiki.autoRefresh().catch(() => null);
  if (!data) return;
  setIndex(data);
  drawList();
  loadModCats();
}

async function loadIndex() {
  try {
    setIndex(await window.wiki.index());
    loadModCats();
    drawList();
    drawPage();
  } catch (e) {
    $("#pg").innerHTML = `<article>${notice(esc(e.message))}<p><button data-a="index">${L("Tentar de novo", "Try again")}</button></p></article>`;
  }
}

async function refresh() {
  const b = $("#att");
  b.disabled = true;
  b.textContent = L("Atualizando…", "Updating…");
  try {
    setIndex(await window.wiki.refresh());
    drawList();
    if (cur && byValue.has(cur)) load(false);
    if (M.cat) loadMods(M.cat);
    b.textContent = L("Atualizada!", "Updated!");
  } catch (e) {
    b.textContent = L("Não deu agora", "Not now");
    b.title = e.message;
  }
  setTimeout(() => {
    b.textContent = L("Atualizar", "Update");
    b.disabled = false;
  }, 2500);
}

function showInfo(i) {
  $("#atalho").value = i.shortcutLabel;
  $("#atalho").dataset.key = i.shortcutLabel;
  $("#avatalho").textContent = i.shortcutActive ? "" : L(`${i.shortcutLabel} está em uso por outro programa. Clique no campo e escolha outro.`, `${i.shortcutLabel} is used by another program. Click the field and pick another.`);
  $("#autostart").checked = !!i.autostart;
  $("#versao").textContent = L("Versão ", "Version ") + i.version;
  $("#modstecla").value = i.modsLabel;
  $("#modstecla").dataset.key = i.modsLabel;
  if (!i.modsActive) $("#avatalho").textContent += " " + L(`${i.modsLabel} (Mods) está em uso por outro programa.`, `${i.modsLabel} (Mods) is used by another program.`);
  $("#precotecla").value = i.priceLabel;
  $("#precotecla").dataset.key = i.priceLabel;
  if (!i.priceActive) $("#avatalho").textContent += " " + L(`${i.priceLabel} (Price Check) está em uso por outro programa.`, `${i.priceLabel} (Price Check) is used by another program.`);
  drawMods();
}

// Campo do atalho: transforma a tecla apertada no formato do app
for (const id of ["#atalho", "#modstecla", "#precotecla"]) $(id).addEventListener("keydown", async (ev) => {
  if (ev.key === "Tab" || ev.key === "Escape") return;
  ev.preventDefault();
  if (["Control", "Alt", "Shift", "Meta"].includes(ev.key)) return;
  let key = ev.code.replace(/^(Key|Digit)/, "");
  const combo = [ev.ctrlKey && "Control", ev.altKey && "Alt", ev.shiftKey && "Shift", key].filter(Boolean).join("+");
  try {
    showInfo(await window.wiki.setShortcut(combo, ev.target.dataset.which));
    $("#avatalho").textContent = L("Atalho salvo!", "Shortcut saved!");
  } catch (e) {
    $("#avatalho").textContent = e.message;
  }
});

const openLink = (target) => window.wiki.open(target).catch(() => {});

document.addEventListener("click", (ev) => {
  const t = (s) => ev.target.closest(s);
  let x;
  if ((x = t("[data-v]"))) open(x.dataset.v);
  else if ((x = t("[data-g]"))) {
    group = x.dataset.g;
    shown = STEP;
    drawCards();
  } else if ((x = t("[data-m]"))) {
    mon = +x.dataset.m;
    level = 0;
    levelError = "";
    drawPage();
  }
  else if ((x = t("[data-f]"))) {
    filter = x.dataset.f;
    drawBars();
    drawList();
    $("#res").scrollTop = 0;
  } else if ((x = t("[data-link]"))) openLink(x.dataset.link);
  else if ((x = t("[data-a]"))) ({ retry: () => load(true), site: () => openLink(cur), index: loadIndex, level: loadLevel, modsretry: () => loadMods(M.cat, true), more: () => ((shown += STEP), drawCards()) })[x.dataset.a]();
  else if ((x = t("[data-close]"))) x.closest("dialog").close();
  else if (ev.target.matches("dialog")) ev.target.close();
});

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    if (!document.querySelector("dialog[open]")) window.wiki.hide();
  } else if (ev.key === "Enter") {
    if (ev.target.id === "q" && results[0] && $("#q").value.trim()) open(results[0].v);
    else if (ev.target.matches("a[data-v]")) open(ev.target.dataset.v);
  }
});

$("#q").addEventListener("input", () => {
  drawList();
  $("#res").scrollTop = 0;
});
$("#pg").addEventListener("input", (ev) => {
  if (ev.target.id !== "cf") return;
  cardFilter = ev.target.value;
  shown = STEP;
  drawCards();
});
$("#pg").addEventListener("change", (ev) => {
  if (ev.target.id !== "nivel") return;
  level = +ev.target.value;
  levelError = "";
  // Espera parar de mexer, para nao pedir todos os niveis do caminho
  clearTimeout(levelTimer);
  levelTimer = setTimeout(() => {
    const focused = document.activeElement && document.activeElement.id === "nivel";
    loadLevel();
    if (focused) $("#nivel").focus();
  }, 400);
});
// Icone que nao carregou some em vez de mostrar imagem quebrada
document.addEventListener("error", (ev) => ev.target.tagName === "IMG" && (ev.target.style.visibility = "hidden"), true);
$("#bk").addEventListener("click", goBack);
$("#x").addEventListener("click", () => window.wiki.hide());
$("#att").addEventListener("click", refresh);
// Engrenagem: configuracoes
$("#cfg").addEventListener("click", async () => {
  $("#idioma").value = lang;
  loadAccount();
  $("#avatalho").textContent = "";
  $("#config").showModal();
  try {
    const r = await window.wiki.leagues();
    $("#cliga").innerHTML = r.list.map((l) => `<option${l.name === r.current ? " selected" : ""}>${esc(l.name)}</option>`).join("");
  } catch (e) {
    $("#cliga").innerHTML = `<option>${esc(L("Sem lista de ligas", "No league list"))}</option>`;
  }
});
$("#idioma").addEventListener("change", (ev) => {
  setLang(ev.target.value);
  drawAccount();
});
// Conta do PoE (para o botao "Ir ao hideout")
let ACC = { logged: false, name: "" };
function drawAccount(busy) {
  $("#contaest").innerHTML = ACC.logged
    ? `<span class="hok">✔ ${esc(L("Conectado", "Connected"))}</span>${ACC.name ? ` ${esc(L("como", "as"))} <b>${esc(ACC.name)}</b>` : ""}`
    : esc(busy ? L("Faça o login na janela que abriu…", "Sign in on the window that opened…") : L("Não conectado", "Not connected"));
  $("#contabt").textContent = ACC.logged ? L("Sair da conta", "Sign out") : L("Entrar na conta", "Sign in");
  $("#contabt").disabled = !!busy;
}
async function loadAccount() {
  try {
    ACC = await window.wiki.account();
  } catch {}
  drawAccount();
}
loadAccount();
window.wiki.onAccount(loadAccount);
$("#contabt").addEventListener("click", async () => {
  const was = ACC.logged;
  drawAccount(!was);
  try {
    ACC = was ? await window.wiki.logout() : await window.wiki.login();
  } catch (e) {
    $("#avatalho").textContent = e.message;
  }
  drawAccount();
  // Busca de novo no trade para os anuncios virem (ou nao) com a viagem
  if (ACC.logged !== was && T.data && !T.loading) {
    TRAVEL.clear();
    T.choice = readChoice();
    loadTrade(T.choice);
  }
  else if (T.data) drawPrice();
});
$("#cliga").addEventListener("change", async (ev) => {
  try {
    const name = await window.wiki.setLeague(ev.target.value);
    leagueChanged(name);
  } catch (e) {
    $("#avatalho").textContent = e.message;
  }
});
$("#autostart").addEventListener("change", async (ev) => {
  try {
    ev.target.checked = await window.wiki.setAutostart(ev.target.checked);
  } catch (e) {
    $("#avatalho").textContent = e.message;
  }
});
$("#cafe").addEventListener("click", () => $("#pix").showModal());
const pixText = () => ($("#chave").textContent = PIX || L("Chave Pix em breve", "Pix key coming soon"));
pixText();
$("#copiar").disabled = !PIX;
$("#paypal").textContent = PAYPAL;
// Copia e mostra "Copiado!" por um instante
const copyFlash = async (btn, text, done, back) => {
  await window.wiki.copy(text);
  btn.textContent = done();
  setTimeout(() => (btn.textContent = back()), 1500);
};
$("#copiar").addEventListener("click", () => copyFlash($("#copiar"), PIX, () => L("Copiada!", "Copied!"), () => L("Copiar chave Pix", "Copy Pix key")));
$("#copiarpp").addEventListener("click", () => copyFlash($("#copiarpp"), PAYPAL, () => L("Copiado!", "Copied!"), () => L("Copiar e-mail", "Copy e-mail")));
$("#abrepp").addEventListener("click", async () => {
  await window.wiki.copy(PAYPAL);
  openLink("paypal");
});

window.wiki.onShown(() => {
  autoRefresh();
  checkNewVersion();
  if (document.querySelector("dialog[open]")) return;
  const box = tab === "mods" ? $("#mq") : tab === "wiki" ? $("#q") : null;
  if (!box) return;
  box.focus();
  box.select();
});

// So comeca depois que o mods.js tambem carregou
document.addEventListener("DOMContentLoaded", async () => {
  const i = await window.wiki.info();
  lang = i.lang === "en" ? "en" : "pt";
  applyStatic();
  pixText();
  showInfo(i);
  drawBars();
  $("#q").focus();
  await loadIndex();
});
