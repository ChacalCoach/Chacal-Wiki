"use strict";
// Aba Mods: prefixos e sufixos de cada tipo de item. Usa $, esc, norm, notice, date e lang do app.js.

const NO_LEVEL = new Set(["socketable", "bonded"]); // runas nao dependem do nivel do item
const BY_LEVEL = new Set(["normal", "desecrated"]); // listas em que o nivel do item decide o tier
const EQUIP = new Set(["Armas de uma mão", "Armas de duas mãos", "Mão secundária", "Acessórios", "Elmos", "Peitorais", "Luvas", "Botas"]);
const RARITY = { normal: ["Normal", "Normal"], magic: ["Mágico", "Magic"], rare: ["Raro", "Rare"], unique: ["Único", "Unique"], currency: ["Moeda", "Currency"], gem: ["Gema", "Gem"], other: ["", ""] };
const rarityName = (r) => (RARITY[r] ? L(...RARITY[r]) : "");

const M = { cats: [], cat: "", data: null, error: "", loading: false, section: "normal", level: 82, q: "", open: new Set(), item: null, note: "", ask: 0 };
let tab = "wiki";

function setTab(next) {
  tab = next;
  $("#tabwiki").hidden = next !== "wiki";
  $("#tabmods").hidden = next !== "mods";
  $("#tabprice").hidden = next !== "price";
  $("#tabeco").hidden = next !== "eco";
  $("#tabmarket").hidden = next !== "market";
  $("#tabfiltro").hidden = next !== "filtro";
  $("#tabregex").hidden = next !== "regex";
  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.classList.toggle("on", b.dataset.tab === next);
    b.setAttribute("aria-pressed", b.dataset.tab === next);
  });
  if (next === "wiki" || next === "mods") setSource("poe2db");
  if (next === "eco") setSource("ninja");
  if (next === "mods") drawMods();
  if (next === "price") drawPrice();
  if (next === "eco") drawEco();
  if (next === "regex") {
    setSource("poe2db");
    openRegex();
  }
  if (next === "filtro") {
    setSource("filtro");
    openFilter();
  }
  // O site do Market fica por cima da janela: some quando a aba muda
  if (next === "market") {
    setSource("trade");
    requestAnimationFrame(marketShow);
  } else marketHide();
}

// O item lido so vale para o tipo dele (ou para o tipo escolhido, se o app nao reconheceu)
const usesItem = () => !!M.item && M.item.rarity !== "unique" && (!M.item.cat || M.item.cat === M.cat);
const catOf = (id) => M.cats.find((c) => c.id === id);
const sectionNow = () => M.data && (M.data.sections.find((s) => s.key === M.section) || M.data.sections[0]);

function drawModsHead() {
  const groups = [...new Set(M.cats.map((c) => c.group))];
  $("#mtipo").innerHTML =
    `<option value="">${L("Escolha o tipo", "Choose the type")}</option>` +
    groups
      .map(
        (g) =>
          `<optgroup label="${esc(groupName(g))}">${M.cats
            .filter((c) => c.group === g)
            .map((c) => `<option value="${esc(c.id)}"${c.id === M.cat ? " selected" : ""}>${esc(c[lang])}</option>`)
            .join("")}</optgroup>`,
      )
      .join("");
  const c = catOf(M.cat);
  const it = M.item && (usesItem() || M.item.rarity === "unique" || !M.cat) ? M.item : null;
  $("#mitem").className = it ? it.rarity : "";
  $("#mitem").textContent = it ? it.name : c ? c[lang] : L("Mods dos itens", "Item mods");
  $("#msub").textContent = it
    ? [it.base !== it.name ? it.base : "", rarityName(it.rarity), it.corrupted ? L("Corrompido", "Corrupted") : "", L("item lido no jogo", "item read in game")].filter(Boolean).join(" · ")
    : c
      ? L("Tipo escolhido na lista", "Type picked from the list")
      : L(`No jogo: mouse no item e ${$("#modstecla").dataset.key || "atalho dos mods"}`, `In game: hover the item and press ${$("#modstecla").dataset.key || "the Mods shortcut"}`);
}

