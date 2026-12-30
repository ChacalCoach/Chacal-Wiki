"use strict";
// Aba Regex: a pessoa marca o que quer e o app monta a menor busca que o jogo entende.

const RX = {
  kind: "waystones", ready: false, saved: [], lang: null, text: "", seq: 0, timer: 0,
  data: {}, // kind|tipo -> resposta do motor
  type: "Rings", cats: [], q: "",
  specs: {}, // kind|tipo -> o que esta marcado
  editing: null, // regex salva que esta aberta
};
const RX_KINDS = [["waystones", "Waystones", "Waystones"], ["vendor", "Vendedor", "Vendor"], ["tablets", "Tablets", "Tablets"], ["relics", "Relíquias", "Relics"], ["items", "Itens", "Items"]];
const rxKey = (kind = RX.kind, type = RX.type) => kind + "|" + (kind === "items" ? type : "");
const rxNew = () => ({ mode: "any", want: {}, avoid: [], num: {}, rarity: [], classes: [], bases: [], corrupted: 0, delirious: 0, round: false, onlyType: false, custom: "" });
const rxSpec = () => (RX.specs[rxKey()] = RX.specs[rxKey()] || rxNew());
const rxSay = (text) => ($("#rmsg").textContent = text || "");

// Numeros de cada aba: [chave, pt, en, "min" | "ambos"]
const RX_NUM = {
  waystones: [["tier", "Tier", "Tier", "ambos"], ["rarity", "Raridade de itens", "Item rarity", "min"], ["pack", "Tamanho dos grupos", "Pack size", "min"], ["monster", "Raridade de monstros", "Monster rarity", "min"], ["effect", "Efetividade de monstros", "Monster effectiveness", "min"], ["drop", "Chance de waystone", "Waystone drop chance", "min"], ["revives", "Portais (revives)", "Revives", "ambos"]],
  tablets: [["uses", "Usos restantes", "Uses remaining", "min"]],
  vendor: [["ilvl", "Nível do item", "Item level", "ambos"], ["clvl", "Nível do personagem", "Character level", "ambos"]],
  items: [["ilvl", "Nível do item", "Item level", "ambos"]],
  relics: [],
};
const RX_RAR = [["normal", "Normal", "Normal"], ["magic", "Mágico", "Magic"], ["rare", "Raro", "Rare"]];

const rxChip = (on, attrs, text) => `<button class="${on ? "on" : ""}" aria-pressed="${!!on}" ${attrs}>${esc(text)}</button>`;
const rxNums = (spec) =>
  RX_NUM[RX.kind].map(([k, pt, en, how]) => {
    const v = spec.num[k] || {};
    const field = (side, label) => `<input type="number" min="0" max="999" data-rn="${k}" data-side="${side}" value="${v[side] ?? ""}" aria-label="${esc(L(pt, en) + " " + label)}">`;
    return `<div class="rn"><span>${esc(L(pt, en))}</span>${how === "min" ? `<em>${L("mín.", "min")}</em>${field("min", L("mín.", "min"))}` : `${field("min", L("mín.", "min"))}<em>${L("até", "to")}</em>${field("max", L("máx.", "max"))}`}</div>`;
  }).join("");
const rxRarities = (spec) => `<h3>${L("Raridade", "Rarity")}</h3><div class="rck">${RX_RAR.filter(([k]) => RX.kind !== "relics" || k === "magic").map(([k, pt, en]) => rxChip(spec.rarity.includes(k), `data-rr="${k}"`, L(pt, en))).join("")}</div>`;
const rxState = (spec) =>
  `<h3>${L("Estado", "State")}</h3><div class="rck">${rxChip(spec.corrupted === 1, 'data-rs="corrupted" data-v2="1"', L("Corrompido", "Corrupted"))}${rxChip(spec.corrupted === -1, 'data-rs="corrupted" data-v2="-1"', L("Não corrompido", "Not corrupted"))}${
    RX.kind === "waystones" ? rxChip(spec.delirious === 1, 'data-rs="delirious" data-v2="1"', L("Delirante", "Delirious")) + rxChip(spec.delirious === -1, 'data-rs="delirious" data-v2="-1"', L("Sem delírio", "Not delirious")) : ""
  }</div>`;

