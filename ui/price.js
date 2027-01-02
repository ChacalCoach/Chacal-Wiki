"use strict";
// Aba Preco: tudo no trade oficial (Instant Buyout). Usa $, esc, notice, lang, tab, setTab, RARITY e receiveItem.

const P = { item: null, raw: null, data: null, error: "", loading: false, note: "", leagues: [], league: "", leagueError: "", ask: 0 };
// Busca no trade oficial (unicos, raros, magicos e normais)
const T = { data: null, error: "", loading: false, ask: 0, choice: null };
const COIN = { divine: "Divine", exalted: "Exalted", chaos: "Chaos" };

// 1234.5 -> "1.235"; 12.34 -> "12,3"; 0.456 -> "0,46"
function amount(n) {
  if (n > 0 && n < 0.01) return n.toLocaleString(LOCALE(), { maximumSignificantDigits: 2 }); // 0,0046
  const digits = n >= 100 ? 0 : n >= 10 ? 1 : 2;
  return n.toLocaleString(LOCALE(), { maximumFractionDigits: digits });
}
const coin = (n, c, big) => `<span class="${big ? "big" : "pc"}"><img src="moedas/${c}.webp" alt="">${amount(n)} ${COIN[c]}</span>`;

// Valor em Divine -> Divine (1 ou mais) ou Exalted (menos de 1)
function bestCoin(div, rates, big) {
  if (div >= 1 || !rates || !rates.exalted) return coin(div, "divine", big);
  return coin(div * rates.exalted, "exalted", big);
}
// As outras moedas, para comparar
function otherCoins(div, rates) {
  if (!rates || !rates.exalted) return "";
  const out = [];
  if (div >= 1) out.push(coin(div * rates.exalted, "exalted"));
  else if (div * rates.exalted >= 1) out.push(coin(div, "divine"));
  if (rates.chaos) out.push(coin(div * rates.chaos, "chaos"));
  return out.join(" ");
}

