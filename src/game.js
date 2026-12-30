"use strict";
// Copia o item embaixo do mouse: a pessoa aperta o atalho uma vez e o app aperta
// Ctrl + tecla dos detalhes (Alt) + C uma vez. So com a janela do PoE2 na frente.
const fs = require("fs");
const path = require("path");

const TITLE = "Path of Exile 2"; // o PoE1 se chama so "Path of Exile"
const VK = { ctrl: 0x11, alt: 0x12, c: 0x43, a: 0x41, v: 0x56, f: 0x46, enter: 0x0d, home: 0x24, del: 0x2e };
const EXTENDED = new Set([VK.home, VK.del]); // sem essa marca o Windows as trata como teclas do teclado numerico
const KEY_UP = 0x0002;
const KEY_EXTENDED = 0x0001;
const WAIT_MS = 800;

let api = null;
try {
  const user32 = require("./native").load("user32.dll");
  api = {
    front: user32.func("intptr_t __stdcall GetForegroundWindow()"),
    title: user32.func("int __stdcall GetWindowTextW(intptr_t hWnd, void *text, int max)"),
    sequence: user32.func("uint32_t __stdcall GetClipboardSequenceNumber()"),
    held: user32.func("int16_t __stdcall GetAsyncKeyState(int key)"),
    scan: user32.func("uint32_t __stdcall MapVirtualKeyW(uint32_t code, uint32_t type)"),
    send: user32.func("uint32_t __stdcall SendInput(uint32_t count, void *inputs, int size)"),
    find: user32.func("intptr_t __stdcall FindWindowW(str16 cls, str16 title)"),
    setFront: user32.func("bool __stdcall SetForegroundWindow(intptr_t hWnd)"),
    minimized: user32.func("bool __stdcall IsIconic(intptr_t hWnd)"),
    showWin: user32.func("bool __stdcall ShowWindow(intptr_t hWnd, int cmd)"),
  };
} catch (e) {
  console.error("Leitura de item indisponível:", e.message);
}

function isGameFront() {
  if (!api) return false;
  const buf = Buffer.alloc(512);
  const n = api.title(api.front(), buf, 256);
  return buf.toString("utf16le", 0, Math.max(n, 0) * 2) === TITLE;
}

// Estrutura INPUT do Windows 64 bits (40 bytes), tipo teclado
function keyInput(key, up) {
  const b = Buffer.alloc(40);
  b.writeUInt32LE(1, 0);
  b.writeUInt16LE(key, 8);
  b.writeUInt16LE(api.scan(key, 0) & 0xffff, 10);
  b.writeUInt32LE((up ? KEY_UP : 0) | (EXTENDED.has(key) ? KEY_EXTENDED : 0), 12);
  return b;
}
const press = (keys, up) => keys.length === 0 || api.send(keys.length, Buffer.concat(keys.map((k) => keyInput(k, up))), 40) === keys.length;

// Tecla que mostra os detalhes dos mods, como esta configurada no jogo
function detailsKey(documents) {
  try {
    const ini = fs.readFileSync(path.join(documents, "My Games", "Path of Exile 2", "poe2_production_Config.ini"), "utf8");
    const m = /^show_advanced_item_descriptions=(\d+)/m.exec(ini);
    const key = m ? +m[1] : 0;
    if (key >= 8 && key <= 254) return key;
  } catch {}
  return VK.alt;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Devolve o texto copiado, ou "" se o jogo nao copiou um item
async function copyItem({ readText, isItem, documents }) {
  if (!isGameFront()) return "";
  const before = api.sequence();
  // Nao solta uma tecla que a pessoa esta segurando
  const mods = [...new Set([VK.ctrl, detailsKey(documents)])].filter((k) => !(api.held(k) & 0x8000));
  try {
    press(mods, false);
    press([VK.c], false);
    press([VK.c], true);
    await sleep(15);
  } finally {
    press([...mods].reverse(), true);
  }
  for (let t = 0; t < WAIT_MS; t += 40) {
    await sleep(40);
    if (api.sequence() === before) continue;
    const text = await readText();
    if (isItem(text)) return text;
  }
  return "";
}

// Traz a janela do PoE2 para a frente. false = jogo fechado ou o Windows nao deixou
async function focusGame() {
  if (!api) return false;
  const hwnd = api.find(null, TITLE);
  if (!hwnd) return false;
  if (api.minimized(hwnd)) api.showWin(hwnd, 9); // SW_RESTORE
  api.setFront(hwnd);
  for (let t = 0; t < 1000; t += 50) {
    if (isGameFront()) return true;
    await sleep(50);
  }
  return false;
}

const tap = async (...keys) => {
  press(keys, false);
  press([...keys].reverse(), true);
  await sleep(60);
};

// Com o jogo na frente: cola um texto e faz as teclas pedidas. A area de transferencia volta como estava.
async function withPaste(text, { readText, writeText }, keys) {
  if (!(await focusGame())) return false;
  const before = await readText();
  await writeText(text);
  try {
    await sleep(120);
    if (!isGameFront()) return false;
    const held = [VK.ctrl, VK.alt, 0x10].filter((k) => api.held(k) & 0x8000);
    if (held.length) press(held, true);
    await keys();
    await sleep(150);
  } finally {
    await writeText(before);
  }
  return true;
}

// Comando no chat do jogo (ex.: /itemfilter): Enter, cola o texto, Enter. Uma vez por clique da pessoa.
// O texto vai pela area de transferencia (como o Exiled Exchange faz); a anterior volta depois.
const chatCommand = (command, clip) =>
  withPaste(command, clip, async () => {
    await tap(VK.enter);
    await sleep(80);
    await tap(VK.ctrl, VK.a); // limpa texto que tenha ficado no chat
    await tap(VK.ctrl, VK.v);
    await tap(VK.enter);
  });

// Comando com o nome de quem mandou a ultima mensagem. Quem poe o nome e o proprio jogo (Ctrl + Enter abre
// o chat com "@nome "); o app nao le as conversas. where: "end" = "/invite nome", "start" = "@nome obrigado".
const chatLast = (text, where, clip) =>
  withPaste(text, clip, async () => {
    await tap(VK.ctrl, VK.enter);
    await sleep(80);
    if (where === "end") {
      await tap(VK.home);
      await tap(VK.home); // a primeira pode so sair da lista de mensagens
      await tap(VK.del); // tira o "@"
    }
    await tap(VK.ctrl, VK.v);
    await tap(VK.enter);
  });

// Busca do bau, da loja ou da mochila: Ctrl + F, cola, Enter
const searchItems = (text, clip) =>
  withPaste(text, clip, async () => {
    await tap(VK.ctrl, VK.f);
    await sleep(60);
    await tap(VK.ctrl, VK.a);
    await tap(VK.ctrl, VK.v);
    await tap(VK.enter);
  });

module.exports = {
  focusGame,
  gameOpen: () => !!(api && api.find(null, TITLE)),
  chatCommand, chatLast, searchItems,
  sequence: () => (api ? api.sequence() : 0), available: () => !!api, isGameFront, detailsKey, copyItem, keyInput: (key, up) => (api ? keyInput(key, up) : null) };