function rxModes(spec) {
  const list = [["any", L("qualquer um", "any")], ["all", L("todos", "all")]];
  if (RX.kind === "items" || RX.kind === "relics") list.push(["both", L("1 prefixo + 1 sufixo", "1 prefix + 1 suffix")]);
  return `<span class="tp">${L("Dos que quero:", "Of the wanted:")}</span><span class="yn">${list.map(([k, t]) => `<button class="${spec.mode === k ? "sim" : ""}" aria-pressed="${spec.mode === k}" data-rmode="${k}">${esc(t)}</button>`).join("")}</span>`;
}

const rxFold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const RX_GEN = [["Prefixos", "Prefixes", 1], ["Sufixos", "Suffixes", 2], ["Outros", "Others", 0]];
function rxRows(data, spec) {
  const words = rxFold(RX.q).split(/\s+/).filter(Boolean);
  // Com tipo de tablet ou reliquia marcado, so os mods que ele pode ter
  const only = data.bases.filter((b) => spec.bases.includes(b.en)).map((b) => b.id);
  const chosen = (u) => u.id in spec.want || spec.avoid.includes(u.id);
  const units = data.units.filter((u) => (chosen(u) || !only.length || u.files.some((f) => only.includes(f))) && words.every((w) => rxFold(u.en + " " + u.pt).includes(w)));
  if (!units.length) return `<p class="rvazio">${L("Nenhum mod com esse nome.", "No mod with that name.")}</p>`;
  const row = (u) => {
    const want = u.id in spec.want, no = spec.avoid.includes(u.id);
    const min = want && u.max ? `<input class="rmin" type="number" min="0" max="9999" data-rmin="${esc(u.id)}" value="${spec.want[u.id] || ""}" placeholder="${L("mín.", "min")}" title="${esc(L(`Valor mínimo (vai de ${u.min} a ${u.max})`, `Minimum value (goes from ${u.min} to ${u.max})`))}" aria-label="${L("Valor mínimo", "Minimum value")}">` : "";
    const range = u.max ? ` (${u.min}–${u.max})` : "";
    return `<div class="rm ${want ? "quer" : no ? "nao" : ""}"><div title="${esc(L(u.pt, u.en) + range)}"><b>${esc(L(u.pt, u.en))}</b><small>${esc(L(u.en, u.pt))}</small></div>${min}<span class="yn"><button class="${want ? "sim" : ""}" aria-pressed="${want}" data-rw="${esc(u.id)}">✓ ${L("Quero", "Want")}</button><button class="${no ? "nn" : ""}" aria-pressed="${no}" data-ra="${esc(u.id)}">✕ ${L("Não quero", "Avoid")}</button></span></div>`;
  };
  // Marcados primeiro, para nao sumirem da vista
  const top = words.length ? [] : units.filter(chosen);
  const rest = units.filter((u) => !top.includes(u));
  return (top.length ? `<h4>${L("Marcados", "Picked")}</h4>` + top.map(row).join("") : "") +
    RX_GEN.map(([pt, en, gen]) => {
      const list = rest.filter((u) => u.gen === gen);
      return list.length ? `<h4>${L(pt, en)}</h4>` + list.map(row).join("") : "";
    }).join("");
}