function itemNotes() {
  const it = M.item;
  let out = M.note ? notice(esc(M.note)) : "";
  if (!it) return out;
  const wiki = it.wiki ? ` <button data-openwiki="${esc(it.wiki)}">${L("Abrir na Wiki", "Open in Wiki")}</button>` : "";
  if (it.rarity === "unique") return out + notice(L("Itens únicos têm mods próprios e não usam estas listas.", "Unique items have their own mods and do not use these lists.") + wiki);
  if (!it.cat && !M.cat) return out + notice(L(`Não reconheci o tipo deste item (${esc(it.cls)}). Se ele tiver prefixos e sufixos, escolha o tipo na lista.`, `I did not recognize this item type (${esc(it.cls)}). If it has prefixes and suffixes, pick the type in the list.`) + wiki);
  if (!usesItem()) return out;
  if (it.unidentified) out += notice(L("O item não foi identificado, então o jogo ainda não mostra os mods dele.", "The item is unidentified, so the game does not show its mods yet."));
  else if (!it.advanced && (it.rarity === "magic" || it.rarity === "rare")) out += notice(L("O texto copiado veio sem os detalhes dos mods. No jogo, copie com Ctrl + Alt + C para eu marcar o que já está no item.", "The copied text has no mod details. In game, copy with Ctrl + Alt + C so the app can mark what is already on the item."));
  if (it.tier16) out += notice(L("O poe2db não tem uma lista só para o Tier 16. Esta é a lista dos tiers altos.", "poe2db has no list just for Tier 16. This is the high-tier list."));
  const lost = ((M.data && M.data.found) || []).filter((f) => !f.at);
  if (lost.length) out += notice(`${L("Não achei na lista do poe2db", "Not found in the poe2db list")}: ${lost.map((f) => `${f.name ? `“${esc(f.name)}” ` : ""}(${esc(f.lines.join(" / "))})`).join("; ")}.`);
  return out;
}

const tierText = (t) => (lang === "pt" && t.pt ? t.pt : t.en).join(" / ");
const tierName = (t) => (lang === "pt" && t.ptNames.length ? t.ptNames : t.names)[0] || "";
const EN_TAG = ` <span class="en" title="Sem português confiável: mostrando o inglês">EN</span>`;

function groupMatches(g, q) {
  if (!q) return true;
  const words = norm([...g.tags, ...g.tiers.flatMap((t) => [...t.en, ...(t.pt || []), ...t.names, ...t.ptNames])].join(" "));
  return q.split(/\s+/).every((w) => words.includes(w));
}

function groupHtml(s, g, i, weights) {
  const byLevel = BY_LEVEL.has(s.key);
  const levels = !NO_LEVEL.has(s.key);
  const best = byLevel ? g.tiers.findIndex((t) => t.level <= M.level) : -1;
  const shown = g.tiers[byLevel ? (best < 0 ? g.tiers.length - 1 : best) : 0];
  const here = ((M.data && M.data.found) || []).filter((f) => f.at && f.at.section === s.key && f.at.group === i).map((f) => f.at.tier);
  const key = s.key + i;
  const open = M.open.has(key);
  const n = g.tiers.length;
  const label = here.length ? L("no item: ", "on item: ") + here.map((t) => "T" + (t + 1)).join(", ") : NO_LEVEL.has(s.key) ? (n === 1 ? tierName(shown) : n + L(" opções", " options")) : n + (n === 1 ? " tier" : " tiers");
  const never = byLevel && best < 0;
  let html = `<button class="m ${here.length ? "has" : ""} ${never ? "never" : ""}" data-mod="${key}" aria-expanded="${open}"><i>${open ? "▼" : "▶"}</i><span>${esc(tierText(shown))}${lang === "pt" && !shown.pt ? EN_TAG : ""}</span><em>${esc(label)}</em></button>`;
  if (!open) return html;
  html += `<table class="mt"><tr>${levels ? "<th>Tier</th>" : ""}<th>${L("Valor", "Value")}</th>${levels ? `<th class="rt">${L("Nível", "Level")}</th>` : ""}${weights ? `<th class="rt">${L("Peso", "Weight")}</th>` : ""}</tr>${g.tiers
    .map((t, k) => {
      const cls = [here.includes(k) ? "cur" : "", byLevel && t.level > M.level ? "no" : k === best ? "best" : ""].join(" ");
      const name = tierName(t);
      return `<tr class="${cls}">${levels ? `<td>T${k + 1}</td>` : ""}<td>${esc(tierText(t))}${lang === "pt" && !t.pt ? EN_TAG : ""}${name ? `<small>${esc(name)}${t.removes ? " · " + L("tira um mod do item", "removes a mod from the item") : ""}</small>` : ""}</td>${levels ? `<td class="rt">${t.level}</td>` : ""}${weights ? `<td class="rt">${t.weight || "–"}</td>` : ""}</tr>`;
    })
    .join("")}</table>`;
  return html + (g.tags.length ? `<div class="mtags">${esc(g.tags.join(" · "))}</div>` : "");
}

