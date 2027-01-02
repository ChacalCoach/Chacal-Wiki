"use strict";
// Aba Filtro: escolhe um filtro base (o online do FilterBlade ou um .filter local), ajusta itens
// (mostrar/esconder, tier, cores, tamanho, feixe, minimapa, som) e grava "Chacal - <base>.filter".
// Usa $, esc, L, LOCALE, lang, iconSrc, notice (app.js / i18n.js).

const FCATS = [
  ["all", "Todos", "All"], ["currency", "Moedas", "Currency"], ["essences", "Essências", "Essences"], ["omens", "Presságios", "Omens"],
  ["fragments", "Fragmentos", "Fragments"], ["gems", "Gemas", "Gems"], ["uniques", "Únicos", "Uniques"],
  ["gear", "Equipamentos", "Gear"], ["waystones", "Waystones", "Waystones"], ["other", "Outros", "Other"],
];
const FCAT_ONE = { currency: ["Moeda", "Currency"], essences: ["Essência", "Essence"], omens: ["Presságio", "Omen"], fragments: ["Fragmento", "Fragment"], gems: ["Gema", "Gem"], uniques: ["Base de único", "Unique base"], gear: ["Equipamento", "Gear"], waystones: ["Waystone", "Waystone"], other: ["Item", "Item"] };
const FRAR = { rare: ["Raro", "Rare"], magic: ["Mágico", "Magic"], normal: ["Normal", "Normal"] };
const FRAR_COL = { rare: "#ffff77", magic: "#8888ff", normal: "#c8c8c8" };
const FGRP_SVG = {
  gear: '<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/>',
  waystones: '<path d="M12 2l8.7 5v10L12 22l-8.7-5V7z"/>',
};
const BEAM = { Red: "#ff3b2b", Green: "#45d16a", Blue: "#3d8bff", Brown: "#9a6a3a", White: "#f4f0ea", Yellow: "#ffe14a", Cyan: "#3de0e6", Grey: "#9a9a9a", Orange: "#ff9a2a", Pink: "#ff6ad5", Purple: "#b04dff" };
const BEAM_PT = { Red: "Vermelho", Green: "Verde", Blue: "Azul", Brown: "Marrom", White: "Branco", Yellow: "Amarelo", Cyan: "Ciano", Grey: "Cinza", Orange: "Laranja", Pink: "Rosa", Purple: "Roxo" };
const SHAPE = {
  Circle: '<circle cx="12" cy="12" r="8"/>', Diamond: '<path d="M12 2l9 10-9 10-9-10z"/>', Hexagon: '<path d="M12 2l8.7 5v10L12 22l-8.7-5V7z"/>',
  Square: '<rect x="4" y="4" width="16" height="16" rx="1"/>', Star: '<path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.6L12 17.1l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z"/>',
  Triangle: '<path d="M12 3l10 18H2z"/>', Cross: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>', Moon: '<path d="M15 3a9 9 0 1 0 6 15.5A8 8 0 0 1 15 3z"/>',
  Raindrop: '<path d="M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z"/>', Kite: '<path d="M12 2l7 7-7 13-7-13z"/>', Pentagon: '<path d="M12 2l9.5 7-3.6 11H6.1L2.5 9z"/>',
  UpsideDownHouse: '<path d="M3 4h18v9l-9 8-9-8z"/>',
};
const ICON_TYPES = ["Currency", "Fragments", "Essences", "Ritual", "Delirium", "Breach", "Abyss", "UncutGems", "LineageSupportGems", "SoulCores", "Runes", "Expedition", "Verisium", "Idols"];
const FMAX = 250; // linhas mostradas de uma vez

const F = { list: [], base: "", game: "", drafts: {}, aviso: "", data: null, items: new Map(), cat: "currency", q: "", sel: "", ov: {}, icons: {}, dirty: false, msg: "", err: "", loading: false, iconsAsked: false, copy: true, waiting: null, bq: "", bhl: false };

const fTierName = (t) => (FRAR[t] ? L(...FRAR[t]) : /^[a-e]$|^s$/.test(t) ? t.toUpperCase() : /^t\d$/.test(t) ? t.toUpperCase() : t === "exhide" ? L("Oculto", "Hidden") : t);
const fRgba = (c, fall) => (c ? `rgba(${c[0]},${c[1]},${c[2]},${(c[3] === undefined ? 255 : c[3]) / 255})` : fall);
const fHex = (c) => "#" + (c || [0, 0, 0]).slice(0, 3).map((n) => n.toString(16).padStart(2, "0")).join("");
const fFromHex = (h, a = 255) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a];
const fShapeSvg = (s, color) => `<svg viewBox="0 0 24 24" fill="${BEAM[color] || "#fff"}">${SHAPE[s] || SHAPE.Circle}</svg>`;
const fShown = (it) => (lang === "pt" && it.pt ? it.pt : it.label || it.name);
const fEn = (it) => it.label || it.name;
// Item que o filtro esconde e a pessoa quer ver: etiqueta legivel (igual ao motor)
function fVisible(st) {
  const s = { ...st, font: Math.max(st.font || 32, 32), dropSound: true };
  const alpha = (c) => (Array.isArray(c) ? (c[3] === undefined ? 255 : c[3]) : 0);
  if (alpha(s.bg) < 200) s.bg = [0, 0, 0, 230];
  if (alpha(s.border) < 200) s.border = s.text ? [...s.text.slice(0, 3), 255] : [200, 200, 200, 255];
  return s;
}
function fIcon(it) {
  if (F.icons[it.name]) return `<img src="${iconSrc(F.icons[it.name])}" alt="">`;
  if (it.group || it.sub) {
    const col = it.cat === "gear" ? FRAR_COL[it.tier] || "#c8c8c8" : "#b98cff";
    return `<svg class="fgrp" viewBox="0 0 24 24" fill="${col}">${FGRP_SVG[it.cat] || FGRP_SVG.gear}</svg>`;
  }
  return "";
}

// Visual sem ajuste proprio: o do filtro; numa base, o do tipo dela se o tipo foi ajustado (para todos os niveis)
function fInherit(it) {
  if (it.sub) {
    const g = F.items.get(it.grp);
    const go = g && F.ov[g.name];
    if (go && !go.below) return { ...fEff(g), tier: it.tier, from: g };
  }
  return { show: it.show, style: it.style, tier: it.tier };
}
// Tipo de equipamento de uma base ("Luvas · Raro")
const fGroupName = (it) => {
  const g = it.sub && F.items.get(it.grp);
  return g ? fShown(g) : "";
};