function sparkSvg(s) {
  if (!s || !s.data || s.data.filter((x) => x !== null).length < 2) return "";
  const pts = s.data.map((v, i) => [i, v]).filter(([, v]) => v !== null);
  const vals = pts.map(([, v]) => v);
  const min = Math.min(...vals), max = Math.max(...vals);
  const n = s.data.length - 1 || 1;
  const xy = pts.map(([i, v]) => `${((i / n) * 200).toFixed(1)},${(50 - ((v - min) / (max - min || 1)) * 44).toFixed(1)}`).join(" ");
  return `<svg class="spark" viewBox="0 0 200 54" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="#e9c46a" stroke-width="2" vector-effect="non-scaling-stroke" points="${xy}"/></svg>`;
}
const change = (s) => (s && Number.isFinite(s.change) ? `<span class="${s.change >= 0 ? "up" : "down"}">${s.change >= 0 ? "▲" : "▼"} ${amount(Math.abs(s.change))}%</span>` : "");
const ago = (t) => {
  const min = Math.round((Date.now() - t) / 60000);
  return min < 1 ? L("agora", "just now") : min < 60 ? L(`há ${min} min`, `${min} min ago`) : new Date(t).toLocaleString(LOCALE(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
};

function drawPriceHead() {
  const it = P.item;
  $("#pitem").className = it ? it.rarity : "";
  $("#pitem").textContent = it ? it.name : L("Preço dos itens", "Item prices");
  const key = $("#precotecla").dataset.key || L("atalho do Price Check", "the Price Check shortcut");
  $("#psub").textContent = it
    ? [it.base !== it.name ? it.base : "", rarityName(it.rarity), it.stack > 1 ? L(`pilha de ${it.stack}`, `stack of ${it.stack}`) : "", it.corrupted ? L("Corrompido", "Corrupted") : "", L("item lido no jogo", "item read in game")].filter(Boolean).join(" · ")
    : L(`No jogo: mouse no item e ${key}`, `In game: hover the item and press ${key}`);
  $("#pliga").innerHTML = P.leagues.length
    ? P.leagues.map((l) => `<option value="${esc(l.name)}"${l.name === P.league ? " selected" : ""}>${esc(l.name)}${l.hardcore ? "" : ""}</option>`).join("")
    : `<option>${P.leagueError ? L("Sem lista de ligas", "No league list") : L("Carregando…", "Loading…")}</option>`;
  $("#pliga").disabled = !P.leagues.length;
}

function ratesBox(rates) {
  if (!rates || !rates.exalted) return "";
  return `<div class="pbox"><h3>${L("Cotação da liga", "League rates")} <span>${esc(P.league)}</span></h3><table class="rates">
<tr><td>${coin(1, "divine")}</td><td class="rt">${coin(rates.exalted, "exalted")}</td></tr>
${rates.chaos ? `<tr><td>${coin(1, "divine")}</td><td class="rt">${coin(rates.chaos, "chaos")}</td></tr><tr><td>${coin(1, "chaos")}</td><td class="rt">${coin(rates.exalted / rates.chaos, "exalted")}</td></tr>` : ""}
</table><div class="pin"><p class="sub">${rates.from === "faustus"
    ? L("Cotação do Faustus (troca de moedas do jogo), pelo poe.ninja.", "Faustus rates (in-game currency exchange), from poe.ninja.")
    : L("Cotação pelo trade oficial (Instant Buyout), atualizada a cada 10 min.", "Rates from the official trade site (Instant Buyout), refreshed every 10 min.")}</p></div></div>`;
}

// Moedas, fragmentos, runas, soul cores, essencias...: preco do Faustus (troca de moedas do jogo) pelo poe.ninja
const PAIRNAME = { divine: "Divine", exalted: "Exalted", chaos: "Chaos" };
function faustusBox(d) {
  const l = d.line;
  const name = (d.names && d.names.name) || l.name;
  // Divine e Exalted: mostra quantas Exalted valem 1 Divine
  const pairCoin = l.id === "divine" || l.id === "exalted";
  const big = pairCoin && d.rates && d.rates.exalted ? `${coin(1, "divine", true)} = ${coin(d.rates.exalted, "exalted", true)}` : bestCoin(l.value, d.rates, true);
  const others = pairCoin ? (d.rates && d.rates.chaos ? `<p>1 Divine = ${coin(d.rates.chaos, "chaos")}</p>` : "") : `<p>${otherCoins(l.value, d.rates)}</p>`;
  const stack = P.item && P.item.stack > 1 && l.id !== "divine" ? `<p>${L("Pilha de", "Stack of")} ${P.item.stack}: ${l.id === "exalted" ? coin(l.value * P.item.stack, "divine") : bestCoin(l.value * P.item.stack, d.rates)}</p>` : "";
  // O par mais negociado, do jeito que aparece no Faustus
  let pair = "";
  if (l.pair && !pairCoin) {
    const other = esc(PAIRNAME[l.pair.cur] || l.pair.cur);
    pair = l.pair.rate >= 1
      ? `<p>${L("No Faustus", "At Faustus")}: 1 ${other} = ${amount(l.pair.rate)} ${esc(name)}</p>`
      : `<p>${L("No Faustus", "At Faustus")}: 1 ${esc(name)} = ${amount(1 / l.pair.rate)} ${other}</p>`;
  }
  const vol = l.volume ? `${L("volume em 24 h", "24 h volume")}: ${amount(l.volume)} Divine` : "";
  const thin = l.volume > 0 && l.volume < 1 ? notice(L("Quase ninguém trocou este item no Faustus nas últimas 24 h: o preço pode estar errado.", "Almost nobody traded this item at Faustus in the last 24 h: the price may be off.")) : "";
  return `<div class="pbox"><h3>${L("Faustus", "Faustus")} <span>${L("troca de moedas do jogo", "in-game currency exchange")} · poe.ninja · ${esc(ago(d.savedAt))}</span></h3><div class="pin">
${thin}<div class="big">${big}</div>${others}${pair}${stack}
${sparkSvg(l.spark)}
<p class="sub">${L("7 dias", "7 days")}: ${change(l.spark) || L("sem dados", "no data")}${vol ? " · " + esc(vol) : ""}</p>
<p class="sub">${L("O poe.ninja junta os negócios do Faustus de hora em hora: dentro do jogo o preço pode estar um pouco diferente.", "poe.ninja gathers Faustus trades every hour: in game the price may be slightly different.")}</p>
</div><div class="pact"><button data-pa="eco">${L("Ver na Economia", "See in Economy")}</button>${l.url ? `<button data-link="${esc(l.url)}">${L("Ver no poe.ninja", "See on poe.ninja")}</button>` : ""}<button data-pa="refresh">${L("Atualizar preço", "Refresh price")}</button></div></div>`;
}

// Moedas e itens de pilha: troca de moedas do trade oficial, so Instant Buyout
const COINNAME = { divine: "Divine", exalted: "Exalted", chaos: "Chaos" };
function exchangeBox(d) {
  const head = `<h3>${L("Troca de moedas", "Currency exchange")} <span>${L("trade oficial · Instant Buyout", "official trade · Instant Buyout")} · ${esc(ago(d.savedAt))}</span></h3>`;
  const actions = `<div class="pact">${d.url ? `<button data-pa="market" title="${esc(L("Abre a aba Mercado com esta mesma busca, para ajustar os filtros no site do trade", "Opens the Market tab with this same search, to adjust the filters on the trade site"))}">${L("Abrir no Mercado", "Open in Market")}</button>` : ""}${d.url ? `<button data-link="${esc(d.url)}">${L("Abrir no site do trade", "Open on the trade site")}</button>` : ""}<button data-pa="refresh">${L("Atualizar preço", "Refresh price")}</button></div>`;
  if (!d.offers.length || d.price === null) {
    return `<div class="pbox">${head}<div class="pin">${notice(L("Ninguém está vendendo este item com Instant Buyout agora.", "Nobody is selling this item with Instant Buyout right now."))}</div>${actions}</div>`;
  }
  // Divine e Exalted: mostra quantas Exalted valem 1 Divine
  const pair = d.id === "divine" || d.inverse;
  const big = pair && d.rates && d.rates.exalted ? `${coin(1, "divine", true)} = ${coin(d.rates.exalted, "exalted", true)}` : bestCoin(d.price, d.rates, true);
  const others = pair ? (d.rates && d.rates.chaos ? `<p>1 Divine = ${coin(d.rates.chaos, "chaos")}</p>` : "") : `<p>${otherCoins(d.price, d.rates)}</p>`;
  const stack = P.item && P.item.stack > 1 && d.id !== "divine" ? `<p>${L("Pilha de", "Stack of")} ${P.item.stack}: ${d.inverse ? coin(d.price * P.item.stack, "divine") : bestCoin(d.price * P.item.stack, d.rates)}</p>` : "";
  const few = d.offers.length < 4 ? notice(L(`Só ${d.offers.length} vendedor(es) com Instant Buyout: o preço pode estar errado. Confira no site.`, `Only ${d.offers.length} seller(s) with Instant Buyout: the price may be off. Check the site.`)) : "";
  const rows = d.offers
    .map((o) => `<tr><td>${d.inverse ? coin(o.unit, "exalted") : bestCoin(o.unit, d.rates)}</td><td class="rt">${amount(o.pay)} ${esc(COINNAME[o.payCur] || o.payCur)} → ${amount(o.get)}</td><td class="rt">${o.stock.toLocaleString(LOCALE())}</td><td>${esc(o.seller)}${o.afk ? ` <span class="sub">AFK</span>` : ""}</td></tr>`)
    .join("");
  return `<div class="pbox">${head}<div class="pin">${few}<div class="big">${big}</div>${others}${stack}
<p class="sub">${d.inverse ? L("Exalted pelo mercado de Divine: quanto pagam em Exalted por 1 Divine.", "Exalted from the Divine market: how many Exalted people pay for 1 Divine.") : L("Preço típico das ofertas mais baratas.", "Typical price of the cheapest offers.")}${d.hidden ? " " + L(`${d.hidden} oferta(s) muito abaixo do resto (isca) ficaram de fora.`, `${d.hidden} offer(s) far below the rest (bait) were left out.`) : ""}</p></div>
<table class="vars"><tr><th>${d.inverse ? L("Exalted por 1 Divine", "Exalted per Divine") : L("Preço por unidade", "Price each")}</th><th class="rt">${L("Troca", "Trade")}</th><th class="rt">${L("Estoque", "Stock")}</th><th>${L("Vendedor", "Seller")}</th></tr>${rows}</table>${actions}</div>`;
}



function drawPrice() {
  if (tab !== "price") return;
  drawPriceHead();
  const it = P.item;
  const d = P.data;
  let notes = P.note ? notice(esc(P.note)) : "";
  if (P.leagueError) notes += notice(esc(P.leagueError));
  const wiki = it && it.wiki ? ` <button data-openwiki="${esc(it.wiki)}">${L("Abrir na Wiki", "Open in Wiki")}</button>` : "";
  let body = "";
  let one = true;
  if (!it) {
    const key = esc($("#precotecla").dataset.key || "");
    body = L(
      `<div class="vazio"><p><b>No jogo:</b> deixe o mouse em cima de um item e aperte <b>${key}</b>.</p><p>Moedas, fragmentos, runas, soul cores, essências, presságios e gemas brutas: preço do Faustus (troca de moedas do jogo), pelo poe.ninja.</p><p>Raros, mágicos, normais e únicos: busca no trade oficial com os mods do item. Você escolhe quais mods contam e o valor mínimo de cada um.</p><p>Para ver a lista inteira de preços, use a aba <b>Economia</b>.</p></div>`,
      `<div class="vazio"><p><b>In game:</b> hover an item and press <b>${key}</b>.</p><p>Currency, fragments, runes, soul cores, essences, omens and uncut gems: Faustus price (in-game currency exchange), from poe.ninja.</p><p>Rare, magic, normal and unique items: search on the official trade site with the item's mods. You choose which mods count and the minimum value of each one.</p><p>To see the full price list, use the <b>Economy</b> tab.</p></div>`,
    );
  } else if (P.loading) body = `<p class="tp vazio">${L("Buscando o preço…", "Loading the price…")}</p>`;
  else if (P.error) body = `<div class="vazio">${notice(esc(P.error))}<button data-pa="retry">${L("Tentar de novo", "Try again")}</button></div>`;
  else if (d) {
    if (d.status === "trade") {
      body = tradeHtml();
      one = false;
    } else if (d.status === "faustus") {
      if (d.old) notes += notice(L(`Não consegui atualizar agora. Mostrando os preços salvos ${esc(ago(d.savedAt))}.`, `Could not update now. Showing prices saved ${esc(ago(d.savedAt))}.`));
      body = faustusBox(d) + ratesBox(d.rates);
      one = false;
    } else if (d.status === "exchange") {
      notes += notice(d.faustus === "error"
        ? L("Não consegui ler o Faustus no poe.ninja agora. Mostrando a troca de moedas do trade oficial.", "Could not read Faustus on poe.ninja right now. Showing the official trade currency exchange.")
        : L("Este item não está no Faustus. Mostrando a troca de moedas do trade oficial.", "This item is not at Faustus. Showing the official trade currency exchange."));
      body = exchangeBox(d) + ratesBox(d.rates);
      one = false;
    } else if (d.status === "noname") body = notice(L("Não achei o nome em inglês deste item, e o trade busca pelo nome em inglês.", "Could not find this item's English name, and the trade site searches by English name.") + wiki);
    else body = notice(L(`“${esc((d.names && d.names.name) || it.name)}” não está no Faustus nem na troca de moedas do trade oficial.`, `“${esc((d.names && d.names.name) || it.name)}” is not at Faustus nor in the official currency exchange.`) + wiki);
  }
  setSource(d && d.status === "faustus" ? "ninja" : "trade");
  $("#pnotes").innerHTML = notes;
  $("#pbody").className = "pbody" + (one ? " one" : "");
  $("#pbody").innerHTML = body;
}


async function loadPrice(force) {
  if (!P.item) return drawPrice();
  const ask = ++P.ask;
  P.loading = true;
  P.error = "";
  P.data = null;
  drawPrice();
  let data = null, error = "";
  try {
    data = await window.wiki.price(!!force);
  } catch (e) {
    error = e.message;
  }
  if (ask !== P.ask) return;
  P.loading = false;
  P.data = data;
  P.error = error;
  drawPrice();
  if (data && data.status === "trade" && !T.data && !T.loading) loadTrade(null);
}

// ---------- Trade oficial ----------

const KIND = { corruption: ["corrupção", "corruption"], enchant: ["encantamento", "enchant"], implicit: ["implícito", "implicit"], prefix: ["prefixo", "prefix"], suffix: ["sufixo", "suffix"], unique: ["único", "unique"] };
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
// Preco de um anuncio: convertido pela cotacao, ou na moeda do anuncio
function listingPrice(l, rates) {
  if (Number.isFinite(l.divine)) return bestCoin(l.divine, rates);
  if (!l.price) return `<span class="sub">${L("sem preço", "no price")}</span>`;
  const names = (T.data && T.data.coinNames) || {};
  return `<span class="pc">${amount(l.price.amount)} ${esc(names[l.price.currency] || l.price.currency)}</span>`;
}

const DEF_NAME = {
  es: ["Escudo de Energia", "Energy Shield"], ar: ["Armadura", "Armour"], ev: ["Evasão", "Evasion"],
  dps: ["DPS total", "Total DPS"], pdps: ["DPS físico", "Physical DPS"], edps: ["DPS elemental", "Elemental DPS"],
  rune_sockets: ["Encaixes de aumento", "Augment sockets"],
};
const defValue = (v) => (Number.isInteger(v) ? String(v) : v.toLocaleString(LOCALE(), { maximumFractionDigits: 1 }));
const RAR = { any: ["Qualquer", "Any"], normal: ["Só normais", "Normal only"], magic: ["Só mágicos", "Magic only"], rare: ["Só raros", "Rare only"] };
const CHEAPEST = { any: ["Anúncios mais baratos", "Cheapest listings"], normal: ["Normais mais baratos", "Cheapest normal items"], magic: ["Mágicos mais baratos", "Cheapest magic items"], rare: ["Raros mais baratos", "Cheapest rare items"] };
// Barra de arrastar ao lado da caixa: vai de metade do valor do item ate ele (no "máx." vai do valor ate 1,5x)
function slideRange(ref, isMax, kind) {
  if (!Number.isFinite(ref) || ref === 0) return null;
  const a = Math.abs(ref);
  const dec = a < 10 && !Number.isInteger(a);
  const step = dec ? 0.1 : 1;
  const r = (v) => (dec ? Math.round(v * 10) / 10 : Math.round(v));
  let lo, hi;
  if (kind === "ilvl") [lo, hi] = [Math.max(1, a - 30), Math.min(100, a)];
  else if (kind === "quality") [lo, hi] = [0, a];
  else if (isMax) [lo, hi] = [r(a), r(a * 1.5)];
  else [lo, hi] = [r(a * 0.5), r(a)];
  if (hi <= lo) hi = lo + step;
  const s = Math.sign(ref);
  return s < 0 ? { lo: -hi, hi: -lo, step } : { lo, hi, step };
}
const minBox = (attr, val, label, ref, kind) => {
  const rg = slideRange(ref, kind === "max", kind);
  const v = Number.isFinite(val) ? val : "";
  const bar = rg ? `<input type="range" class="tslide" min="${rg.lo}" max="${rg.hi}" step="${rg.step}" value="${v === "" ? rg.hi : Math.min(rg.hi, Math.max(rg.lo, v))}" tabindex="-1" aria-label="${esc(L("Arraste para mudar o valor", "Drag to change the value"))}">` : "";
  return `${bar}<label class="sub">${label || L("mín.", "min")} <input type="number" step="any" ${attr} value="${v}"></label>`;
};

// Quao boa e a rolagem: "100–110 · máx." (verde quando esta no topo do tier)
function rollHtml(r) {
  if (!r) return "";
  const tag = r.frac >= 1 ? L("máx.", "max") : r.frac >= 0.8 ? L("quase máx.", "near max") : "";
  return `<span class="troll${tag ? " tmax" : ""}" title="${esc(L("Faixa do tier", "Tier range"))}">${esc(r.range)}${tag ? " · " + tag : ""}</span>`;
}
const tierTag = (t) => (t ? `<span class="ttier" title="${esc(L("Tier do mod (T1 é o melhor)", "Mod tier (T1 is the best)"))}">T${esc(t)}</span>` : "");

// "Pedir pelo menos [4] dos 6 mods marcados" (0 = todos)
function needHtml(marked, need) {
  if (marked < 2) return "";
  const v = need > 0 && need < marked ? need : 0;
  const opts = Array.from({ length: marked - 1 }, (_, i) => i + 1).map((n) => `<option value="${n}"${n === v ? " selected" : ""}>${n}</option>`).join("");
  return `${L("O anúncio precisa ter", "The listing must have")} <select id="tneed" aria-label="${esc(L("Quantos dos mods marcados", "How many of the ticked mods"))}">${opts}<option value="0"${v ? "" : " selected"}>${L("todos", "all")}</option></select> ${L(`dos ${marked} mods marcados`, `of the ${marked} ticked mods`)}`;
}
// Mods marcados agora na tela
const markedNow = () => document.querySelectorAll("[data-tm]:checked").length;
const corruptHtml = (d) => `<label class="tck"><input type="checkbox" id="tcor"${d.choice && d.choice.noCorrupt ? " checked" : ""}> ${L("Tirar os corrompidos", "Leave out corrupted items")}</label>`;

// Unico nao identificado: qual deles e (o jogo so mostra a base e a imagem)
const unidName = (o) => (lang === "pt" && o.pt ? o.pt : o.name);
function unidHtml(d) {
  const u = d.plan.unid;
  const ch = d.choice || {};
  const en = (o) => (unidName(o) !== o.name ? `<small>${esc(o.name)}</small>` : "");
  let who;
  if (!u.options.length) who = notice(L("Não achei quais únicos existem nesta base. A busca mostra todos os únicos não identificados dela.", "Could not find which uniques exist on this base. The search shows every unidentified unique on it."));
  else if (u.options.length === 1) who = `<p>${L("Só existe um único nesta base", "Only one unique exists on this base")}: <b>${esc(unidName(u.options[0]))}</b> ${en(u.options[0])}</p>`;
  else {
    who = `<p>${L("Qual destes é o seu? Compare com a imagem do item no jogo.", "Which one is yours? Compare it with the item image in game.")}</p><div class="tun">${u.options
      .map((o) => `<button data-tu="${esc(o.name)}"${ch.name === o.name ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}><span class="tui">${o.icon ? `<img src="${esc(iconSrc(o.icon))}" alt="">` : ""}</span><span><b>${esc(unidName(o))}</b>${en(o)}${o.value ? `<small>${L("identificado", "identified")}: ${bestCoin(o.value, d.rates)}</small>` : ""}</span></button>`)
      .join("")}</div>`;
  }
  return `<div class="tsec"><div class="tlb">${L("Único não identificado", "Unidentified unique")} <span>${esc(u.base)}</span></div>${who}</div>
<div class="tsec"><label class="tck"><input type="checkbox" id="tunid"${ch.unid ? " checked" : ""}> ${L("Só anúncios não identificados", "Unidentified listings only")}</label>${corruptHtml(d)}</div>`;
}

function tradeFilters(d) {
  const p = d.plan;
  const ch = d.choice || {};
  if (p.unid) return unidHtml(d);
  if (p.unique) {
    const top = `<div class="tsec"><p>${L("Busca pelo nome", "Search by name")}: <b>${esc(p.unique.name)}</b>${p.unique.base ? " · " + esc(p.unique.base) : ""}</p>${p.mods.length ? `<p class="sub">${L("Marque os mods que importam para comparar as rolagens.", "Tick the mods that matter to compare the rolls.")}</p>` : ""}${corruptHtml(d)}</div>`;
    return top + modsHtml(d, "");
  }
  // Raridade
  const keys = p.rarity === "normal" ? ["any", "normal", "magic", "rare"] : ["any", "magic", "rare"];
  const rar = `<div class="tsec"><div class="tlb">${L("Raridade", "Rarity")}</div><div class="tseg" role="group" aria-label="${esc(L("Raridade", "Rarity"))}">${keys
    .map((k) => `<button data-tr="${k}"${ch.rarity === k ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}>${L(...RAR[k])}</button>`)
    .join("")}</div></div>`;
  // Base do item
  const rows = [];
  for (const x of p.defs || []) {
    const c = (ch.defs && ch.defs[x.key]) || {};
    const q20 = x.at20 !== x.now ? ` <span class="sub" title="${esc(L("O trade compara todos os itens como se tivessem 20% de qualidade", "The trade site compares every item as if it had 20% quality"))}">→ ${x.at20} ${L("com 20% de qualidade", "at 20% quality")}</span>` : "";
    rows.push(`<tr><td><input type="checkbox" data-td="${x.key}"${c.on ? " checked" : ""} aria-label="${esc(L("Usar na busca", "Use in the search"))}"></td><td>${L(...DEF_NAME[x.key])}: <b>${defValue(x.now)}</b>${q20}${x.key === "rune_sockets" && p.exceptional ? ` <span class="ttier">Exceptional</span>` : ""}</td><td class="rt">${minBox(`data-tdv="${x.key}"`, c.min, "", x.at20)}</td></tr>`);
  }
  if (p.ilvl) rows.push(`<tr><td><input type="checkbox" id="tilvl"${ch.ilvl && ch.ilvl.on ? " checked" : ""} aria-label="${esc(L("Usar na busca", "Use in the search"))}"></td><td>${L("Nível do item", "Item level")}: <b>${p.ilvl}</b></td><td class="rt">${minBox('id="tilvlv"', ch.ilvl && ch.ilvl.min, "", p.ilvl, "ilvl")}</td></tr>`);
  if (p.quality) rows.push(`<tr><td><input type="checkbox" id="tqual"${ch.quality && ch.quality.on ? " checked" : ""} aria-label="${esc(L("Usar na busca", "Use in the search"))}"></td><td>${L("Qualidade", "Quality")}: <b>${p.quality}%</b></td><td class="rt">${minBox('id="tqualv"', ch.quality && ch.quality.min, "", p.quality, "quality")}</td></tr>`);
  const base = `<label class="tck"><input type="checkbox" id="tbase"${ch.sameBase ? " checked" : ""}${p.base ? "" : " disabled"}> ${L("Mesma base", "Same base")}${p.base ? ": " + esc(p.base) : ""}</label>`;
  const baseSec = `<div class="tsec"><div class="tlb">${L("Base do item", "Item base")}</div>${rows.length ? `<table class="tmods">${rows.join("")}</table>` : ""}${base}${corruptHtml(d)}</div>`;
  // Mods e espacos livres
  const o = p.open;
  let head = "Mods";
  if (o) {
    const np = o.max - o.prefix, ns = o.max - o.suffix;
    head += ` <span>(${np} ${np === 1 ? L("prefixo", "prefix") : L("prefixos", "prefixes")}, ${ns} ${ns === 1 ? L("sufixo", "suffix") : L("sufixos", "suffixes")})</span>`;
  }
  let open = "";
  if (o && o.prefix) open += `<label class="tck"><input type="checkbox" id="topenp"${ch.openPrefix ? " checked" : ""}> ${L("Prefixo livre", "Open prefix")} <span class="sub">(${o.prefix} ${L("de", "of")} ${o.max} ${L(o.prefix > 1 ? "livres" : "livre", "open")})</span></label>`;
  if (o && o.suffix) open += `<label class="tck"><input type="checkbox" id="topens"${ch.openSuffix ? " checked" : ""}> ${L("Sufixo livre", "Open suffix")} <span class="sub">(${o.suffix} ${L("de", "of")} ${o.max} ${L(o.suffix > 1 ? "livres" : "livre", "open")})</span></label>`;
  return rar + baseSec + modsHtml(d, head, open);
}

function modsHtml(d, head, open = "") {
  const p = d.plan;
  const ch = d.choice || {};
  const rows = p.mods
    .map((m, i) => {
      const c = (ch.mods && ch.mods[i]) || m.def;
      const key = Number.isFinite(m.def.max) ? "max" : "min";
      const off = !m.id;
      return `<tr class="${off ? "off" : ""}"><td><input type="checkbox" data-tm="${i}"${c.on && !off ? " checked" : ""}${off ? " disabled" : ""} aria-label="${esc(L("Usar este mod na busca", "Use this mod in the search"))}"></td>
<td>${esc(m.text)}<span class="sub"> · ${KIND[m.kind] ? L(...KIND[m.kind]) : ""}${off ? " · " + L("o trade não tem este mod", "the trade site does not have this mod") : ""}</span> ${tierTag(m.tier)} ${rollHtml(m.roll)}</td>
<td class="rt">${off || m.value === null ? "" : minBox(`data-tv="${i}" data-tk="${key}"`, c[key], key === "max" ? L("máx.", "max") : L("mín.", "min"), m.value, key)}</td></tr>`;
    })
    .join("");
  const none = p.mods.length || p.unique ? "" : `<p class="sub">${P.item && P.item.unidentified ? L("Item não identificado: a busca usa só o tipo.", "Unidentified item: the search uses only the type.") : L("Este item não tem mods: a busca usa só o tipo.", "This item has no mods: the search uses only the type.")}</p>`;
  return `<div class="tsec">${head ? `<div class="tlb">${head}</div>` : ""}<div class="sub tneed" id="tneedbox">${needHtml(p.mods.filter((m, i) => m.id && ((ch.mods && ch.mods[i]) || m.def).on).length, ch.need || 0)}</div>${rows ? `<table class="tmods">${rows}</table>` : ""}${none}${open}</div>`;
}

function tradeHtml() {
  const d = T.data;
  const head = `<h3>${L("Trade oficial", "Official trade")} <span>${d ? esc(d.league) : ""}</span></h3>`;
  if (T.loading && !d) return `<div class="pbox">${head}<div class="pin"><p class="tp">${L("Buscando no trade oficial…", "Searching the official trade site…")}</p></div></div><div class="pbox"></div>`;
  if (!d) {
    return `<div class="pbox">${head}<div class="pin">${T.error ? notice(esc(T.error)) : ""}<div class="pact"><button data-ta="search">${T.error ? L("Tentar de novo", "Try again") : L("Buscar no trade", "Search trade")}</button>${P.item && P.item.rarity !== "unique" ? `<button data-pa="mods">${L("Ver os mods deste item", "See this item's mods")}</button>` : ""}</div></div></div><div class="pbox"></div>`;
  }
  const ch = d.choice || {};
  const left = `<div class="pbox">${head}<div class="pin tpin">${tradeFilters(d)}
${T.error ? notice(esc(T.error)) : ""}</div>
<div class="pact">${d.pick && !T.loading ? "" : `<button data-ta="search"${T.loading ? " disabled" : ""}>${T.loading ? L("Buscando…", "Searching…") : L("Buscar de novo", "Search again")}</button>`}${d.plan.unique ? "" : `<button data-pa="mods">${L("Ver os mods deste item", "See this item's mods")}</button>`}${d.url && !T.loading ? `<button data-pa="market" title="${esc(L("Abre a aba Mercado com esta mesma busca, para ajustar os filtros no site do trade", "Opens the Market tab with this same search, to adjust the filters on the trade site"))}">${L("Abrir no Mercado", "Open in Market")}</button>` : ""}</div></div>`;
  return left + resultsHtml(d);
}

// Espacos livres de um anuncio, pelos tiers que o trade manda (P = prefixo, S = sufixo)
function listingOpen(l, jewel) {
  const t = l.tiers || [];
  if (!["magic", "rare"].includes(l.rarity) || !t.some(Boolean)) return "";
  const max = l.rarity === "magic" ? 1 : jewel ? 2 : 3;
  const np = max - t.filter((x) => x[0] === "P").length;
  const ns = max - t.filter((x) => x[0] === "S").length;
  const out = [];
  if (np > 0) out.push(np === 1 ? L("1 prefixo livre", "1 open prefix") : L(`${np} prefixos livres`, `${np} open prefixes`));
  if (ns > 0) out.push(ns === 1 ? L("1 sufixo livre", "1 open suffix") : L(`${ns} sufixos livres`, `${ns} open suffixes`));
  return out.join(" · ");
}

function resultsHtml(d) {
  // O trade ordena pela moeda do anuncio; aqui vale o valor convertido (sem cotacao vai para o fim)
  // (se algum anuncio esta numa moeda sem cotacao, fica a ordem do proprio trade, que ja vem do mais barato)
  const ls = d.listings.every((l) => Number.isFinite(l.divine)) ? [...d.listings].sort((a, b) => a.divine - b.divine) : [...d.listings];
  const rar = (d.choice && d.choice.rarity) || "any";
  const title = d.plan.unique ? L("Anúncios mais baratos", "Cheapest listings") : L(...(CHEAPEST[rar] || CHEAPEST.any));
  if (d.pick) return `<div class="pbox"><h3>${title}</h3><div class="pin"><p>${L("Escolha ao lado qual é o seu item para ver o preço dele não identificado.", "Pick your item on the left to see its unidentified price.")}</p></div></div>`;
  const head = `<h3>${title} <span>${d.total.toLocaleString(LOCALE())} ${L("no total", "in total")} · ${esc(ago(d.at))}</span></h3>`;
  if (!ls.length) {
    return `<div class="pbox">${head}<div class="pin">${buy(d)}${notice(d.plan.unid && d.choice && d.choice.unid ? L("Ninguém está vendendo este item não identificado agora. Desmarque “Só anúncios não identificados” e busque de novo para ver os identificados.", "Nobody is selling this item unidentified right now. Untick “Unidentified listings only” and search again to see identified ones.") : d.plan.unique ? L("Ninguém está vendendo este item agora.", "Nobody is selling this item right now.") : L("Nenhum anúncio com esses filtros. Peça menos mods, desmarque o que for menos importante ou baixe os mínimos e clique em Buscar de novo.", "No listings with these filters. Ask for fewer mods, untick the less important ones or lower the minimums and click Search again."))}</div></div>`;
  }
  const vals = ls.map((l) => l.divine).filter(Number.isFinite);
  const low = vals.length ? Math.min(...vals) : null;
  const mid = vals.length >= 3 ? median(vals) : null;
  const sum = low !== null ? `<div class="big">${bestCoin(low, d.rates, true)}</div><p class="sub">${L("menor preço", "lowest price")}${mid !== null ? ` · ${L(`mediana dos ${vals.length} mais baratos`, `median of the ${vals.length} cheapest`)}: ${bestCoin(mid, d.rates)}` : ""}</p>` : "";
  const few = d.total < 5 ? notice(L(`Só ${d.total} anúncio${d.total === 1 ? "" : "s"}: o preço pode não representar o mercado.`, `Only ${d.total} listing${d.total === 1 ? "" : "s"}: the price may not reflect the market.`)) : "";
  const rows = ls
    .map((l) => {
      const info = [
        l.ilvl ? L("nível ", "level ") + l.ilvl : "",
        rar === "any" && l.rarity ? rarityName(l.rarity) : "",
        ...Object.entries(l.def || {}).filter(([k]) => DEF_NAME[k]).map(([k, v]) => `${L(...DEF_NAME[k])} ${defValue(v)}`),
        l.unidentified ? L("não identificado", "unidentified") : "",
        l.corrupted ? L("corrompido", "corrupted") : "",
      ].filter(Boolean);
      const open = listingOpen(l, /^jewel/.test(d.plan.category || ""));
      const mods = l.mods.map((m, i) => esc(m) + (l.tiers && l.tiers[i] ? ` <span class="ttier">${esc(l.tiers[i])}</span>` : "")).join("<br>");
      return `<tr><td class="tpr">${listingPrice(l, d.rates)}</td><td>${esc(info.join(" · "))}<div class="tml">${mods}${open ? `<div class="topen">${esc(open)}</div>` : ""}</div>${travelHtml(l, d)}</td><td class="rt sub">${l.indexed ? esc(ago(l.indexed)) : ""}</td></tr>`;
    })
    .join("");
  return `<div class="pbox">${head}<div class="pin">${buy(d)}${few}${sum}</div><table class="vars tlist">${rows}</table></div>`;
}


// Botao "Ir ao hideout" (so com a conta conectada; o codigo vem do trade e vence em alguns minutos)
const TRAVEL = new Map(); // id do anuncio -> {st: "ok" | "demand", cont, err}
function travelHtml(l, d) {
  if (!d.logged || !l.hideout) return "";
  const s = TRAVEL.get(l.id) || {};
  if (s.st === "ok") return `<span class="hok">✔ ${esc(L("Pronto, olhe o jogo", "Done, check the game"))}</span>`;
  if (l.exp && l.exp * 1000 < Date.now()) return `<span class="herr">${esc(L("Código vencido: clique em Buscar de novo.", "Code expired: click Search again."))}</span>`;
  const label = s.st === "demand" ? L("Muito procurado. Ir mesmo assim?", "In demand. Go anyway?") : L("Ir ao hideout", "Travel to hideout");
  return `<button class="hbtn" data-hide="${esc(l.id)}">${esc(label)}</button>${s.err ? `<span class="herr">${esc(s.err)}</span>` : ""}`;
}
async function travel(btn) {
  const l = T.data && T.data.listings.find((x) => x.id === btn.dataset.hide);
  if (!l) return;
  const s = TRAVEL.get(l.id) || {};
  btn.disabled = true;
  btn.textContent = L("Viajando…", "Traveling…");
  try {
    const r = await window.wiki.travel(l.hideout, s.st === "demand" ? s.cont : null);
    TRAVEL.set(l.id, r.ok ? { st: "ok" } : { st: "demand", cont: r.demand });
  } catch (e) {
    TRAVEL.set(l.id, { ...s, err: e.message });
  }
  const cell = btn.closest("td");
  if (cell) {
    cell.querySelectorAll(".hbtn,.hok,.herr").forEach((x) => x.remove());
    cell.insertAdjacentHTML("beforeend", travelHtml(l, T.data));
  }
}

// Botao para abrir a mesma busca no site e comprar
const buy = (d) => (d.url ? `<div class="buy"><button data-link="${esc(d.url)}">${L("Abrir esta busca no site do trade", "Open this search on the trade site")}</button><span class="sub">${L("para ver os vendedores e comprar", "to see the sellers and buy")}</span></div>` : "");
// Le as escolhas da tela
function readChoice() {
  const d = T.data;
  if (!d) return null;
  const num = (el) => {
    if (!el || el.value.trim() === "") return undefined;
    const v = parseFloat(el.value.replace(",", "."));
    return Number.isFinite(v) ? v : undefined;
  };
  const mods = d.plan.mods.map((m, i) => {
    const box = document.querySelector(`[data-tm="${i}"]`);
    const input = document.querySelector(`[data-tv="${i}"]`);
    const c = { on: !!(box && box.checked) };
    const v = num(input);
    if (v !== undefined) c[input.dataset.tk] = v;
    return c;
  });
  const defs = {};
  for (const x of d.plan.defs || []) {
    const box = document.querySelector(`[data-td="${x.key}"]`);
    defs[x.key] = { on: !!(box && box.checked), min: num(document.querySelector(`[data-tdv="${x.key}"]`)) };
  }
  const chk = (id) => !!($(id) && $(id).checked);
  const rar = document.querySelector("[data-tr].on");
  return {
    mods,
    defs,
    rarity: rar ? rar.dataset.tr : (d.choice && d.choice.rarity) || "any",
    ilvl: { on: chk("#tilvl"), min: num($("#tilvlv")) },
    quality: { on: chk("#tqual"), min: num($("#tqualv")) },
    openPrefix: chk("#topenp"),
    openSuffix: chk("#topens"),
    sameBase: chk("#tbase"),
    noCorrupt: chk("#tcor"),
    name: (d.choice && d.choice.name) || "",
    unid: chk("#tunid"),
    need: $("#tneed") ? +$("#tneed").value : (d.choice && d.choice.need) || 0,
  };
}

// Leva a busca para a aba Mercado. Equipamento: busca antes com o que esta marcado na tela agora.
async function openInMarket() {
  if (P.data && P.data.status === "trade" && T.data && !T.loading) {
    T.choice = readChoice();
    await loadTrade(T.choice);
    if (T.error) return; // a busca falhou: o aviso fica aqui, em vez de abrir a busca antiga
  }
  const url = P.data && P.data.status === "exchange" ? P.data.url : T.data && T.data.url;
  if (!url) return;
  // Nome sugerido se a busca for salva no Market
  await openSearch(url, P.item ? [(T.data && T.data.choice && T.data.choice.name) || P.item.name, P.item.base !== P.item.name ? P.item.base : ""].filter(Boolean).join(" · ").slice(0, 60) : "");
}

async function loadTrade(choice) {
  const ask = ++T.ask;
  T.loading = true;
  T.error = "";
  drawPrice();
  try {
    const data = await window.wiki.trade(choice);
    if (ask !== T.ask) return;
    T.data = data;
  } catch (e) {
    if (ask !== T.ask) return;
    T.error = e.message;
  }
  T.loading = false;
  drawPrice();
}

async function loadLeagues() {
  try {
    const r = await window.wiki.leagues();
    P.leagues = r.list;
    P.league = r.current;
    P.leagueError = r.old ? L("Não consegui atualizar a lista de ligas; usando a salva.", "Could not update the league list; using the saved one.") : "";
  } catch (e) {
    P.leagueError = L("Não consegui buscar a lista de ligas do poe.ninja. ", "Could not load the league list from poe.ninja. ") + e.message;
  }
  drawPrice();
}

// Chamado pelo receiveItem (mods.js) a cada item lido
function priceItem(r) {
  P.note = r.to === "price" ? r.note || "" : "";
  if (!r.item) {
    if (r.to === "price" && !P.leagues.length) loadLeagues();
    return;
  }
  if (r.item === P.item && r.to !== "price") return; // o mesmo item, so trocou de aba
  P.raw = r;
  P.item = r.item;
  P.data = null;
  P.ask++;
  P.loading = false;
  T.data = null;
  T.error = "";
  T.choice = null;
  T.loading = false;
  T.ask++;
  if (r.to === "price") {
    if (!P.leagues.length) loadLeagues();
    loadPrice(false);
  }
}

async function pastePrice() {
  try {
    receiveItem(await window.wiki.pasteItem("price"));
  } catch (e) {
    P.note = e.message;
    drawPrice();
  }
}

$("#pler").addEventListener("click", pastePrice);
$("#pliga").addEventListener("change", async (ev) => {
  try {
    leagueChanged(await window.wiki.setLeague(ev.target.value));
  } catch (e) {
    P.note = e.message;
    drawPrice();
  }
});
// Barra e caixa andam juntas: arrastar muda o numero; digitar move a barra
$("#tabprice").addEventListener("input", (ev) => {
  const el = ev.target;
  if (el.classList.contains("tslide")) {
    const box = el.parentElement.querySelector("input[type=number]");
    if (box) box.value = el.value;
  } else if (el.matches("input[type=number]")) {
    const bar = el.closest("td") && el.closest("td").querySelector(".tslide");
    const v = parseFloat(el.value.replace(",", "."));
    if (bar && Number.isFinite(v)) bar.value = v;
  }
});
// Marcar ou desmarcar um mod muda a conta do "pelo menos N"
$("#tabprice").addEventListener("change", (ev) => {
  if (!ev.target.matches("[data-tm]") || !T.data) return;
  const need = $("#tneed") ? +$("#tneed").value : (T.data.choice && T.data.choice.need) || 0;
  $("#tneedbox").innerHTML = needHtml(markedNow(), need);
});
// Enter num minimo = buscar de novo
$("#tabprice").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && ev.target.matches("#tabprice input[type=number]") && !T.loading) {
    T.choice = readChoice();
    loadTrade(T.choice);
  }
});
document.addEventListener("click", (ev) => {
  const hz = ev.target.closest("[data-hide]");
  if (hz) {
    if (!hz.disabled) travel(hz);
    return;
  }
  const r = ev.target.closest("[data-tr]");
  if (r && !T.loading) {
    document.querySelectorAll("[data-tr]").forEach((b) => b.classList.toggle("on", b === r));
    T.choice = readChoice();
    loadTrade(T.choice);
    return;
  }
  const un = ev.target.closest("[data-tu]");
  if (un && !T.loading) {
    T.choice = { ...readChoice(), name: un.dataset.tu };
    loadTrade(T.choice);
    return;
  }
  const t = ev.target.closest("[data-ta]");
  if (t && !T.loading) {
    T.choice = readChoice();
    loadTrade(T.choice);
    return;
  }
  const x = ev.target.closest("[data-pa]");
  if (!x) return;
  const a = x.dataset.pa;
  if (a === "refresh" || a === "retry") {
    T.data = null;
    T.choice = null;
    loadPrice(true);
  }
  else if (a === "mods" && P.raw) receiveItem({ ...P.raw, to: "mods", note: "" });
  else if (a === "market") openInMarket();
  else if (a === "eco" && P.data && P.data.line) ecoOpen(P.data.type, P.data.line.name);
});
// Ao abrir a aba pela primeira vez, busca as ligas; com item lido e sem preco, busca o preco
document.querySelectorAll("[data-tab=price]").forEach((b) =>
  b.addEventListener("click", () => {
    if (!P.leagues.length && !P.leagueError) loadLeagues();
    if (P.item && !P.data && !P.loading && !P.error) loadPrice(false);
  }),
);