function rxDrawLists(data, spec) {
  const bases = data.bases.length ? `<h3>${L("Tipo", "Type")}</h3><div class="rck">${data.bases.map((b) => rxChip(spec.bases.includes(b.en), `data-rb="${esc(b.en)}"`, L(b.pt, b.en))).join("")}</div>` : "";
  const type = RX.kind === "items" ? `<h3>${L("Item", "Item")}</h3><div class="rmh"><select id="rtype" aria-label="${L("Tipo de item", "Item type")}">${rxTypes()}</select></div><div class="rck">${rxChip(spec.onlyType, 'data-ronly="1"', L("Só este tipo de item", "Only this item type"))}</div>` : "";
  const nums = RX_NUM[RX.kind].length ? `<h3>${L("Números", "Numbers")}</h3>${rxNums(spec)}` : "";
  return `<div class="rcols"><div class="rp">${type}${bases}${nums}${RX.kind === "relics" ? "" : rxRarities(spec)}${RX.kind === "relics" ? "" : rxState(spec)}</div>
<div class="rp rmain"><div class="rmh"><input id="rq" value="${esc(RX.q)}" placeholder="${L("Buscar mod (português ou inglês)…", "Search mod (English or Portuguese)…")}" aria-label="${L("Buscar mod", "Search mod")}" autocomplete="off" spellcheck="false">${rxModes(spec)}</div><div class="rlist" id="rlist">${rxRows(data, spec)}</div></div></div>`;
}
function rxTypes() {
  const groups = [...new Set(RX.cats.map((c) => c.group))];
  return groups.map((g) => `<optgroup label="${esc(groupName(g))}">${RX.cats.filter((c) => c.group === g).map((c) => `<option value="${esc(c.id)}"${c.id === RX.type ? " selected" : ""}>${esc(L(c.pt, c.en))}</option>`).join("")}</optgroup>`).join("");
}

function rxDrawVendor(data, spec) {
  const chips = (title, group) => {
    const list = data.units.filter((u) => u.group === group && u.id !== "move");
    return `<h3>${title}</h3><div class="rck">${list.map((u) => rxChip(u.id in spec.want, `data-rw="${u.id}"`, L(u.pt, u.en))).join("")}</div>`;
  };
  const move = `<h3>${L("Velocidade de movimento", "Movement speed")}</h3><div class="rck">${data.speeds.map((v) => rxChip(spec.want.move === v, `data-rmove="${v}"`, v + "%+")).join("")}</div>`;
  const groups = [...new Set(data.classes.map((c) => c.group))];
  const cls = (list) => list.map((g) => `<h3>${esc(groupName(g))}</h3><div class="rck">${data.classes.filter((c) => c.group === g).map((c) => rxChip(spec.classes.includes(c.id), `data-rc="${c.id}"`, L(c.pt, c.en))).join("")}</div>`).join("");
  const armour = groups.filter((g) => ["Elmos", "Peitorais", "Luvas", "Botas"].includes(g));
  const single = `<h3>${L("Armadura", "Armour")}</h3><div class="rck">${data.classes.filter((c) => armour.includes(c.group)).map((c) => rxChip(spec.classes.includes(c.id), `data-rc="${c.id}"`, L(c.pt, c.en))).join("")}</div>`;
  return `<div class="vg"><div class="rp"><div class="rck">${rxModes(spec)}</div>${move}${chips(L("Resistências", "Resistances"), "res")}${chips(L("Propriedades", "Properties"), "prop")}${chips(L("Velocidade", "Speed"), "speed")}${rxRarities(spec)}<h3>${L("Nível", "Level")}</h3>${rxNums(spec)}</div>
<div class="rp">${chips(L("Atributos", "Attributes"), "stat")}${chips(L("Dano", "Damage"), "dmg")}${chips(L("+ Nível de habilidades", "+ Skill levels"), "lvl")}</div>
<div class="rp">${cls(["Acessórios"])}${single}${cls(groups.filter((g) => !armour.includes(g) && g !== "Acessórios"))}</div></div>`;
}