// Visual final de um item: o do filtro, o do tier escolhido ou o ajustado
function fEff(it) {
  const ov = F.ov[it.name];
  if (!ov) return fInherit(it);
  if (ov.hide) return { show: false, style: it.style, tier: it.tier, hidden: true };
  let base = it, tier = it.tier;
  if (ov.tier && ov.tier !== it.tier) {
    const t = (F.data.tiers[it.type] || []).find((x) => x.tier === ov.tier);
    if (t) (base = t), (tier = t.tier);
  }
  const forced = ov.show === true && !base.show;
  return { show: base.show || forced, style: { ...(forced ? fVisible(base.style) : base.style), ...(ov.style || {}) }, tier };
}

// Pinta uma etiqueta igual a do chao (estilo vai por codigo: a tela nao aceita estilo no HTML)
function fPaint(el, s, scale = 0.55) {
  if (scale) el.style.fontSize = Math.max(9, Math.round((s.font || 32) * scale)) + "px";
  el.style.color = fRgba(s.text, "#c8c8c8");
  el.style.borderColor = fRgba(s.border, scale ? "transparent" : "#5a4030");
  el.style.background = fRgba(s.bg, "rgba(0,0,0,.75)");
}

function fItems() {
  const q = norm(F.q.trim());
  let list = [...F.items.values()];
  if (F.cat === "mine") list = list.filter((it) => F.ov[it.name]);
  else if (F.cat !== "all") list = list.filter((it) => it.cat === F.cat);
  // As bases ficam dentro do tipo delas; na lista so aparecem na busca ou em "Meus ajustes"
  if (q) list = list.filter((it) => it.a.includes(q) || it.b.includes(q));
  else if (F.cat !== "mine") list = list.filter((it) => !it.sub);
  // Mais valiosos primeiro (ordem dos tiers no filtro), depois pelo nome
  const LETTER = { s: 0, a: 1, b: 2, c: 3, d: 4, e: 5 };
  const rank = (it) => {
    if (it.ord !== undefined) return it.ord;
    if (it.tier in LETTER) return LETTER[it.tier];
    const t = /^t(\d)$/.exec(it.tier);
    if (t) return +t[1] - 1;
    const i = (F.data.tiers[it.type] || []).findIndex((x) => x.tier === it.tier);
    return i < 0 ? 99 : 10 + i;
  };
  // Com busca: nome igual ou que comeca com o texto vem antes
  const hit = (it) => (!q ? 0 : it.a === q || it.b === q ? 0 : it.a.startsWith(q) || it.b.startsWith(q) ? 1 : 2);
  return list.sort((x, y) => hit(x) - hit(y) || rank(x) - rank(y) || fShown(x).localeCompare(fShown(y), LOCALE()));
}

function drawFBars() {
  const n = Object.keys(F.ov).filter((k) => F.items.has(k)).length;
  $("#ffil").innerHTML =
    FCATS.map(([k, pt, en]) => `<button data-fc="${k}" class="${F.cat === k ? "on" : ""}" aria-pressed="${F.cat === k}">${L(pt, en)}</button>`).join("") +
    `<span class="sp"></span><button data-fc="mine" class="fmine ${F.cat === "mine" ? "on" : ""}" aria-pressed="${F.cat === "mine"}"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.6L12 17.1l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z"/></svg>${L("Meus ajustes", "My changes")} <i>${n}</i></button>`;
}

// Painel "Levar ajustes para…": manda os ajustes deste filtro para outro, ou copia de outro para este
let fPanel = false;
function drawFPanel() {
  const box = $("#fpanel");
  const others = F.list.filter((f) => f.id !== F.base);
  const open = fPanel && !!F.data;
  box.hidden = !open;
  $("#fmove").setAttribute("aria-expanded", String(open));
  $("#fmove").classList.toggle("on", open);
  if (!open) return;
  const cur = F.list.find((f) => f.id === F.base);
  const n = Object.keys(F.ov).length;
  const name = esc(cur ? cur.name : "");
  const opt = (f) => `<option value="${esc(f.id)}">${esc(f.name)}${f.count ? ` (${f.count} ${L("ajustes", "changes")})` : ""}</option>`;
  const push = !others.length
    ? `<p class="sub">${L("Não há outro filtro na pasta do jogo.", "There is no other filter in the game folder.")}</p>`
    : !n
      ? `<p class="sub">${L(`O filtro ${name} ainda não tem ajustes para levar.`, `The ${name} filter has no changes to move yet.`)}</p>`
      : `<p>${L(`Levar os <b>${n} ajustes</b> de <b>${name}</b> para:`, `Move the <b>${n} changes</b> from <b>${name}</b> to:`)}</p>
<div class="fprow"><select id="fpto" aria-label="${esc(L("Filtro de destino", "Target filter"))}">${others.map(opt).join("")}</select><select id="fpmode" aria-label="${esc(L("Como levar", "How to move"))}"><option value="merge">${L("Por cima dos ajustes dele", "On top of its changes")}</option><option value="replace">${L("Substituir tudo", "Replace everything")}</option></select><button data-fa="push" class="fpgo">${L("Levar e salvar", "Move and save")}</button><button data-fa="panelclose">${L("Cancelar", "Cancel")}</button></div>
<p class="sub">${L(`"Por cima" junta com os ajustes que o outro filtro já tem (no mesmo item vale o seu). "Substituir tudo" apaga os ajustes antigos dele. O app grava o arquivo "Chacal - …" do outro filtro na hora.`, `"On top" merges with the changes the other filter already has (on the same item, yours win). "Replace everything" deletes its old changes. The app writes the other filter's "Chacal - …" file right away.`)}</p>`;
  const from = others.filter((f) => f.count);
  const pull = from.length
    ? `<div class="fprow fpsep"><label for="fcf">${L("Ou copiar ajustes de", "Or copy changes from")}</label><select id="fcf">${from.map(opt).join("")}</select><button data-fa="copyfrom">${L("Copiar para este", "Copy to this one")}</button></div>`
    : "";
  box.innerHTML = push + pull;
}

