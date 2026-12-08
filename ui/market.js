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
  $("#mkfwd").disabled = !s.canForward;
}
async function mk(action, arg) {
  try {
    drawMk(await window.wiki.market(action, arg));
    $("#mkmsg").textContent = "";
  } catch (e) {
    $("#mkmsg").textContent = e.message;
  }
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
$("#mkhome").addEventListener("click", () => mk("home"));
$("#mkzm").addEventListener("click", () => mk("zoom", -1));
$("#mkzp").addEventListener("click", () => mk("zoom", 1));
$("#mkext").addEventListener("click", () => mk("open"));
// Os botoes de voltar/avancar acompanham a navegacao do site
setInterval(() => {
  if (tab === "market" && !document.hidden) window.wiki.market("state").then(drawMk, () => {});
}, 1500);
