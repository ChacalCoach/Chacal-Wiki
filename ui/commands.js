"use strict";
// Engrenagem, "Comandos do jogo": uma tecla para cada comando do chat ou busca salva.
const CMD_NAMES = {
  hideout: ["Ir para o meu hideout", "Go to my hideout"],
  invite: ["Convidar quem me chamou por último", "Invite the last person who messaged me"],
  leave: ["Sair do grupo", "Leave the party"],
  trade: ["Pedir troca a quem me chamou", "Trade with the last person who messaged me"],
  thanks: ["Agradecer a quem me chamou", "Thank the last person who messaged me"],
  guild: ["Ir ao hideout da guilda", "Go to the guild hideout"],
  remaining: ["Quantos monstros faltam na área", "How many monsters are left in the area"],
};
let cmdList = [];

function drawCommands(r) {
  if (r) cmdList = r.list;
  $("#cmdlist").innerHTML = cmdList.map((c) => {
    const name = c.regex ? L("Busca salva: ", "Saved search: ") + (c.lost ? L("(removida)", "(removed)") : c.regexName) : CMD_NAMES[c.id] ? L(...CMD_NAMES[c.id]) : c.name || c.text;
    const sub = c.regex ? L("cola na busca do baú ou da loja", "pastes into the stash or shop search") : c.text;
    const x = c.builtin ? (c.key ? L("Tirar a tecla", "Clear the key") : "") : L("Remover", "Remove");
    return `<div class="cr"><span><b>${esc(name)}</b><small>${esc(sub)}</small></span><input readonly data-ck="${esc(c.id)}" value="${esc(c.keyLabel)}" placeholder="${L("sem tecla", "no key")}" aria-label="${esc(L("Tecla de: ", "Key for: ") + name)}">${x ? `<button class="cx" data-cx="${esc(c.id)}" title="${x}" aria-label="${x}">×</button>` : '<i class="cx"></i>'}</div>`;
  }).join("");
  if (!r) return;
  const free = r.saved.filter((s) => !cmdList.some((c) => c.regex === s.id));
  $("#cmdregex").hidden = !free.length;
  $("#cmdsaved").innerHTML = free.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("");
}
async function cmdDo(action, arg, ok) {
  try {
    drawCommands(await window.wiki.commands(action, arg));
    $("#cmdmsg").textContent = ok || "";
    return true;
  } catch (e) {
    $("#cmdmsg").textContent = e.message;
    return false;
  }
}
function cfgTab(cmd) {
  $("#cfggeral").hidden = cmd;
  $("#cfgcmd").hidden = !cmd;
  for (const [id, on] of [["#cgeral", !cmd], ["#ccmd", cmd]]) {
    $(id).classList.toggle("on", on);
    $(id).setAttribute("aria-pressed", on);
  }
  if (cmd) cmdDo("list");
}
$("#cgeral").addEventListener("click", () => cfgTab(false));
$("#ccmd").addEventListener("click", () => cfgTab(true));
$("#cfgcmd").addEventListener("click", (ev) => {
  const x = ev.target.closest("[data-cx]");
  if (x) cmdDo("remove", { id: x.dataset.cx });
});
$("#cfgcmd").addEventListener("keydown", async (ev) => {
  const id = ev.target.dataset && ev.target.dataset.ck;
  if (!id || ev.key === "Tab" || ev.key === "Escape") return;
  ev.preventDefault();
  if (["Control", "Alt", "Shift", "Meta"].includes(ev.key)) return;
  if (ev.key === "Delete" || ev.key === "Backspace") return void (cmdList.find((c) => c.id === id).builtin && cmdDo("remove", { id }));
  const key = [ev.ctrlKey && "Control", ev.altKey && "Alt", ev.shiftKey && "Shift", ev.code.replace(/^(Key|Digit)/, "")].filter(Boolean).join("+");
  if (await cmdDo("key", { id, key }, L("Tecla salva!", "Key saved!"))) document.querySelector(`[data-ck="${id}"]`).focus();
});
$("#cmdnew").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (await cmdDo("add", { text: $("#cmdtext").value }, L("Adicionado. Clique em “sem tecla” e aperte a tecla.", "Added. Click “no key” and press the key."))) $("#cmdtext").value = "";
});
$("#cmdaddrx").addEventListener("click", () => cmdDo("add", { regex: $("#cmdsaved").value }, L("Adicionada. Clique em “sem tecla” e aperte a tecla.", "Added. Click “no key” and press the key.")));
$("#cfg").addEventListener("click", () => cfgTab(false));