async function fPush() {
  const to = $("#fpto").value, mode = $("#fpmode").value;
  const target = F.list.find((f) => f.id === to);
  if (!target) return;
  if (mode === "replace" && target.count && !confirm(L(`Apagar os ${target.count} ajustes que o ${target.name} já tem e colocar os deste filtro no lugar?`, `Delete the ${target.count} changes ${target.name} already has and put this filter's changes in their place?`))) return;
  try {
    const r = await window.wiki.filterPush(to, F.ov, mode);
    target.count = r.total;
    fPanel = false;
    F.msg = [
      `Levei ${r.sent} ajustes para ${r.name} (agora com ${r.total}). Gravado: ${r.file}.${r.fresh ? " Arquivo novo: no jogo, abra a lista de filtros uma vez para ele aparecer." : ""}`,
      `Moved ${r.sent} changes to ${r.name} (now ${r.total}). Saved: ${r.file}.${r.fresh ? " New file: in game, open the filter list once so it shows up." : ""}`,
    ];
  } catch (e) {
    F.msg = [e.message, e.message];
  }
  drawFPanel();
  drawFTop();
}

function drawFTop() {
  drawFPanel();
  $("#fbase").innerHTML = F.list.length
    ? F.list.map((f) => `<option value="${esc(f.id)}"${f.id === F.base ? " selected" : ""}>${esc(f.name)} · ${f.saved ? L("cópia guardada", "saved copy") : f.online ? L("filtro online", "online filter") : L("arquivo local", "local file")}</option>`).join("")
    : `<option>${L("Nenhum filtro na pasta do jogo", "No filter in the game folder")}</option>`;
  $("#fsave").disabled = !F.data;
  $("#fcopy").checked = F.copy;
  $("#fsave").classList.toggle("pend", F.dirty);
  $("#fmsg").textContent = (F.msg ? L(...F.msg) : "") ||
    (F.data && F.data.stale && F.dirty ? L("O filtro base foi atualizado. Clique em Salvar no jogo para juntar a versão nova com os seus ajustes.", "The base filter was updated. Click Save to game to merge the new version with your changes.") : "") ||
    (F.data && F.data.base.saved ? L("O jogo está sem este filtro na pasta dele. Abri a cópia guardada, com os seus ajustes: pode usar e salvar normalmente.", "The game does not have this filter in its folder. I opened the saved copy, with your changes: use and save it as usual.") : "") || (F.data ? L(`Gera: ${F.data.out} · o filtro base não é alterado`, `Writes: ${F.data.out} · the base filter is not changed`) : "");
  // Filtro novo com o jogo aberto: o jogo so enxerga o arquivo depois de abrir a lista de filtros dele
  const av = $("#faviso");
  av.hidden = !F.aviso;
  $("#fmsg").hidden = !!F.aviso;
  av.innerHTML = F.aviso
    ? `<i>!</i><div><b>${L("Filtro novo: o jogo ainda não conhece este arquivo", "New filter: the game does not know this file yet")}</b>${L(
        `Salvei o <kbd>${esc(F.aviso)}</kbd>, mas o jogo só enxerga arquivo novo depois de abrir a lista de filtros.<br>No jogo: <kbd>Opções › Jogo › Filtro de itens</kbd> e clique na setinha da lista. Depois clique em <u>Salvar no jogo</u> de novo. Só precisa uma vez para cada filtro.`,
        `I saved <kbd>${esc(F.aviso)}</kbd>, but the game only sees a new file after its filter list is opened.<br>In game: <kbd>Options › Game › Item Filter</kbd> and click the list arrow. Then click <u>Save to game</u> again. Only needed once per filter.`,
      )}</div><button data-fa="aviso">${L("Entendi", "Got it")}</button>`
    : "";
}

function drawFList() {
  const box = $("#flist");
  const keep = document.activeElement && document.activeElement.id === "fq";
  if (!F.data) {
    box.innerHTML = F.err ? `<div class="vazio">${notice(esc(F.err))}<button data-fa="retry">${L("Tentar de novo", "Try again")}</button></div>` : `<p class="tp vazio">${F.loading ? L("Lendo o filtro…", "Reading the filter…") : ""}</p>`;
    return;
  }
  const list = fItems();
  const rows = list
    .slice(0, FMAX)
    .map((it) => {
      const e = fEff(it);
      const ic = fIcon(it) || `<span class="noic"></span>`;
      const sub = it.sub ? [lang === "pt" ? fEn(it) : "", fGroupName(it)].filter(Boolean).join(" · ") : lang === "pt" && it.pt ? fEn(it) : L(...FCAT_ONE[it.cat]);
      const tag = e.show ? `<span class="ftier" data-tn="${esc(it.name)}">${esc(fTierName(e.tier)).slice(0, 6)}</span>` : `<svg class="feye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><title>${L("Escondido", "Hidden")}</title><path d="M3 3l18 18M10.6 6.2A10 10 0 0 1 12 6c5 0 9 6 9 6a16 16 0 0 1-3 3.4M6.6 7.7C4.4 9.3 3 12 3 12s4 6 9 6c1.4 0 2.7-.4 3.8-1"/></svg>`;
      return `<button class="fr${it.name === F.sel ? " sel" : ""}${e.show ? "" : " off"}" data-fn="${esc(it.name)}"><span class="fic">${ic}</span><span class="ft"><b>${esc(fShown(it))}</b><small>${esc(sub)}</small></span>${F.ov[it.name] ? '<span class="fdot" title=""></span>' : ""}${tag}</button>`;
    })
    .join("");
  // Nada nesta categoria, mas existe em outra: oferece procurar em Todos (sem perder o que foi digitado)
  const q0 = norm(F.q.trim());
  const more = !list.length && q0 && F.cat !== "all" ? [...F.items.values()].filter((it) => it.a.includes(q0) || it.b.includes(q0)).length : 0;
  const none = q0 || F.cat !== "mine" ? L("Nada encontrado nesta categoria.", "Nothing found in this category.") : L("Você ainda não ajustou nenhum item neste filtro.", "You have not changed any item in this filter yet.");
  const empty = more ? `<div class="vazio"><p class="tp">${none}</p><button data-fc="all">${L(`Procurar em Todos (${more})`, `Search in All (${more})`)}</button></div>` : `<p class="tp vazio">${q0 && F.cat === "all" ? L("Nada encontrado.", "Nothing found.") : none}</p>`;
  const head = `${list.length.toLocaleString(LOCALE())} ${list.length === 1 ? L("item", "item") : L("itens", "items")}`;
  box.innerHTML =
    `<div class="fbusca"><input id="fq" type="search" placeholder="${L("Buscar item (português ou inglês)…", "Search item (English or Portuguese)…")}" aria-label="${L("Buscar item", "Search item")}" autocomplete="off" spellcheck="false" value="${esc(F.q)}"></div><div class="n">${head}</div>` +
    (rows || empty) +
    (list.length > FMAX ? `<div class="n">${L("Digite para filtrar a lista", "Type to narrow the list")}</div>` : "");
  for (const el of box.querySelectorAll(".ftier")) {
    const it = F.items.get(el.dataset.tn);
    if (it) fPaint(el, fEff(it).style, 0);
  }
  if (keep) {
    const q = $("#fq");
    q.focus();
    q.setSelectionRange(q.value.length, q.value.length);
  }
}