// "2 de 3 no item": o limite so aparece quando e certo
function countText(gen) {
  const it = M.item;
  if (!usesItem() || it.unidentified || (!it.advanced && it.rarity !== "normal")) return "";
  const n = gen === 1 ? it.prefixes : it.suffixes;
  const c = catOf(M.cat);
  const max = it.rarity === "magic" ? 1 : it.rarity !== "rare" || !c ? 0 : EQUIP.has(c.group) ? 3 : c.group === "Joias" ? 2 : 0;
  return max && n <= max ? L(`${n} de ${max} no item`, `${n} of ${max} on item`) : L(`${n} no item`, `${n} on item`);
}

function drawModLists() {
  const box = $("#mcols");
  const s = sectionNow();
  const scroll = [...box.querySelectorAll(".mlist")].map((e) => e.scrollTop);
  if (M.loading) return void (box.innerHTML = `<p class="tp vazio">${L("Buscando os mods no poe2db…", "Loading mods from poe2db…")}</p>`);
  if (M.error) return void (box.innerHTML = `<div class="vazio">${notice(esc(M.error))}<button data-a="modsretry">${L("Tentar de novo", "Try again")}</button></div>`);
  if (!s) {
    const key = esc($("#modstecla").dataset.key || "");
    box.innerHTML = L(
      `<div class="vazio"><p><b>No jogo:</b> deixe o mouse em cima de um item e aperte <b>${key}</b>. Vale para itens do inventário, do baú ou equipados.</p><p><b>Ou</b> escolha o tipo do item na lista aí em cima.</p></div>`,
      `<div class="vazio"><p><b>In game:</b> hover an item and press <b>${key}</b>. Works for items in the inventory, stash or equipped.</p><p><b>Or</b> pick the item type in the list above.</p></div>`,
    );
    return;
  }
  const q = norm(M.q.trim());
  const weights = s.groups.some((g) => g.tiers.some((t) => t.weight > 1));
  const list = s.groups.map((g, i) => [g, i]).filter(([g]) => groupMatches(g, q));
  const gens = [1, 2, 0].filter((n) => s.groups.some((g) => g.gen === n));
  const titles = { 1: L("Prefixos", "Prefixes"), 2: L("Sufixos", "Suffixes"), 0: "Mods" };
  box.className = "mcols n" + gens.length;
  box.innerHTML = gens
    .map((n) => {
      const part = list.filter(([g]) => g.gen === n);
      return `<section class="mcol g${n}"><h3>${titles[n]} <span>${n && s.key !== "bonded" ? countText(n) : ""}</span></h3><div class="mlist">${part.map(([g, i]) => groupHtml(s, g, i, weights)).join("") || `<p class="tp vazio">${L("Nada encontrado aqui.", "Nothing found here.")}</p>`}</div></section>`;
    })
    .join("");
  box.querySelectorAll(".mlist").forEach((e, i) => (e.scrollTop = scroll[i] || 0));
  $("#mpeso").hidden = !weights;
}

function drawMods() {
  if (tab !== "mods") return;
  drawModsHead();
  $("#mnotes").innerHTML = itemNotes() + (M.data && M.data.source === "old" ? notice(L(`Não consegui atualizar agora. Mostrando a lista salva em ${date(M.data.savedAt)}.`, `Could not update now. Showing the list saved on ${date(M.data.savedAt)}.`)) : "");
  const q = norm(M.q.trim());
  const now = sectionNow();
  const found = (M.data && M.data.found) || [];
  $("#msecs").innerHTML = M.data
    ? M.data.sections
        .map((s) => {
          const n = s.groups.filter((g) => groupMatches(g, q)).length;
          const here = found.some((f) => f.at && f.at.section === s.key);
          return `<button data-sec="${s.key}" class="${s === now ? "on" : ""}" aria-pressed="${s === now}">${esc(sectionName(s))} <small>${n}</small>${here ? `<i title="${L("Tem mod deste item", "Has a mod from this item")}">●</i>` : ""}</button>`;
        })
        .join("")
    : "";
  $("#mfoot").hidden = !M.data;
  $("#mdata").textContent = M.data ? L("Lista de ", "List from ") + date(M.data.savedAt) : "";
  drawModLists();
}

