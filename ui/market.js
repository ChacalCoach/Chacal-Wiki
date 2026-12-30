"use strict";
// Aba Market: o site oficial do trade (o app mostra o site por cima da area #mkview).
// Usa $, L, tab (app.js / mods.js).

function mkRect() {
  const r = $("#mkview").getBoundingClientRect();
  return { x: r.left + 1, y: r.top + 1, width: r.width - 2, height: r.height - 2 };
}
function drawMk(s) {
  if (!s) return;
  $("#mkzoom").textContent = Math.round(s.zoom * 100) + "%";
  $("#mkback").disabled = !s.canBack;
  // A lista marca a busca salva que esta aberta
  const cur = s.url ? s.url.replace(/^https:\/\/br\./, "https://www.").split(/[?#]/)[0] : "";
  if (cur !== MS.current) {
    MS.current = cur;
    drawSaved();
  }
  $("#mkfwd").disabled = !s.canForward;
}
async function mk(action, arg) {
  try {
    drawMk(await window.wiki.market(action, arg));
    // Mostrar a aba de novo nao apaga o aviso (ex.: "Busca salva.")
    if (action !== "show") $("#mkmsg").textContent = "";
  } catch (e) {
    $("#mkmsg").textContent = e.message;
  }
}
// Busca que veio de outra aba: nao tem ligacao com a salva que estava aberta
async function openSearch(url, hint) {
  MS.hint = hint;
  setTab("market");
  $("#mkmsg").classList.remove("ok");
  await mk("go", url);
  MS.open = "";
  drawSaved();
}
// Mostra o site so com a aba aberta e sem caixa (engrenagem, doacao) por cima
function marketShow() {
  if (tab === "market" && !document.querySelector("dialog[open]")) mk("show", mkRect());
}
function marketHide() {
  window.wiki.market("hide").catch(() => {});
}
new ResizeObserver(() => tab === "market" && marketShow()).observe($("#mkview"));
const openDialog = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function () {
  openDialog.call(this);
  if (tab === "market") marketHide();
};
document.addEventListener("close", () => setTimeout(marketShow, 0), true);

$("#mkback").addEventListener("click", () => mk("back"));
$("#mkfwd").addEventListener("click", () => mk("forward"));
$("#mkrel").addEventListener("click", () => mk("reload"));
$("#mkhome").addEventListener("click", () => {
  MS.open = "";
  mk("home");
});
$("#mkzm").addEventListener("click", () => mk("zoom", -1));
$("#mkzp").addEventListener("click", () => mk("zoom", 1));
$("#mkext").addEventListener("click", () => mk("open"));
// ---------- Buscas salvas ----------
// hint: nome sugerido ao salvar; open: a salva que a pessoa abriu (o endereco muda quando ela mexe nos filtros)
const MS = { list: [], current: "", hint: "", open: "" };
function drawSaved() {
  const sel = $("#mksaved");
  const pick = MS.list.find((s) => s.url === MS.current);
  if (pick) MS.open = pick.url;
  const open = MS.list.find((s) => s.url === MS.open);
  const changed = !pick && open && /\/poe2\/[^/]+\/[^/]+/.test(MS.current);
  sel.innerHTML = `<option value="">${MS.list.length ? L(`Buscas salvas (${MS.list.length})`, `Saved searches (${MS.list.length})`) : L("Nenhuma busca salva", "No saved searches")}</option>` +
    MS.list.map((s) => `<option value="${esc(s.url)}"${(pick || (changed && open)) === s ? " selected" : ""}>${esc(s.name)}${changed && open === s ? L(" (alterada)", " (changed)") : ""}</option>`).join("");
  $("#mkupd").hidden = !changed;
  if (changed) $("#mkupd").title = L(`Guarda os filtros de agora em "${open.name}", no lugar dos antigos`, `Saves the current filters in "${open.name}", replacing the old ones`);
  $("#mksave").textContent = pick ? L("★ Salva", "★ Saved") : L("☆ Salvar busca", "☆ Save search");
  $("#mksave").title = pick ? L("Esta busca já está salva: clique para mudar o nome", "This search is saved: click to rename it") : L("Salva a busca aberta (com os mods e filtros) para usar depois", "Saves the open search (with its mods and filters) to use later");
}
// Aviso de sucesso em verde (o vermelho fica para erros)
function okMsg(t) {
  $("#mkmsg").textContent = t;
  $("#mkmsg").classList.add("ok");
}
async function savedDo(action, arg) {
  $("#mkmsg").classList.remove("ok");
  try {
    Object.assign(MS, await window.wiki.searches(action, arg));
    drawSaved();
    return true;
  } catch (e) {
    $("#mkmsg").textContent = e.message;
    return false;
  }
}
$("#mksave").addEventListener("click", async () => {
  let s;
  try {
    s = await window.wiki.searches("suggest");
  } catch (e) {
    $("#mkmsg").textContent = e.message;
    return;
  }
  $("#mksn").value = s.name || MS.hint || "";
  $("#mksderr").textContent = "";
  $("#mksd").showModal();
  $("#mksn").select();
});
$("#mksd").addEventListener("close", async () => {
  if ($("#mksd").returnValue !== "ok") return;
  if (!$("#mksn").value.trim()) return;
  if (await savedDo("save", $("#mksn").value)) okMsg(L("Busca salva.", "Search saved."));
});
$("#mksok").addEventListener("click", (ev) => {
  if ($("#mksn").value.trim()) return;
  ev.preventDefault();
  $("#mksderr").textContent = L("Dê um nome para a busca.", "Give the search a name.");
});
$("#mksn").addEventListener("input", () => ($("#mksderr").textContent = ""));
$("#mksaved").addEventListener("change", () => {
  const url = $("#mksaved").value;
  if (url) mk("go", url);
});
$("#mkupd").addEventListener("click", async () => {
  const s = MS.list.find((x) => x.url === MS.open);
  if (s && (await savedDo("update", s.url))) okMsg(L(`"${s.name}" atualizada.`, `"${s.name}" updated.`));
});
$("#mkdel").addEventListener("click", async () => {
  const url = $("#mksaved").value;
  const s = MS.list.find((x) => x.url === url);
  if (!s) {
    $("#mkmsg").textContent = L("Escolha na lista a busca salva que quer remover.", "Pick in the list the saved search you want to remove.");
    return;
  }
  if (!confirm(L(`Remover a busca salva "${s.name}"?`, `Remove the saved search "${s.name}"?`))) return;
  if (await savedDo("remove", url)) okMsg(L("Busca removida.", "Search removed."));
});
savedDo("list");

// Os botoes de voltar/avancar acompanham a navegacao do site
setInterval(() => {
  if (tab === "market" && !document.hidden) window.wiki.market("state").then(drawMk, () => {});
}, 1500);