function fSeg(name, opts, cur) {
  return `<div class="fseg" role="group">${opts.map(([v, t]) => `<button data-${name}="${v}" class="${String(v) === String(cur) ? "on" : ""}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join("")}</div>`;
}

function drawFEd() {
  const box = $("#fed");
  const it = F.items.get(F.sel);
  if (!it) {
    box.classList.add("arte");
    box.innerHTML = F.data ? `<article><p>${L("Escolha um item na lista para mudar como ele aparece no chão.", "Pick an item from the list to change how it looks on the ground.")}</p></article>` : "";
    return;
  }
  box.classList.remove("arte");
  // Busca de bases zera ao trocar de tipo (volta de uma base mantem)
  if (it.group && F.bgrp !== it.name) (F.bq = ""), (F.bgrp = it.name), (F.bopen = new Set()), (F.blv = {});
  const e = fEff(it);
  const s = e.style;
  const ov = F.ov[it.name];
  const tiers = (F.data.tiers[it.type] || []).slice(0, 14);
  const other = lang === "pt" && it.pt ? fEn(it) : it.group ? "" : it.pt;
  const ic = fIcon(it);
  const beams = Object.keys(BEAM).map((c) => `<button class="fbm${s.effect && s.effect.color === c ? " on" : ""}" data-beam="${c}" title="${L(BEAM_PT[c], c)}" aria-label="${L(BEAM_PT[c], c)}"></button>`).join("");
  const shapes = Object.keys(SHAPE).map((k) => `<button class="fsh${s.icon && s.icon.shape === k ? " on" : ""}" data-shape="${k}" title="${k}" aria-label="${k}">${fShapeSvg(k, s.icon ? s.icon.color : "White")}</button>`).join("");
  const iconCols = Object.keys(BEAM).map((c) => `<option value="${c}"${s.icon && s.icon.color === c ? " selected" : ""}>${L(BEAM_PT[c], c)}</option>`).join("");
  const sounds = [`<option value="0">${L("Sem som", "No sound")}</option>`, ...Array.from({ length: 16 }, (_, i) => `<option value="${i + 1}"${s.sound && s.sound.id === i + 1 ? " selected" : ""}>${L("Som", "Sound")} ${i + 1}</option>`)].join("");
  const dis = e.show ? "" : " disabled";
  box.innerHTML = `<div class="fedin">
<div class="ftit">${ic}<span><b>${esc(fShown(it))}</b><small>${esc([other, it.sub ? fGroupName(it) : L(...FCAT_ONE[it.cat]), L("no filtro: ", "in the filter: ") + (!it.show ? L("escondido", "hidden") : it.sub ? (it.hl ? L("base destacada", "highlighted base") : L("igual ao tipo", "same as the type")) : fTierName(it.tier))].filter(Boolean).join(" · "))}</small></span>${ov ? `<span class="fbadge">● ${L("AJUSTADO POR VOCÊ", "CHANGED BY YOU")}</span>` : ""}</div>
<div class="fprev"><div class="flado"><span>${L("NO FILTRO BASE", "IN THE BASE FILTER")}</span><div class="fbeam" id="fb0"></div><div class="flbl" id="fl0"></div></div>
<div class="flado"><span>${L("COM SEU AJUSTE", "WITH YOUR CHANGE")}</span><div class="fbeam" id="fb1"></div><div class="flbl" id="fl1"></div><div class="fmini" id="fmini"></div></div></div>
${it.sub ? `<button class="fup" data-fa="up">← ${esc(fGroupName(it))}</button>` : ""}
<div class="flin"><label>${L("No chão", "On the ground")}</label>${fSeg("show", [[1, L("Mostrar", "Show")], [0, L("Esconder", "Hide")]], e.show ? 1 : 0)}<em>${!ov && e.from ? L(`Segue o ajuste de ${fShown(e.from)}`, `Follows your ${fShown(e.from)} change`) : !it.show && !(ov && ov.show) ? L("O filtro base esconde este item", "The base filter hides this item") : L("Esconder = some do chão", "Hide = gone from the ground")}</em></div>
${it.cat === "gear" && ov && ov.hide ? `<div class="flin"><label for="fbelow">${L("Só abaixo do nível", "Only below level")}</label><input id="fbelow" type="number" min="2" max="100" placeholder="${L("todos", "all")}" value="${ov.below || ""}"><em>${L("Vazio = esconde todos. Ex.: 82 esconde os de nível do item até 81.", "Empty = hide all. E.g. 82 hides item level 81 and below.")}</em></div>` : ""}
${tiers.length ? `<div class="flin"><label>Tier</label><div class="ftiers">${tiers.map((t) => `<button class="ftp${t.tier === e.tier ? " on" : ""}" data-tier="${esc(t.tier)}" title="${esc(t.tier)}"${ov && ov.hide ? " disabled" : ""}>${esc(fTierName(t.tier)).slice(0, 10)}</button>`).join("")}</div></div>` : ""}
${it.group && it.cat === "gear" ? `<div class="fbases"><div class="fbh"><b>${L("Bases", "Bases")}</b><input id="fbq" type="search" placeholder="${L("Buscar base…", "Search base…")}" autocomplete="off" spellcheck="false" value="${esc(F.bq)}"><label class="fcopy"><input type="checkbox" id="fbhl"${F.bhl ? " checked" : ""}>${L("Só as que o filtro destaca", "Only the ones the filter highlights")}</label></div><div id="fbl"></div></div>` : ""}
<div class="flin"><label>${L("Cores", "Colors")}</label>
<label class="fcor"><input type="color" data-col="text" value="${fHex(s.text || [200, 200, 200])}"${dis}>${L("Texto", "Text")}</label>
<label class="fcor"><input type="color" data-col="border" value="${fHex(s.border || [0, 0, 0])}"${dis}>${L("Borda", "Border")}</label>
<label class="fcor"><input type="color" data-col="bg" value="${fHex(s.bg || [0, 0, 0])}"${dis}>${L("Fundo", "Background")}</label></div>
<div class="flin"><label for="ffont">${L("Tamanho da letra", "Font size")}</label><input id="ffont" type="range" min="18" max="45" value="${Math.min(45, Math.max(18, s.font || 32))}"${dis}><output id="ffontv">${s.font || 32}</output></div>
<div class="flin"><label>${L("Feixe de luz", "Light beam")}</label><div class="fbms">${beams}<button class="foff${s.effect ? "" : " on"}" data-beam="">${L("Desligado", "Off")}</button></div></div>
<div class="flin"><label>${L("Ícone no minimapa", "Minimap icon")}</label><select id="fisize"${dis}><option value="-1"${s.icon ? "" : " selected"}>${L("Desligado", "Off")}</option><option value="0"${s.icon && s.icon.size === 0 ? " selected" : ""}>${L("Grande", "Large")}</option><option value="1"${s.icon && s.icon.size === 1 ? " selected" : ""}>${L("Médio", "Medium")}</option><option value="2"${s.icon && s.icon.size === 2 ? " selected" : ""}>${L("Pequeno", "Small")}</option></select><select id="ficol"${dis}>${iconCols}</select></div>
<div class="flin"><label></label><div class="fshs">${shapes}</div></div>
<div class="flin"><label>${L("Som", "Sound")}</label><select id="fsnd"${dis}>${sounds}</select><label class="fvol">${L("Volume", "Volume")} <input id="fvol" type="range" min="0" max="300" step="10" value="${s.sound ? s.sound.vol : 300}"${s.sound && e.show ? "" : " disabled"}></label></div>
<div class="facoes"><button data-fa="reset"${ov ? "" : " disabled"}>↶ ${L("Voltar ao original", "Back to original")}</button><em>${it.sub ? L(`Só esta base, nesta raridade. Vale antes do ajuste de ${fGroupName(it)}`, `Only this base, in this rarity. Comes before your ${fGroupName(it)} change`) : it.cat === "gear" ? L("Vale para todas as bases deste tipo e raridade, menos as que você ajustar abaixo", "Applies to every base of this type and rarity, except the ones you change below") : L("Vale em qualquer base (campanha ou farm)", "Works on any base (campaign or farming)")}</em></div>
</div>`;
  if (it.group && it.cat === "gear") drawFBases(it);
  for (const b of box.querySelectorAll(".fbm")) b.style.background = BEAM[b.dataset.beam];
  for (const b of box.querySelectorAll(".ftp")) {
    const t = tiers.find((x) => x.tier === b.dataset.tier);
    if (t) fPaint(b, t.style, 0);
  }
  drawPreview(it);
  if (!e.show) for (const el of box.querySelectorAll(".fbm,.foff,.fsh")) el.disabled = true;
}