const rxKindName = (k) => L(...RX_KINDS.find((x) => x[0] === k).slice(1));
function rxDrawSaved() {
  if (!RX.saved.length) return `<div class="rp"><p class="rvazio">${L("Nenhuma regex salva ainda. Monte uma busca e clique em ★ Salvar.", "No saved regex yet. Build a search and click ★ Save.")}</p></div>`;
  return `<div class="rp rmain"><div class="rlist">${RX.saved.map((s) => `<div class="rm"><div><b>${esc(s.name)} <small class="tp">${esc(rxKindName(s.kind))}</small></b><code>${esc(s.text)}</code></div><span class="rac"><button data-rsf="${s.id}">${L("Buscar no jogo", "Search in game")}</button><button data-rsc="${s.id}">${L("Copiar", "Copy")}</button><button data-rse="${s.id}">${L("Editar", "Edit")}</button><button data-rsx="${s.id}" aria-label="${L("Remover", "Remove")}">×</button></span></div>`).join("")}</div><p class="rvazio">${L("Dica: na engrenagem, em Comandos do jogo, dá para pôr uma tecla em cada busca salva.", "Tip: in the gear, under Game commands, you can set a key for each saved search.")}</p></div>`;
}

function rxDrawTop() {
  $("#rsub").innerHTML = RX_KINDS.map(([k, pt, en]) => `<button class="${RX.kind === k ? "on" : ""}" aria-pressed="${RX.kind === k}" data-rk="${k}">${L(pt, en)}</button>`).join("") + `<span class="sp"></span><button class="${RX.kind === "saved" ? "on" : "rsv"}" aria-pressed="${RX.kind === "saved"}" data-rk="saved">★ ${L("Salvas", "Saved")} (${RX.saved.length})</button>`;
  document.querySelector("#tabregex .rbar").hidden = RX.kind === "saved";
  $("#rmarket").hidden = RX.kind !== "waystones";
  $("#rsave").textContent = RX.editing ? L("★ Atualizar", "★ Update") : L("★ Salvar", "★ Save");
  const l = RX.lang;
  if (l) {
    const name = (x) => (x === "pt" ? L("português", "Portuguese") : L("inglês", "English"));
    $("#rlang").innerHTML = [["", `${name(l.auto)} (${l.known ? L("detectado", "detected") : L("padrão", "default")})`], ["en", name("en")], ["pt", name("pt")]].map(([v, t]) => `<option value="${v}"${v === l.chosen ? " selected" : ""}>${esc(t)}</option>`).join("");
  }
}

// keep: mantem a rolagem e o campo em que a pessoa esta
function rxDraw() {
  rxDrawTop();
  const body = $("#rbody");
  if (RX.kind === "saved") {
    body.innerHTML = rxDrawSaved();
    return;
  }
  const spec = rxSpec();
  $("#rround").checked = spec.round;
  if (document.activeElement !== $("#rcustom")) $("#rcustom").value = spec.custom;
  const data = RX.data[rxKey()];
  if (!data) return void (body.innerHTML = `<p class="rvazio">${L("Carregando…", "Loading…")}</p>`);
  const scroll = [...body.querySelectorAll(".rp,.rlist")].map((e) => e.scrollTop);
  // O mod marcado sobe para "Marcados": segura a lista no lugar em que a pessoa estava olhando
  const list = $("#rlist"), top = list && list.getBoundingClientRect().top;
  const idOf = (row) => row.querySelector("[data-rw]").dataset.rw;
  const mark = list && list.scrollTop > 0 ? [...list.querySelectorAll(".rm:not(.quer):not(.nao)")].filter((r) => r.getBoundingClientRect().bottom > top).slice(0, 3).map((r) => [idOf(r), r.getBoundingClientRect().top]) : [];
  body.innerHTML = RX.kind === "vendor" ? rxDrawVendor(data, spec) : rxDrawLists(data, spec);
  if (body.dataset.key === rxKey()) [...body.querySelectorAll(".rp,.rlist")].forEach((e, i) => (e.scrollTop = scroll[i] || 0));
  if (body.dataset.key === rxKey() && mark.length) {
    const rows = [...body.querySelectorAll("#rlist .rm:not(.quer):not(.nao)")];
    for (const [id, y] of mark) {
      const row = rows.find((r) => idOf(r) === id);
      if (!row) continue;
      $("#rlist").scrollTop += row.getBoundingClientRect().top - y;
      break;
    }
  }
  body.dataset.key = rxKey();
}