async function loadMods(id, force) {
  const ask = ++M.ask; // respostas antigas sao ignoradas
  M.cat = id;
  M.data = null;
  M.error = "";
  M.open.clear();
  M.loading = !!id;
  drawMods();
  if (!id) return;
  let data = null;
  let error = "";
  try {
    data = await window.wiki.mods(id, !!force, usesItem());
  } catch (e) {
    error = e.message;
  }
  if (ask !== M.ask) return;
  M.loading = false;
  M.data = data;
  M.error = error;
  if (data && !data.sections.some((s) => s.key === M.section)) M.section = data.sections[0].key;
  // Ja abre os mods que estao no item
  for (const f of (data && data.found) || []) if (f.at) M.open.add(f.at.section + f.at.group);
  drawMods();
  if (data && data.stale) freshMods(id, ask);
}

// Lista salva ha mais de 1 dia: busca a nova por tras e troca sem fechar o que esta aberto
async function freshMods(id, ask) {
  const data = await window.wiki.mods(id, true, usesItem()).catch(() => null);
  if (!data || data.source !== "site" || ask !== M.ask) return;
  const shape = (d) => d.sections.map((s) => s.key + s.groups.length).join();
  const same = shape(data) === shape(M.data);
  M.data = data;
  if (!same) {
    M.open.clear();
    if (!data.sections.some((s) => s.key === M.section)) M.section = data.sections[0].key;
    for (const f of data.found || []) if (f.at) M.open.add(f.at.section + f.at.group);
  }
  drawMods();
}

// Resposta da leitura do item (atalho no jogo ou botao "Ler item copiado")
function receiveItem(r) {
  priceItem(r); // a aba Preco sempre fica com o ultimo item lido
  if (r.to === "price") return void setTab("price");
  document.querySelectorAll("dialog[open]").forEach((d) => d.close()); // nao deixa nada na frente da lista
  M.note = r.note || "";
  if (r.item) {
    M.q = $("#mq").value = "";
    M.section = "normal";
    M.item = r.item;
    if (r.item.level) $("#mnivel").value = M.level = r.item.level;
    M.ask++;
    M.loading = false;
    setTab("mods");
    return loadMods(r.item.rarity === "unique" ? "" : r.item.cat || "");
  }
  setTab("mods");
}

async function pasteItem() {
  try {
    receiveItem(await window.wiki.pasteItem("mods"));
  } catch (e) {
    M.note = e.message;
    drawMods();
  }
}

async function loadModCats() {
  try {
    M.cats = await window.wiki.modCats();
  } catch {}
  drawMods();
}

$("#mtipo").addEventListener("change", (ev) => {
  M.note = "";
  // Tipo escolhido na mao: o item so continua se o app nao tinha reconhecido o tipo
  if (M.item && (M.item.cat || M.item.rarity === "unique")) M.item = null;
  loadMods(ev.target.value);
});
$("#mnivel").addEventListener("input", (ev) => {
  const n = Math.round(+ev.target.value);
  if (n >= 1 && n <= 100) {
    M.level = n;
    drawModLists();
  }
});
$("#mnivel").addEventListener("blur", (ev) => (ev.target.value = M.level));
$("#mq").addEventListener("input", (ev) => {
  M.q = ev.target.value;
  drawMods();
});

document.addEventListener("click", (ev) => {
  const t = (s) => ev.target.closest(s);
  let x;
  if ((x = t("[data-mod]"))) {
    const key = x.dataset.mod;
    M.open.has(key) ? M.open.delete(key) : M.open.add(key);
    drawModLists();
    const again = document.querySelector(`[data-mod="${key}"]`);
    if (again) again.focus({ preventScroll: true });
  } else if ((x = t("[data-sec]"))) {
    M.section = x.dataset.sec;
    drawMods();
    document.querySelectorAll(".mlist").forEach((e) => (e.scrollTop = 0));
  } else if ((x = t("[data-tab]"))) setTab(x.dataset.tab);
  else if ((x = t("[data-openwiki]"))) {
    setTab("wiki");
    open(x.dataset.openwiki);
  }
});
$("#mler").addEventListener("click", pasteItem);
$("#matt").addEventListener("click", () => loadMods(M.cat, true));

window.wiki.onItem(receiveItem);
// Atalho dos mods com o app ja na frente: abre a aba ou fecha
// Atalho com o app ja na frente: abre a aba dele, ou fecha se ela ja esta aberta
window.wiki.onTabKey((to) => (tab === to ? window.wiki.hide() : setTab(to)));