// Bases de um tipo de equipamento, separadas pela defesa (AR, EV, ES e as misturas) e em ordem de nivel.
// Cada grupo abre e fecha; dentro dele da para mostrar/esconder todas ou so as de nivel baixo.
const DEF_ORDER = ["ar", "ev", "es", "arev", "ares", "eves", "areves", ""];
const DEF_LABEL = {
  ar: ["Armadura (AR)", "Armour (AR)"],
  ev: ["Evasão (EV)", "Evasion (EV)"],
  es: ["Escudo de Energia (ES)", "Energy Shield (ES)"],
  arev: ["AR + EV", "AR + EV"],
  ares: ["AR + ES", "AR + ES"],
  eves: ["EV + ES", "EV + ES"],
  areves: ["AR + EV + ES", "AR + EV + ES"],
  "": ["Outras", "Others"],
  "*": ["Todas as bases", "All bases"],
};
function fBaseRow(x) {
  const e = fEff(x);
  const other = lang === "pt" && x.pt !== fEn(x) ? fEn(x) : "";
  const lv = x.lv ? `<span class="flv" title="${L("Nível exigido da base", "Base required level")}">${L("nv", "lv")} ${x.lv}</span>` : "";
  return `<div class="fbr${e.show ? "" : " off"}">${lv}<button class="fbn" data-bn="${esc(x.name)}" title="${L("Abrir esta base", "Open this base")}"><span class="fchip" data-bc="${esc(x.name)}">${esc(fShown(x))}</span>${other ? `<small>${esc(other)}</small>` : ""}</button>${x.hl ? `<span class="fhl" title="${L("O filtro destaca esta base", "The filter highlights this base")}">★</span>` : ""}${F.ov[x.name] ? '<span class="fdot"></span>' : ""}<div class="fseg">${[[1, L("Mostrar", "Show")], [0, L("Esconder", "Hide")]].map(([v, t]) => `<button data-bs="${v}" data-bn="${esc(x.name)}" class="${(e.show ? 1 : 0) === v ? "on" : ""}" aria-pressed="${(e.show ? 1 : 0) === v}">${t}</button>`).join("")}</div></div>`;
}
function drawFBases(grp) {
  const box = $("#fbl");
  if (!box) return;
  if (!F.bopen) F.bopen = new Set();
  if (!F.blv) F.blv = {};
  const q = norm(F.bq.trim());
  const all = [...F.items.values()].filter((x) => x.sub && x.grp === grp.name);
  const list = all
    .filter((x) => (!F.bhl || x.hl) && (!q || x.a.includes(q) || x.b.includes(q)))
    .sort((x, y) => (x.lv || 0) - (y.lv || 0) || fShown(x).localeCompare(fShown(y), LOCALE()));
  const mine = all.filter((x) => F.ov[x.name]).length;
  // Armaduras: um grupo por defesa. Armas, aneis etc.: um grupo so
  const byDef = all.some((x) => x.def);
  const secs = new Map();
  for (const x of list) {
    const k = byDef ? (DEF_ORDER.includes(x.def || "") ? x.def || "" : "") : "*";
    if (!secs.has(k)) secs.set(k, []);
    secs.get(k).push(x);
  }
  const keys = byDef ? DEF_ORDER.filter((k) => secs.has(k)) : [...secs.keys()];
  F.bsecs = Object.fromEntries(keys.map((k) => [k, secs.get(k).map((x) => x.name)]));
  const one = keys.length === 1;
  const html = keys
    .map((k) => {
      const xs = secs.get(k);
      const open = one || !!q || F.bopen.has(k);
      const hidden = xs.filter((x) => !fEff(x).show).length;
      const hl = xs.filter((x) => x.hl).length;
      const lvs = xs.map((x) => x.lv).filter(Boolean);
      const range = lvs.length ? ` · ${L("nv", "lv")} ${Math.min(...lvs)}–${Math.max(...lvs)}` : "";
      const head = `<button class="fbsec${open ? " open" : ""}" data-bsec="${k}" aria-expanded="${open}"><i>${open ? "▾" : "▸"}</i><b>${L(...DEF_LABEL[k])}</b><small>${xs.length} ${xs.length === 1 ? "base" : "bases"}${range}${hidden ? ` · ${hidden} ${hidden === 1 ? L("escondida", "hidden") : L("escondidas", "hidden")}` : ""}${hl ? ` · ★ ${hl}` : ""}</small></button>`;
      if (!open) return `<div class="fbg">${head}</div>`;
      const tools = `<div class="fbtools"><button data-bsa="${k}" data-bv="1">${L("Mostrar todas", "Show all")}</button><button data-bsa="${k}" data-bv="0">${L("Esconder todas", "Hide all")}</button>${lvs.length ? `<span>${L("Esconder abaixo do nível", "Hide below level")}</span><input type="number" min="2" max="100" data-blv="${k}" value="${esc(F.blv[k] || "")}" placeholder="${L("ex.", "e.g.")} 60"><button data-bsa="${k}" data-bv="low">${L("Esconder", "Hide")}</button>` : ""}</div>`;
      return `<div class="fbg">${head}${tools}${xs.map(fBaseRow).join("")}</div>`;
    })
    .join("");
  box.innerHTML =
    `<div class="n">${list.length} ${L("de", "of")} ${all.length} · ${all.filter((x) => x.hl).length} ${L("destacadas pelo filtro", "highlighted by the filter")}${mine ? ` · ${mine} ${L("ajustadas por você", "changed by you")}` : ""}</div>` +
    (html || `<p class="tp vazio">${L("Nenhuma base.", "No base.")}</p>`);
  for (const el of box.querySelectorAll(".fchip")) {
    const x = F.items.get(el.dataset.bc);
    const e = x && fEff(x);
    if (e && e.show) fPaint(el, e.style, 0);
  }
}
// Mostrar/esconder um grupo inteiro de bases (so as que estao na lista agora)
function fBulk(k, v) {
  const names = (F.bsecs && F.bsecs[k]) || [];
  if (v === "low") {
    const lim = Math.round(+F.blv[k]);
    if (!(lim >= 2 && lim <= 100)) return false;
    for (const n of names) {
      const x = F.items.get(n);
      if (x && x.lv && x.lv < lim && fEff(x).show) fShowHide(n, false);
    }
    return true;
  }
  for (const n of names) {
    const x = F.items.get(n);
    if (x && fEff(x).show !== (v === "1")) fShowHide(n, v === "1");
  }
  return true;
}
// Mostrar/Esconder (editor ou lista de bases). Mostrar: se sem ajuste o item fica escondido, forca aparecer
function fShowHide(name, show) {
  fSetOv((ov, it) => {
    if (!show) {
      delete ov.show;
      ov.hide = true;
    } else {
      delete ov.hide;
      delete ov.below;
      delete ov.show;
      if (!fInherit(it).show) ov.show = true;
    }
  }, name);
}