async function rxLoad() {
  const { kind, type } = RX;
  if (kind === "saved") return rxDraw();
  rxDraw();
  try {
    const r = await window.wiki.regexInfo(kind, kind === "items" ? type : "");
    RX.data[rxKey(kind, type)] = r;
    RX.lang = r.lang;
    RX.saved = r.saved;
    rxDraw();
    rxBuild();
  } catch (e) {
    $("#rbody").innerHTML = `<p class="rvazio">${esc(e.message)}</p>`;
  }
}

async function openRegex() {
  if (!RX.cats.length) RX.cats = (await window.wiki.modCats().catch(() => [])).filter((c) => !["Waystones", "Tábuas", "Relíquias"].includes(c.group));
  rxLoad();
}

const RX_MISS = { avoid: ["o que você não quer", "what you want to avoid"], want: ["os mods que você quer", "the mods you want"], bases: ["o tipo", "the type"] };
function rxShow(r) {
  RX.text = r ? r.text : "";
  const el = $("#rtx");
  el.classList.toggle("vazio", !RX.text);
  el.textContent = RX.text || L("Marque o que você procura: a busca aparece aqui.", "Pick what you are looking for: the search shows up here.");
  const n = RX.text.length, max = 250;
  $("#rlen").innerHTML = `<b>${n}</b> / ${max}`;
  $("#rlen").classList.toggle("cheio", n > max);
  document.querySelector(".rme").classList.toggle("cheio", n > max);
  $("#rmeter").style.width = Math.min(100, (n / max) * 100) + "%";
  for (const id of ["#rfind", "#rcopy", "#rsave"]) $(id).disabled = !n || (id === "#rfind" && n > max);
  if (n > max) return rxSay(L("Passou do que cabe na busca do jogo (250). Tire algum mod ou marque “Arredondar para 10”.", "Longer than the game search allows (250). Remove a mod or tick “Round to 10”."));
  const miss = (r && r.missing) || [];
  const mins = miss.filter((m) => m.startsWith("min:")).length;
  const rest = miss.filter((m) => !m.startsWith("min:")).map((m) => (RX_MISS[m] ? L(...RX_MISS[m]) : (RX_NUM[RX.kind] || []).filter((x) => x[0] === m).map((x) => L(x[1], x[2]))[0] || m));
  if (rest.length) return rxSay(L("Não consegui montar uma busca segura para: ", "Could not build a safe search for: ") + rest.join(", ") + ".");
  if (mins) return rxSay(L("Um dos valores mínimos não dá para exigir com segurança: a busca acha esse mod com qualquer valor.", "One of the minimum values cannot be required safely: the search finds that mod with any value."));
  rxSay("");
}
function rxBuild() {
  clearTimeout(RX.timer);
  RX.timer = setTimeout(async () => {
    const seq = ++RX.seq;
    const { kind, type } = RX;
    if (kind === "saved") return;
    try {
      const r = await window.wiki.regexBuild(kind, kind === "items" ? type : "", rxSpec());
      if (seq === RX.seq && kind === RX.kind) rxShow(r);
    } catch (e) {
      if (seq === RX.seq) rxSay(e.message);
    }
  }, 90);
}