function drawPreview(it) {
  const e = fEff(it);
  const sides = [[it.style, it.show, "0"], [e.style, e.show, "1"]];
  for (const [s, show, n] of sides) {
    const lb = $("#fl" + n), bm = $("#fb" + n);
    if (!lb) continue;
    lb.textContent = fShown(it);
    lb.classList.toggle("hid", !show);
    if (show) fPaint(lb, s);
    else lb.textContent = L("(escondido)", "(hidden)");
    bm.hidden = !show || !s.effect;
    if (s.effect) bm.style.background = BEAM[s.effect.color] || "#fff";
  }
  const mini = $("#fmini");
  if (mini) mini.innerHTML = e.show && e.style.icon ? `${fShapeSvg(e.style.icon.shape, e.style.icon.color)}${L("minimapa", "minimap")}` : "";
}

function drawFilter() {
  drawFTop();
  drawFBars();
  drawFList();
  drawFEd();
}

// Ajuste do item escolhido; ajuste vazio some
function fSetOv(fn, name = F.sel) {
  const it = F.items.get(name);
  if (!it) return;
  const ov = { ...(F.ov[it.name] || {}) };
  fn(ov, it);
  if (ov.style && !Object.keys(ov.style).length) delete ov.style;
  if (ov.tier === it.tier) delete ov.tier;
  if (Object.keys(ov).length) F.ov[it.name] = ov;
  else delete F.ov[it.name];
  F.dirty = true;
  F.msg = "";
}
const fSetStyle = (k, v) => fSetOv((ov) => (ov.style = { ...(ov.style || {}), [k]: v }));

async function loadFilter(id) {
  // Cada filtro tem os seus ajustes; o que nao foi salvo fica guardado ate voltar para ele
  if (F.data && F.dirty) F.drafts[F.data.base.id] = F.ov;
  F.loading = true;
  F.err = "";
  F.data = null;
  F.items = new Map();
  F.msg = "";
  F.aviso = "";
  drawFilter();
  try {
    const d = await window.wiki.filterLoad(id);
    F.data = d;
    F.base = d.base.id;
    F.items = new Map(d.items.map((it) => [it.name, { ...it, a: norm(it.label || it.name), b: norm(it.pt || "") }]));
    if (F.drafts[id]) {
      F.ov = F.drafts[id];
      F.dirty = true;
      delete F.drafts[id];
    } else {
      F.ov = d.overrides || {};
      F.dirty = !!d.stale;
    }
    if (!F.items.has(F.sel)) F.sel = "";
  } catch (e) {
    F.err = e.message;
  }
  F.loading = false;
  if (F.waiting && F.data) fPick(F.waiting);
  drawFilter();
  loadIcons();
}

// Icones vem do poe.ninja aos poucos (a lista funciona sem eles)
async function loadIcons() {
  if (F.iconsAsked) return;
  F.iconsAsked = true;
  for (const t of ICON_TYPES) {
    try {
      Object.assign(F.icons, await window.wiki.filterIcons(t));
      if (tab === "filtro") {
        drawFList();
        if (F.sel && !document.activeElement.closest("#fed")) drawFEd();
      }
    } catch {}
  }
}

async function openFilter() {
  try {
    const r = await window.wiki.filterList();
    F.list = r.list;
    if (!F.list.length) {
      F.err = r.folder ? L("Não achei filtros na pasta do jogo. Escolha um filtro no FilterBlade (ou copie um .filter para Documentos\\My Games\\Path of Exile 2) e abra a aba de novo.", "No filters in the game folder. Pick a filter on FilterBlade (or copy a .filter to Documents\\My Games\\Path of Exile 2) and open this tab again.") : L("Não achei a pasta do Path of Exile 2 em Documentos\\My Games.", "Could not find the Path of Exile 2 folder in Documents\\My Games.");
      return drawFilter();
    }
    // O jogo trocou de filtro (ou e a primeira vez): a aba segue o filtro do jogo
    const game = F.list.some((f) => f.id === r.active) ? r.active : "";
    const follow = game && game !== F.game;
    if (game) F.game = game;
    const id = follow ? game : F.list.some((f) => f.id === F.base) ? F.base : F.list.some((f) => f.id === r.base) ? r.base : F.list[0].id;
    if (F.data && F.data.base.id === id && r.changed) {
      // O FilterBlade atualizou este filtro com o app aberto: le a versao nova e mantem os ajustes
      await loadFilter(id);
    } else if (!F.data || F.data.base.id !== id) {
      await loadFilter(id);
      const nm = (F.list.find((f) => f.id === id) || {}).name;
      if (follow && F.data && nm) {
        const n = Object.keys(F.ov).length;
        const other = F.list.some((f) => f.id !== id && f.count);
        F.msg = n
          ? [`Mesmo filtro do jogo: ${nm} (${n} ajustes deste filtro).`, `Same filter as the game: ${nm} (${n} changes in this filter).`]
          : other
            ? [`Mesmo filtro do jogo: ${nm}. Ainda sem ajustes: em "Levar ajustes para…" dá para copiar de outro filtro.`, `Same filter as the game: ${nm}. No changes yet: in "Move changes to…" you can copy from another filter.`]
            : [`Mesmo filtro do jogo: ${nm}.`, `Same filter as the game: ${nm}.`];
        drawFTop();
      }
    } else {
      if (F.waiting) fPick(F.waiting);
      drawFilter();
    }
  } catch (e) {
    F.err = e.message;
    drawFilter();
  }
}

async function saveFilter() {
  $("#fsave").disabled = true;
  try {
    const r = await window.wiki.filterSave(F.ov, true);
    F.dirty = false;
    if (F.data) F.data.stale = false;
    const me = F.list.find((f) => f.id === F.base);
    if (me) me.count = Object.keys(F.ov).length;
    const nm = r.file.replace(/\.filter$/, "");
    const n = [`${r.count} ${r.count === 1 ? "ajuste" : "ajustes"}`, `${r.count} ${r.count === 1 ? "change" : "changes"}`];
    F.aviso = r.reload === "new" ? nm : "";
    F.msg =
      r.reload === "new"
        ? [`Salvo: ${r.file} (${n[0]}).`, `Saved: ${r.file} (${n[1]}).`]
        : r.reload === "ok"
        ? [`Salvo e recarregado no jogo: ${nm} (${n[0]}).`, `Saved and reloaded in game: ${nm} (${n[1]}).`]
        : [
            `Salvo: ${r.file} (${n[0]}). O jogo está fechado: quando abrir, digite no chat /itemfilter ${nm}`,
            `Saved: ${r.file} (${n[1]}). The game is closed: when it is open, type in chat /itemfilter ${nm}`,
          ];
  } catch (e) {
    F.msg = [e.message, e.message];
  }
  drawFTop();
}

// Categorias (e o botao "Procurar em Todos" da lista vazia)
for (const id of ["#ffil", "#flist"])
  $(id).addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-fc]");
    if (!b) return;
    F.cat = b.dataset.fc;
    drawFBars();
    drawFList();
  });
$("#flist").addEventListener("input", (ev) => {
  if (ev.target.id !== "fq") return;
  F.q = ev.target.value;
  drawFList();
});
$("#flist").addEventListener("click", (ev) => {
  const r = ev.target.closest("[data-fn]");
  if (r) {
    F.sel = r.dataset.fn;
    for (const x of $("#flist").querySelectorAll(".fr.sel")) x.classList.remove("sel");
    r.classList.add("sel");
    return drawFEd();
  }
  if (ev.target.closest("[data-fa=retry]")) openFilter();
});
$("#fbase").addEventListener("change", (ev) => loadFilter(ev.target.value));
$("#fsave").addEventListener("click", saveFilter);
$("#fmove").addEventListener("click", () => {
  fPanel = !fPanel;
  drawFPanel();
});
$("#fpanel").addEventListener("click", (ev) => {
  if (ev.target.closest("[data-fa=push]")) fPush();
  else if (ev.target.closest("[data-fa=panelclose]")) {
    fPanel = false;
    drawFPanel();
  } else if (ev.target.closest("[data-fa=copyfrom]")) {
    fPanel = false;
    fCopyFrom($("#fcf").value);
  }
});
$("#ffolder").addEventListener("click", () => window.wiki.filterFolder().catch(() => {}));