const rxToggle = (list, v) => (list.includes(v) ? list.splice(list.indexOf(v), 1) : list.push(v));
const rxFlash = (el, text) => {
  const old = el.textContent;
  el.textContent = text;
  setTimeout(() => (el.textContent = old), 1500);
};
async function rxFind(text, say = rxSay) {
  try {
    const r = await window.wiki.regexFind(text);
    if (r === "nogame") {
      await window.wiki.copy(text);
      say(L("O jogo não está aberto. Copiei a busca: é só colar com Ctrl+V.", "The game is not open. The search was copied: just paste it with Ctrl+V."));
    }
  } catch (e) {
    say(e.message);
  }
}

$("#tabregex").addEventListener("click", async (ev) => {
  const t = (s) => ev.target.closest(s);
  let x;
  if ((x = t("[data-rk]"))) {
    RX.kind = x.dataset.rk;
    RX.q = "";
    RX.editing = null;
    rxShow(null);
    return rxLoad();
  }
  if ((x = t("[data-rsf]"))) return rxFind(await window.wiki.regexSaved("text", x.dataset.rsf), (m) => rxFlash(x, m.includes("Ctrl+V") ? L("Copiado", "Copied") : m));
  if ((x = t("[data-rsc]"))) {
    await window.wiki.copy(await window.wiki.regexSaved("text", x.dataset.rsc));
    return rxFlash(x, L("Copiado!", "Copied!"));
  }
  if ((x = t("[data-rse]"))) {
    const s = RX.saved.find((r) => r.id === x.dataset.rse);
    RX.kind = s.kind;
    if (s.type) RX.type = s.type;
    RX.specs[rxKey()] = { ...rxNew(), ...JSON.parse(JSON.stringify(s.spec)) };
    RX.editing = { id: s.id, name: s.name };
    RX.q = "";
    return rxLoad();
  }
  if ((x = t("[data-rsx]"))) {
    // Dois cliques para remover: o primeiro so pergunta
    if (x.dataset.sure) {
      RX.saved = (await window.wiki.regexSaved("remove", x.dataset.rsx)).list;
      return rxDraw();
    }
    x.dataset.sure = "1";
    x.textContent = L("Remover?", "Remove?");
    return void setTimeout(() => x.isConnected && ((x.textContent = "×"), delete x.dataset.sure), 2500);
  }
  if (RX.kind === "saved") return;
  const spec = rxSpec();
  if ((x = t("[data-rw]"))) {
    const id = x.dataset.rw;
    if (id in spec.want) delete spec.want[id];
    else spec.want[id] = 0;
    spec.avoid = spec.avoid.filter((a) => a !== id);
  } else if ((x = t("[data-ra]"))) {
    delete spec.want[x.dataset.ra];
    rxToggle(spec.avoid, x.dataset.ra);
  } else if ((x = t("[data-rmove]"))) {
    if (spec.want.move === +x.dataset.rmove) delete spec.want.move;
    else spec.want.move = +x.dataset.rmove;
  } else if ((x = t("[data-rr]"))) rxToggle(spec.rarity, x.dataset.rr);
  else if ((x = t("[data-rc]"))) rxToggle(spec.classes, x.dataset.rc);
  else if ((x = t("[data-rb]"))) rxToggle(spec.bases, x.dataset.rb);
  else if ((x = t("[data-rs]"))) spec[x.dataset.rs] = spec[x.dataset.rs] === +x.dataset.v2 ? 0 : +x.dataset.v2;
  else if ((x = t("[data-ronly]"))) spec.onlyType = !spec.onlyType;
  else if ((x = t("[data-rmode]"))) spec.mode = x.dataset.rmode;
  else return;
  rxDraw();
  rxBuild();
});
$("#tabregex").addEventListener("input", (ev) => {
  const e = ev.target;
  if (e.id === "rq") {
    RX.q = e.value;
    $("#rlist").innerHTML = rxRows(RX.data[rxKey()], rxSpec());
    $("#rlist").scrollTop = 0;
    return;
  }
  const spec = rxSpec();
  if (e.dataset.rn) {
    const v = (spec.num[e.dataset.rn] = spec.num[e.dataset.rn] || { min: null, max: null });
    v[e.dataset.side] = e.value === "" ? null : +e.value;
  } else if (e.dataset.rmin) spec.want[e.dataset.rmin] = +e.value || 0;
  else if (e.id === "rcustom") spec.custom = e.value;
  else if (e.id === "rround") spec.round = e.checked;
  else return;
  rxBuild();
});
$("#tabregex").addEventListener("change", async (ev) => {
  if (ev.target.id === "rtype") {
    RX.type = ev.target.value;
    RX.q = "";
    RX.editing = null;
    rxLoad();
  } else if (ev.target.id === "rlang") {
    RX.lang = await window.wiki.regexLang(ev.target.value);
    rxDrawTop();
    rxBuild();
  }
});
$("#rfind").addEventListener("click", () => rxFind(RX.text));
$("#rcopy").addEventListener("click", async () => {
  await window.wiki.copy(RX.text);
  rxFlash($("#rcopy"), L("Copiado!", "Copied!"));
});
// Waystones: em vez de fazer o mapa, comprar um pronto com os mesmos filtros
$("#rmarket").addEventListener("click", async () => {
  const b = $("#rmarket"), spec = rxSpec(), { units } = RX.data[rxKey()] || { units: [] };
  b.disabled = true;
  rxSay(L("Montando a busca no trade…", "Building the trade search…"));
  try {
    const r = await window.wiki.regexMarket(spec);
    rxSay("");
    if (tab !== "regex") return; // a pessoa ja foi para outra aba
    const out = r.missing.map((id) => (id === "delirious" ? L("Delirante", "Delirious") : (units.find((u) => u.id === id) || { pt: id, en: id })[lang]));
    if (spec.rarity.length > 1) out.push(L("mais de uma raridade", "more than one rarity"));
    if (spec.custom.trim()) out.push(L("texto próprio", "custom text"));
    await openSearch(r.url, RX.editing ? RX.editing.name : "Waystones");
    if (out.length) $("#mkmsg").textContent = L("Ficou fora da busca (o trade não tem): ", "Left out (not available on the trade): ") + out.join("; ");
  } catch (e) {
    rxSay(e.message);
  } finally {
    b.disabled = false;
  }
});
$("#rclear").addEventListener("click", () => {
  RX.specs[rxKey()] = rxNew();
  RX.editing = null;
  $("#rcustom").value = "";
  rxDraw();
  rxBuild();
});
$("#rsave").addEventListener("click", () => {
  $("#rsn").value = RX.editing ? RX.editing.name : "";
  $("#rsok").textContent = RX.editing ? L("Atualizar", "Update") : L("Salvar", "Save");
  $("#rsnew").hidden = !RX.editing;
  $("#rsderr").textContent = "";
  $("#rsd").showModal();
  $("#rsn").focus();
});
$("#rsd form").addEventListener("submit", async (ev) => {
  const how = ev.submitter ? ev.submitter.value : "ok";
  if (!how) return;
  ev.preventDefault();
  try {
    const r = await window.wiki.regexSaved("save", { id: how === "new" || !RX.editing ? "" : RX.editing.id, name: $("#rsn").value, kind: RX.kind, type: RX.kind === "items" ? RX.type : "", spec: rxSpec() });
    RX.saved = r.list;
    RX.editing = { id: r.id, name: r.list.find((s) => s.id === r.id).name };
    $("#rsd").close();
    rxDrawTop();
    rxSay(L("Salva! Ela fica em ★ Salvas, e dá para pôr uma tecla nela pela engrenagem.", "Saved! It is under ★ Saved, and you can set a key for it in the gear."));
  } catch (e) {
    $("#rsderr").textContent = e.message;
  }
});
// Troca de idioma do app: redesenha se a aba estiver aberta
const redrawRegex = () => {
  if (!$("#tabregex").hidden) {
    rxDraw();
    rxBuild();
  }
};