const fRedraw = () => {
  drawFEd();
  drawFList();
  drawFTop();
  drawFBars();
};
$("#fed").addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.bsec !== undefined) {
    // Abre/fecha um grupo de bases (AR, EV, ES...)
    if (F.bopen.has(d.bsec)) F.bopen.delete(d.bsec);
    else F.bopen.add(d.bsec);
    return drawFBases(F.items.get(F.sel));
  }
  if (d.bsa !== undefined) {
    if (!fBulk(d.bsa, d.bv)) {
      const inp = document.querySelector(`[data-blv="${d.bsa}"]`);
      if (inp) inp.focus();
      return;
    }
    drawFBases(F.items.get(F.sel));
    drawFList();
    drawFTop();
    drawFBars();
    return;
  }
  if (d.bs !== undefined) {
    // Lista de bases: muda so a base, sem sair do tipo
    fShowHide(d.bn, d.bs === "1");
    drawFBases(F.items.get(F.sel));
    drawFList();
    drawFTop();
    drawFBars();
    return;
  }
  if (d.bn !== undefined) {
    F.sel = d.bn;
    fRedraw();
    $("#fed").scrollTop = 0;
    return;
  }
  if (d.fa === "up") {
    F.sel = F.items.get(F.sel).grp;
    fRedraw();
    return;
  }
  if (d.show !== undefined) fShowHide(F.sel, d.show === "1");
  else if (d.tier !== undefined) fSetOv((ov) => ((ov.tier = d.tier), delete ov.style));
  else if (d.beam !== undefined) fSetStyle("effect", d.beam ? { color: d.beam, temp: false } : null);
  else if (d.shape !== undefined) {
    const s = fEff(F.items.get(F.sel)).style;
    fSetStyle("icon", { size: s.icon ? s.icon.size : 1, color: s.icon ? s.icon.color : "White", shape: d.shape });
  } else if (d.fa === "reset") fSetOv((ov) => Object.keys(ov).forEach((k) => delete ov[k]));
  else return;
  fRedraw();
});
// Arrastar e escolher cor: atualiza a previa na hora; o resto da tela quando soltar
$("#fed").addEventListener("input", (ev) => {
  const t = ev.target;
  const it = F.items.get(F.sel);
  if (!it) return;
  if (t.id === "fbq") {
    F.bq = t.value;
    return drawFBases(it);
  }
  if (t.dataset.blv !== undefined) return void (F.blv[t.dataset.blv] = t.value);
  if (t.id === "fbelow") {
    const v = Math.round(+t.value);
    return fSetOv((ov) => (v >= 2 && v <= 100 ? (ov.below = v) : delete ov.below)), drawFTop();
  }
  if (t.dataset.col) fSetStyle(t.dataset.col, fFromHex(t.value));
  else if (t.id === "ffont") {
    fSetStyle("font", +t.value);
    $("#ffontv").textContent = t.value;
  } else if (t.id === "fvol") {
    const s = fEff(it).style;
    if (s.sound) fSetStyle("sound", { id: s.sound.id, vol: +t.value });
  } else return;
  drawPreview(it);
  drawFTop();
});
// Enter no nivel do grupo = Esconder
$("#fed").addEventListener("keydown", (ev) => {
  const t = ev.target;
  if (ev.key !== "Enter" || !t.dataset || t.dataset.blv === undefined) return;
  ev.preventDefault();
  const b = document.querySelector(`[data-bsa="${t.dataset.blv}"][data-bv="low"]`);
  if (b) b.click();
});
$("#fed").addEventListener("change", (ev) => {
  const t = ev.target;
  const it = F.items.get(F.sel);
  if (!it) return;
  if (t.id === "fbhl") {
    F.bhl = t.checked;
    return drawFBases(it);
  }
  if (t.id === "fbq") return;
  const s = fEff(it).style;
  if (t.id === "fisize") fSetStyle("icon", +t.value < 0 ? null : { size: +t.value, color: s.icon ? s.icon.color : "White", shape: s.icon ? s.icon.shape : "Circle" });
  else if (t.id === "ficol") fSetStyle("icon", { size: s.icon ? s.icon.size : 1, color: t.value, shape: s.icon ? s.icon.shape : "Circle" });
  else if (t.id === "fsnd") fSetStyle("sound", +t.value ? { id: +t.value, vol: s.sound ? s.sound.vol : 300 } : null);
  else if (!t.dataset.col && t.id !== "ffont" && t.id !== "fvol") return;
  fRedraw();
});

// Ctrl+C no jogo com o mouse num item: abre a aba com o item escolhido e o nome na busca
function fPick(r) {
  F.waiting = null;
  F.msg = "";
  const it = fFind(r);
  if (it) {
    F.cat = it.cat;
    F.q = fShown(it);
    F.sel = it.name;
  } else {
    F.cat = "all";
    F.q = r.base || r.name || "";
    F.sel = "";
    F.msg = ["Esse item não tem ajuste próprio nesta aba.", "This item has no setting of its own in this tab."];
  }
}
window.wiki.onFilterItem((r) => {
  if (!r || typeof r !== "object") return;
  F.waiting = r;
  if (tab !== "filtro") return setTab("filtro"); // openFilter escolhe o item quando o filtro carregar
  if (F.data && !F.loading) {
    fPick(r);
    drawFilter();
  }
});
$("#fcopy").addEventListener("change", async (ev) => {
  try {
    F.copy = await window.wiki.filterCopy(ev.target.checked);
  } catch {}
  drawFTop();
});
window.wiki.info().then((i) => (F.copy = i.filterCopy !== false)).catch(() => {});

// Item copiado -> item da lista: equipamento pela raridade e tipo, waystone pelo tier, o resto pelo nome
function fFind(r) {
  if (r.way) return F.items.get("@way:" + r.way) || null;
  if (r.gear && FRAR[r.rarity]) {
    // A base pelo nome (o item magico traz prefixo e sufixo em volta da base): fica a mais longa que cabe
    const grp = `@gear:${r.rarity}:${r.gear}`;
    const txt = ` ${norm(r.base || "")} `;
    let best = null;
    for (const x of F.items.values()) {
      if (!x.sub || x.grp !== grp) continue;
      const hit = [x.a, x.b].filter((n) => n && txt.includes(` ${n} `)).sort((p, q) => q.length - p.length)[0];
      if (hit && (!best || hit.length > best[1])) best = [x, hit.length];
    }
    return best ? best[0] : F.items.get(grp) || null;
  }
  for (const w of [r.name, r.base].filter(Boolean).map(norm)) {
    const it = [...F.items.values()].find((x) => !x.group && (x.a === w || x.b === w));
    if (it) return it;
  }
  return null;
}

// Voltar para o app (atalho ou clique): confere se o jogo trocou de filtro ou baixou um novo
let fChecking = false;
async function fRecheck() {
  if (tab !== "filtro" || F.loading || !F.data || fChecking) return;
  fChecking = true;
  try {
    await openFilter();
  } finally {
    fChecking = false;
  }
}
window.wiki.onShown(fRecheck);
window.addEventListener("focus", fRecheck);

// Traz os ajustes salvos de outro filtro (os copiados valem por cima dos deste); so grava ao salvar
async function fCopyFrom(id) {
  const from = F.list.find((f) => f.id === id);
  if (!from || !F.data) return;
  try {
    const ov = await window.wiki.filterOverrides(id);
    const n = Object.keys(ov).length;
    F.ov = { ...F.ov, ...ov };
    F.dirty = true;
    F.msg = [`Copiados ${n} ajustes de ${from.name}. Clique em Salvar no jogo para gravar neste filtro.`, `Copied ${n} changes from ${from.name}. Click Save to game to write them to this filter.`];
  } catch (e) {
    F.msg = [e.message, e.message];
  }
  fRedraw();
}

// "Entendi" no aviso de filtro novo
$("#faviso").addEventListener("click", (ev) => {
  if (!ev.target.closest("[data-fa=aviso]")) return;
  F.aviso = "";
  drawFTop();
});
