"use strict";
const { app, BrowserWindow, Menu, Tray, clipboard, globalShortcut, ipcMain, nativeImage, protocol, screen, session, shell, WebContentsView } = require("electron");
const fs = require("fs");
const path = require("path");
const { Wiki } = require("./wiki");
const focus = require("./focus");
const game = require("./game");
const { CATEGORIES, categoryList } = require("./mods");
const { RegexTab } = require("./regexTab");
const commands = require("./commands");
const { isItem, parseItem, findCategory, matchMods } = require("./item");
const { plan: priceOrder, Prices, pickLeague, ninjaUrl, ninjaPage, englishNames, ALL } = require("./price");
const { say } = require("./i18n");
const lootfilter = require("./lootfilter");
const { Updates, RELEASES } = require("./update");
const { Store, Updater, UpdateError } = require("./updater");
const { Trade, matchStats, defaultChoice, tradeCat, buildQuery, tradeUrl, exchangeUrl, typical, toDivine, itemDefences, openAffixes, fullChoice } = require("./trade");

// Erro inesperado: grava em erros.log (pasta de dados do app) em vez de abrir caixa de erro na tela
function logError(kind, err) {
  try {
    const line = `[${new Date().toISOString()}] ${kind}: ${(err && err.stack) || err}\n`;
    fs.appendFileSync(path.join(app.getPath("userData"), "erros.log"), line);
  } catch {}
}
process.on("uncaughtException", (e) => logError("uncaughtException", e));
process.on("unhandledRejection", (e) => logError("unhandledRejection", e));

const ROOT = path.join(__dirname, "..");
// Nao usa app.getVersion(): numa versao baixada pelo atualizador, ele daria a versao do .exe
const VERSION = require("../package.json").version;
// Texto copiado ("" se nao for texto ou se outro programa estiver usando a area de transferencia)
const clipText = () => clipboard.readText().then((t) => t || "", () => "");
const UI = path.join(ROOT, "ui", "index.html");
const ICON = path.join(ROOT, "ui", "raposa.png");
const DEFAULTS = { shortcut: "F7", modsShortcut: "F6", priceShortcut: "F4", lang: "en", league: "", size: [1100, 820], account: "", marketZoom: 0.8 };
// Login na conta do PoE: janela com a pagina oficial, numa sessao separada (o app nunca ve a senha)
const POE = "https://www.pathofexile.com";
const POE_PART = "persist:poe";
// Atalho -> aba que ele abre (a Wiki so abre e fecha)
const KEYS = { shortcut: "wiki", modsShortcut: "mods", priceShortcut: "price" };
const KEY_NAMES = { shortcut: "da Wiki", modsShortcut: "dos Mods", priceShortcut: "do Price Check" };
const SPARE_KEYS = ["F3", "F10", "F11", "F12"];
// Pagina "Enviar" do PayPal (o e-mail do Chacal vai copiado pelo app)
const PAYPAL_PAGE = "https://www.paypal.com/myaccount/transfer/homepage/pay";
const CHANNELS = ["https://www.youtube.com/@Chacal-OP", "https://www.twitch.tv/chacalcoach"];
const TRADE_PAGE = /^https:\/\/(?:www|br)\.pathofexile\.com\/trade2\/(?:search|exchange)\/poe2\/[^/?#\s]{1,120}\/[A-Za-z0-9_-]{1,4000}$/;
const NINJA_PAGE = /^https:\/\/poe\.ninja\/poe2\/economy\/[a-z0-9-]{1,120}\/[a-z0-9-]{1,120}(?:\/[a-z0-9-]{1,120})?$/;
// F1 a F24 sozinha, ou Ctrl/Alt/Shift + tecla. Letra sozinha atrapalharia o jogo.
const SHORTCUT = /^(?:(?:(?:Control|Alt|Shift)\+)*F(?:[1-9]|1\d|2[0-4])|(?:Shift\+)?(?:Control\+Alt|Control|Alt)\+(?:Shift\+)?(?:[A-Z0-9]|Space))$/;

// icone:// entrega os icones salvos no PC (ou baixa do poe2db na primeira vez)
protocol.registerSchemesAsPrivileged([{ scheme: "icone", privileges: { secure: true } }]);

let win, tray, wiki, prices, trade, settings, ready, updates, updater;
let regexTab = null;
let tradeCache = null; // plano de busca do ultimo item
let bases = []; // base de armadura -> atributo
let baseLv = {}; // base de equipamento -> [nivel exigido, defesa (ar/ev/es...)]
let lastItem = null; // ultimo item lido
let reading = false;
let typing = false; // o app esta digitando um comando no chat do jogo
let clipSeq = 0; // ultima copia ja vista (Ctrl+C no jogo)

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => show());
  app.whenReady().then(start);
}

const settingsFile = () => path.join(app.getPath("userData"), "config.json");

function loadSettings() {
  let s = {};
  try {
    s = JSON.parse(fs.readFileSync(settingsFile(), "utf8")) || {};
  } catch {}
  const size = Array.isArray(s.size) && s.size.length === 2 && s.size.every((n) => Number.isFinite(n) && n > 0) ? s.size : DEFAULTS.size;
  // Sem escolha salva: segue o idioma do Windows (portugues -> PT, o resto -> EN)
  let sys = "en";
  try {
    sys = /^pt/i.test(app.getLocale()) ? "pt" : "en";
  } catch {}
  const out = { lang: s.lang === "pt" || s.lang === "en" ? s.lang : sys, league: typeof s.league === "string" ? s.league.slice(0, 80) : "", size, account: typeof s.account === "string" ? s.account.slice(0, 60) : "", filterCopy: s.filterCopy !== false, autostart: s.autostart === true, pos: Array.isArray(s.pos) && s.pos.length === 2 && s.pos.every(Number.isFinite) ? s.pos.map(Math.round) : null, marketZoom: Number.isFinite(s.marketZoom) && s.marketZoom >= 0.5 && s.marketZoom <= 1.3 ? Math.round(s.marketZoom * 10) / 10 : DEFAULTS.marketZoom };
  // Cada atalho e unico: se repetir, usa o padrao ou uma tecla livre
  const used = new Set();
  for (const key of Object.keys(KEYS)) {
    const next = [s[key], DEFAULTS[key], ...SPARE_KEYS].find((k) => typeof k === "string" && SHORTCUT.test(k) && !used.has(k));
    out[key] = next;
    used.add(next);
  }
  out.regexLang = s.regexLang === "pt" || s.regexLang === "en" ? s.regexLang : ""; // vazio = o do jogo
  out.commands = commands.toSave(commands.normalize(s.commands, (k) => SHORTCUT.test(k) && !used.has(k)));
  return out;
}

function saveSettings() {
  try {
    fs.writeFileSync(settingsFile() + ".tmp", JSON.stringify(settings));
    fs.renameSync(settingsFile() + ".tmp", settingsFile());
  } catch {}
}

// "Abrir junto com o Windows": entrada do Windows com o caminho deste .exe
const HIDDEN = "--escondido";
function setAutostart(on) {
  if (!app.isPackaged) return; // rodando pelo codigo: o .exe seria o do Electron
  try {
    app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: [HIDDEN] });
  } catch (e) {
    logError("autostart", e);
  }
}

const action = (key) => (key === "shortcut" ? toggle : () => readKey(KEYS[key]));

function start() {
  settings = loadSettings();
  wiki = new Wiki({
    cacheDir: path.join(app.getPath("userData"), "wiki"),
    bundledIndex: path.join(ROOT, "data", "index.json"),
    bundledMods: path.join(ROOT, "data", "mods"),
  });
  prices = new Prices({ cacheDir: path.join(app.getPath("userData"), "precos") });
  // O trade recusa pedidos sem identificacao: vai o nome e a versao do app (sem dados de quem usa)
  updates = new Updates(VERSION);
  const chacal = globalThis.CHACAL;
  updater = new Updater({
    store: (chacal && chacal.store) || new Store({ dir: path.join(app.getPath("userData"), "versoes"), bundled: VERSION }),
    current: VERSION,
    onProgress: (percent) => win && !win.isDestroyed() && win.webContents.send("update", percent),
  });
  trade = new Trade({ cacheDir: path.join(app.getPath("userData"), "trade"), userAgent: `ChacalWiki/${VERSION}`, cookie: poeCookie });
  try {
    bases = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "bases.json"), "utf8"));
  } catch {} // sem a tabela, o tipo da armadura vem das defesas
  try {
    baseLv = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "baselevels.json"), "utf8")).bases || {};
  } catch {} // sem a tabela, a lista de bases do filtro fica sem nivel e sem grupos por defesa
  protocol.handle("icone", async (req) => {
    try {
      const { data, type } = await wiki.getIcon(decodeURIComponent(req.url.replace(/^icone:\/*/, "")));
      return new Response(data, { headers: { "content-type": type } });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
  ready = wiki.init();
  ready.catch(() => {}); // o erro aparece na tela quando ela pedir a lista

  win = new BrowserWindow({
    width: settings.size[0],
    height: settings.size[1],
    minWidth: 760,
    minHeight: 520,
    show: false,
    frame: false,
    skipTaskbar: true,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    backgroundColor: "#0a0706",
    icon: ICON,
    title: "Chacal Wiki",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.setAlwaysOnTop(true, "screen-saver");
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_w, _p, done) => done(false));
  win.on("resized", () => {
    settings.size = win.getSize();
    settings.pos = win.getPosition();
    saveSettings();
  });
  // Guarda onde a pessoa deixou a janela: ela abre ali da proxima vez
  win.on("moved", () => {
    if (!win.isVisible()) return;
    settings.pos = win.getPosition();
    saveSettings();
  });
  // Alt+F4 so esconde; para sair de verdade, usar o icone perto do relogio
  let quitting = false;
  app.on("before-quit", () => (quitting = true));
  win.on("close", (e) => {
    if (quitting) return;
    e.preventDefault();
    hide();
  });
  win.loadFile(UI);
  // Aberto pelo Windows ao ligar o PC: fica so o icone perto do relogio
  if (!process.argv.includes(HIDDEN)) win.once("ready-to-show", () => show());
  if (settings.autostart) setAutostart(true); // a pasta do app pode ter mudado

  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 32, height: 32, quality: "best" }));
  tray.on("click", toggle);
  for (const key of Object.keys(KEYS)) globalShortcut.register(settings[key], action(key));
  updateTray();
  watchCopies();
  regexTab = new RegexTab({ getMods: (id) => wiki.getMods(id), entries: () => (wiki.index ? wiki.index.entries : []), bases, file: path.join(app.getPath("userData"), "regex.json") });
  watchGame();
}

// ---------- Comandos do jogo (engrenagem) ----------
// As teclas so existem com o PoE2 na frente: nos outros programas, F5 e companhia continuam normais.
let commandKeys = []; // teclas ligadas agora
const commandList = () => commands.normalize(settings.commands, (k) => SHORTCUT.test(k));
function dropCommandKeys() {
  for (const k of commandKeys) globalShortcut.unregister(k);
  commandKeys = [];
}
function takeCommandKeys() {
  dropCommandKeys();
  for (const c of commandList()) {
    if (!c.key || Object.keys(KEYS).some((k) => settings[k] === c.key)) continue;
    try {
      if (globalShortcut.register(c.key, () => runCommand(c.id))) commandKeys.push(c.key);
    } catch {}
  }
}
let gameFront = false;
function watchGame() {
  if (!game.available()) return;
  setInterval(() => {
    const now = settings.commands.some((c) => c.key) && game.isGameFront();
    if (now === gameFront) return;
    gameFront = now;
    if (now) takeCommandKeys();
    else if (!typing) dropCommandKeys();
    else gameFront = true; // no meio de um comando: confere de novo na proxima volta
  }, 250);
}
const clip = { readText: clipText, writeText: (t) => clipboard.writeText(t) };
// Digita no jogo sem que o app confunda a propria copia com um Ctrl+C da pessoa
async function typeInGame(fn) {
  if (typing || reading) return false;
  typing = true;
  try {
    return await fn();
  } finally {
    clipSeq = game.sequence();
    typing = false;
  }
}
async function runCommand(id) {
  const c = commandList().find((x) => x.id === id);
  if (!c || !game.isGameFront()) return;
  try {
    if (c.regex) {
      const text = await regexTab.textOf(c.regex, regexLang().lang);
      await typeInGame(() => game.searchItems(text, clip));
      return;
    }
    const p = commands.plan(c.text);
    if (p) await typeInGame(() => (p.how === "plain" ? game.chatCommand(p.text, clip) : game.chatLast(p.text, p.how, clip)));
  } catch (e) {
    logError("comando", e);
  }
}
// O que a engrenagem mostra
const commandsView = () => {
  const saved = regexTab.list();
  return commandList().map((c) => {
    const r = c.regex && saved.find((s) => s.id === c.regex);
    return { ...c, keyLabel: c.key ? shortcutLabel(c.key) : "", regexName: r ? r.name : "", lost: !!c.regex && !r };
  });
};

// Idioma dos itens no jogo: o jogo anota no config dele. A busca precisa sair nesse idioma.
function regexLang() {
  let found = "";
  try {
    const m = /^language=(.*)$/m.exec(fs.readFileSync(path.join(poeDir(), "poe2_production_Config.ini"), "utf8"));
    found = m ? m[1].trim() : "";
  } catch {}
  const auto = /^pt/i.test(found) ? "pt" : "en";
  return { lang: settings.regexLang || auto, auto, chosen: settings.regexLang, known: !found || /^(pt|en)/i.test(found) };
}

// Ctrl+C no jogo com o mouse num item: o jogo copia o texto do item; o app abre ele na aba Filtro.
// So olha copias feitas com o PoE2 na frente; as copias do proprio app (F4/F6, chat) nao contam.
function watchCopies() {
  if (!game.available()) return;
  clipSeq = game.sequence();
  setInterval(async () => {
    const seq = game.sequence();
    if (seq === clipSeq) return;
    clipSeq = seq;
    if (reading || typing || !settings.filterCopy || !game.isGameFront()) return;
    const text = await clipText();
    if (reading || typing || !isItem(text)) return;
    let r;
    try {
      r = describeItem(text);
    } catch {
      return;
    }
    const { name, base, rarity, cls } = r.item;
    const tier = /\((?:tier|nivel) (\d+)\)/.exec(normName(`${name} ${base}`));
    const way = /^waystones?$|^pedras?-guia$/.test(normName(cls)) && tier ? +tier[1] : 0;
    focus.remember(win.getNativeWindowHandle());
    show();
    win.webContents.send("filterItem", { name, base, rarity, gear: classEn(cls), way });
  }, 200);
}

const shortcutActive = (key = "shortcut") => globalShortcut.isRegistered(settings[key]);
const T = (pt, en) => (settings && settings.lang === "en" ? en : pt);
const shortcutLabel = (s) => s.replace("Control", "Ctrl").replace("Space", T("Espaço", "Space")).replace(/\+/g, " + ");
const keyLabel = (key) => (shortcutActive(key) ? shortcutLabel(settings[key]) : T("atalho em uso por outro programa", "shortcut used by another program"));

function updateTray() {
  tray.setToolTip(`Chacal Wiki (${keyLabel("shortcut")}) · Mods (${keyLabel("modsShortcut")}) · Price Check (${keyLabel("priceShortcut")})`);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `${T("Abrir a Wiki", "Open the Wiki")} (${keyLabel("shortcut")})`, click: () => show() },
      { label: `${T("Abrir os Mods", "Open Mods")} (${keyLabel("modsShortcut")})`, click: () => sendItem({ to: "mods" }) },
      { label: `${T("Abrir o Price Check", "Open Price Check")} (${keyLabel("priceShortcut")})`, click: () => sendItem({ to: "price" }) },
      { type: "separator" },
      { label: T("Sair", "Quit"), click: () => app.quit() },
    ]),
  );
}

function show() {
  if (!win) return;
  if (!win.isVisible()) {
    // Abre onde a pessoa deixou da ultima vez; sem posicao salva (ou fora das telas), no centro do monitor do mouse
    const p = settings.pos;
    const saved = p && screen.getAllDisplays().find((d) => {
      const a = d.workArea;
      return p[0] + 80 > a.x && p[0] + 80 < a.x + a.width && p[1] + 20 >= a.y && p[1] + 20 < a.y + a.height;
    });
    const area = (saved || screen.getDisplayNearestPoint(screen.getCursorScreenPoint())).workArea;
    const width = Math.min(settings.size[0], area.width);
    const height = Math.min(settings.size[1], area.height);
    const x = saved ? Math.min(Math.max(p[0], area.x), area.x + area.width - width) : Math.round(area.x + (area.width - width) / 2);
    const y = saved ? Math.min(Math.max(p[1], area.y), area.y + area.height - height) : Math.round(area.y + (area.height - height) / 2);
    win.setBounds({ x, y, width, height });
  }
  win.show();
  win.setAlwaysOnTop(true, "screen-saver");
  win.moveTop();
  win.focus();
  win.webContents.focus();
  win.webContents.send("shown");
}

function hide(giveBack = true) {
  if (!win || !win.isVisible()) return;
  // Se a pessoa ja clicou em outra janela, nao mexe no foco
  if (win.isFocused()) {
    // blur() tambem evita que a Wiki escondida fique com o teclado
    if (!giveBack || !focus.restore()) win.blur();
  }
  focus.forget();
  win.hide();
}

function toggle() {
  if (win && win.isVisible() && win.isFocused()) return hide();
  focus.remember(win.getNativeWindowHandle()); // a janela do jogo, antes de a Wiki aparecer
  show();
}

// ---------- Item lido no jogo ----------

// Mostra a janela (sem tirar o foco da Wiki antes da hora) e entrega o resultado
function sendItem(result) {
  show();
  win.webContents.send("item", result.note ? { ...result, note: say(settings.lang, result.note) } : result);
}

function describeItem(text) {
  const item = parseItem(text);
  if (!item) throw new Error("Não achei um item copiado do jogo. No jogo, deixe o mouse no item e aperte Ctrl + Alt + C.");
  const entries = wiki.index ? wiki.index.entries : [];
  lastItem = item;
  const cat = findCategory(item, entries, bases);
  // Unicos e itens sem lista de mods: oferece a pagina da Wiki
  const name = item.rarity === "unique" ? item.name : item.base;
  const page = entries.find((e) => (e[1] === name || e[2] === name) && (item.rarity !== "unique" || e[3] === "Unique"));
  const { cls, rarity, base, level, corrupted, unidentified, advanced, stack } = item;
  return {
    item: {
      name: item.name, cls, rarity, base, level, corrupted, unidentified, advanced, stack, cat,
      prefixes: item.mods.filter((m) => m.gen === 1).length,
      suffixes: item.mods.filter((m) => m.gen === 2).length,
      wiki: page ? page[0] : null,
      tier16: cat === "Waystones_top_tier" && /\((?:Tier|Nível) 16\)/.test(item.name + item.base),
    },
  };
}

// Atalho dos Mods ou do Preco: copia o item embaixo do mouse (so com o PoE2 na frente) e abre a aba
async function readKey(to) {
  if (reading) return;
  // App na frente com o mouse fora dele (em cima de um item do jogo): volta o jogo para a frente e le o item novo.
  // Com o mouse em cima do app, o atalho so troca a aba, como antes.
  const outside = win.isVisible() && win.isFocused() && !overWin() && game.gameOpen();
  if (win.isVisible() && win.isFocused() && !outside) return win.webContents.send("tabKey", to);
  reading = true;
  try {
    if (outside && (await game.focusGame())) await new Promise((r) => setTimeout(r, 60));
    const inGame = game.isGameFront();
    if (!outside) focus.remember(win.getNativeWindowHandle()); // antes de a janela aparecer
    let result = {};
    if (inGame) {
      const text = await game.copyItem({ readText: clipText, isItem, documents: app.getPath("documents") });
      clipSeq = game.sequence();
      result = text ? describeItem(text) : { note: "Não achei um item embaixo do mouse. Tente de novo com o mouse no item" + (to === "mods" ? " ou escolha na lista." : ".") };
    }
    sendItem({ ...result, to });
  } catch (e) {
    sendItem({ note: e.message, to });
  } finally {
    reading = false;
  }
}

function overWin() {
  const c = screen.getCursorScreenPoint();
  const b = win.getBounds();
  return c.x >= b.x && c.x < b.x + b.width && c.y >= b.y && c.y < b.y + b.height;
}

// ---------- Preco ----------

async function leagueNow() {
  const data = await prices.leagues();
  const name = pickLeague(data.list, settings.league);
  return { data, name, league: data.list.find((l) => l.name === name) || { name, url: "" } };
}

// Cotacao da liga: a do Faustus (poe.ninja); sem ela, a do trade. Valor em Divine de cada moeda usada nos precos
async function tradeRates(league, withChaos) {
  try {
    const c = await prices.category(league, "Currency");
    if (c.rates && c.rates.exalted > 0) {
      // Toda moeda do Faustus vira Divine (anuncio em Regal, Alchemy etc. tambem entra na conta)
      const values = new Map(c.lines.filter((l) => l.id && l.value > 0).map((l) => [l.id, l.value]));
      values.set("divine", 1);
      values.set("exalted", 1 / c.rates.exalted);
      if (c.rates.chaos > 0) values.set("chaos", 1 / c.rates.chaos);
      return { rates: { ...c.rates, from: "faustus" }, values };
    }
  } catch {}
  const rates = { exalted: await trade.rate(league, "exalted"), from: "trade" };
  if (withChaos) {
    try {
      rates.chaos = await trade.rate(league, "chaos");
    } catch {}
  }
  const values = new Map([["divine", 1]]);
  if (rates.exalted > 0) values.set("exalted", 1 / rates.exalted);
  if (rates.chaos > 0) values.set("chaos", 1 / rates.chaos);
  return { rates, values };
}

// Nome de cada moeda usada nos anuncios ("alch" -> "Orb of Alchemy")
async function coinNames(listings) {
  const out = {};
  try {
    await trade.staticIndex();
    const byId = new Map(trade.statics.list.map((e) => [e.id, e.text]));
    for (const l of listings) if (l.price && byId.has(l.price.currency)) out[l.price.currency] = byId.get(l.price.currency);
  } catch {}
  return out;
}

// Price Check. Equipamentos e unicos: busca no trade oficial com os mods (Instant Buyout).
// Moedas, fragmentos, runas, soul cores, essencias etc.: preco do Faustus (troca de moedas do jogo) pelo poe.ninja;
// se o item nao estiver no Faustus, troca de moedas do trade oficial.
async function priceNow(force) {
  if (!lastItem) throw new Error("Nenhum item lido ainda.");
  const it = lastItem;
  const { name: league, league: info } = await leagueNow();
  if (it.rarity === "unique" || (["magic", "rare", "normal"].includes(it.rarity) && !/gem|gema/i.test(it.cls))) return { status: "trade", league };
  const entries = wiki.index ? wiki.index.entries : [];
  const names = englishNames(it, entries);
  if (!names.name) return { status: "noname", league, names };
  if (force) {
    trade.searches.clear();
    trade.rateCache.clear();
  }
  let faustusError = "";
  try {
    const cat = findCategory(it, entries, bases);
    const group = cat && CATEGORIES.has(cat) ? CATEGORIES.get(cat).group : "";
    const r = await prices.priceOf(it, { league, entries, group, force });
    if (r.status === "ok" && r.line) {
      return {
        status: "faustus", league, names, type: r.type, line: { ...r.line, url: ninjaUrl(info.url, r.page, r.line.details) },
        rates: r.rates ? { ...r.rates, from: "faustus" } : null, savedAt: r.savedAt, old: r.old, stack: it.stack || 1,
      };
    }
  } catch (e) {
    faustusError = e.message;
  }
  const ex = await tradeExchange(it, league, names);
  return { ...ex, faustus: faustusError ? "error" : "missing", faustusError };
}

// Troca de moedas do trade oficial (Instant Buyout): para o que nao esta no Faustus
async function tradeExchange(it, league, names) {
  const coins = await trade.staticIndex();
  const entry = coins.get(names.name);
  if (!entry) return { status: "missing", league, names };
  // A Exalted e a moeda de conta: o preco dela vem do mercado de Divine (quantas Exalted valem 1 Divine),
  // que tem muito mais ofertas que o de quem vende Exalted por Divine.
  if (entry.id === "exalted") {
    const r = await trade.exchange(league, "divine", "exalted");
    const t = typical(r.offers);
    let chaos = null;
    try {
      chaos = await trade.rate(league, "chaos");
    } catch {}
    return {
      status: "exchange", inverse: true, league, names, id: entry.id, icon: entry.image, total: r.total,
      rates: { exalted: t, chaos }, price: t ? 1 / t : null, offers: r.offers.filter((o) => !t || o.unit >= t * 0.5).slice(0, 12),
      hidden: t ? r.offers.filter((o) => o.unit < t * 0.5).length : 0,
      url: exchangeUrl(it.lang, league, r.id), savedAt: Date.now(), stack: it.stack || 1,
    };
  }
  const pays = entry.id === "divine" ? ["exalted", "chaos"] : ["exalted", "divine"];
  let rates = {}, values = new Map([["divine", 1]]);
  try {
    ({ rates, values } = await tradeRates(league, entry.id === "divine" || entry.id === "chaos"));
  } catch {}
  if (entry.id === "exalted" && rates.exalted > 0) values.set("exalted", 1 / rates.exalted);
  let offers = [], id = "", total = 0, lastError = null;
  for (const have of pays) {
    if (have === entry.id) continue;
    // Item barato (menos de meia Divine em Exalted): nao precisa ver quem vende por Divine
    if (have === "divine" && entry.id !== "exalted" && offers.length) {
      const t = typical(offers);
      if (t !== null && t < 0.5) break;
    }
    try {
      const r = await trade.exchange(league, entry.id, have);
      const v = values.get(have);
      if (!id) id = r.id;
      total += r.total;
      offers.push(...r.offers.map((o) => ({ ...o, unit: v > 0 ? o.unit * v : NaN })).filter((o) => Number.isFinite(o.unit)));
    } catch (e) {
      lastError = e;
      if (/pausa|Muitas/.test(e.message)) break;
    }
  }
  if (!offers.length && lastError) throw lastError;
  offers.sort((a, b) => a.unit - b.unit);
  const price = typical(offers);
  // Ofertas muito abaixo do resto (iscas) nao entram na lista
  const shown = price ? offers.filter((o) => o.unit >= price * 0.5) : offers;
  return {
    status: "exchange", league, names, id: entry.id, icon: entry.image, rates, total,
    price, offers: shown.slice(0, 12), hidden: offers.length - shown.length,
    url: exchangeUrl(it.lang, league, id), savedAt: Date.now(), stack: it.stack || 1,
  };
}

// ---------- Trade oficial ----------

// Item magico ou normal: o nome tem prefixo e sufixo; a base e o maior nome de base contido nele
function baseOf(item, entries) {
  // Nao identificado: so a base aparece, as vezes com "Superior" na frente
  if (!item.unidentified && (item.rarity === "rare" || item.rarity === "unique")) return item.base;
  const name = ` ${item.name} `;
  let best = "";
  for (const e of entries) {
    if (e[3] === "Unique") continue;
    const n = item.lang === "pt" ? e[2] : e[1];
    if (n && n.length > best.length && name.includes(` ${n} `)) best = n;
  }
  return best || item.base;
}

// Cookie de login do site (so com a conta conectada pelo app)
async function poeCookie() {
  if (!settings || !settings.account) return "";
  try {
    const c = await session.fromPartition(POE_PART).cookies.get({ url: POE, name: "POESESSID" });
    const v = c[0] && c[0].value;
    return typeof v === "string" && /^[A-Za-z0-9]{8,128}$/.test(v) ? `POESESSID=${v}` : "";
  } catch {
    return "";
  }
}

async function accountInfo() {
  const logged = !!(await poeCookie());
  return { logged, name: logged && settings.account !== "•" ? settings.account : "" };
}

// A conta aparece na pagina do site (link do perfil) depois do login: guarda o nome
async function detectAccount(wc) {
  try {
    const u = new URL(wc.getURL());
    if (!POE_HOST.test(u.hostname) || u.pathname.startsWith("/login")) return false;
    const name = await wc.executeJavaScript(
      `(() => { const a = document.querySelector('a[href*="/account/view-profile/"]'); return a ? (a.textContent || "").trim() : ""; })()`,
    );
    const ok = (typeof name === "string" && name) || u.pathname.startsWith("/my-account");
    if (!ok) return false;
    const prev = settings.account;
    settings.account = typeof name === "string" && name ? name.replace(/\s+/g, " ").slice(0, 60) : prev || "•";
    if (!(await poeCookie())) {
      settings.account = prev;
      return false;
    }
    if (prev !== settings.account) {
      saveSettings();
      trade.searches.clear();
      if (win) win.webContents.send("account");
    }
    return true;
  } catch {
    return false;
  }
}

// Aba Market: o site oficial do trade numa area da janela, com a sessao do login
const POE_HOST = /^(www|br)\.pathofexile\.com$/;
const isPoe = (u) => {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && POE_HOST.test(x.hostname);
  } catch {
    return false;
  }
};
let market = null;
async function marketHome() {
  let name = "Standard";
  try {
    name = (await leagueNow()).name || name;
  } catch {}
  return `${marketSite()}/trade2/search/poe2/${encodeURIComponent(name)}`;
}
// Site do trade no idioma do app (PT: br.pathofexile.com; o login vale nos dois)
const marketSite = () => (settings && settings.lang === "pt" ? "https://br.pathofexile.com" : POE);
// Troca o idioma do site aberto no Market, na mesma pagina
function marketLang() {
  if (!market) return;
  const wc = market.webContents;
  try {
    const u = new URL(wc.getURL());
    const host = new URL(marketSite()).hostname;
    if (!POE_HOST.test(u.hostname) || u.hostname === host) return;
    u.hostname = host;
    wc.loadURL(u.toString());
  } catch {}
}
async function marketView() {
  if (market) return market;
  market = new WebContentsView({ webPreferences: { partition: POE_PART, contextIsolation: true, sandbox: true, nodeIntegration: false } });
  market.setBackgroundColor("#000000");
  const wc = market.webContents;
  wc.session.setPermissionRequestHandler((_w, _p, done) => done(false));
  wc.session.on("will-download", (e) => e.preventDefault());
  // Link que abriria outra janela: do site abre aqui mesmo; de fora vai para o navegador
  wc.setWindowOpenHandler(({ url }) => {
    if (isPoe(url)) wc.loadURL(url);
    else if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, url) => {
    if (!/^https:\/\//.test(url)) e.preventDefault();
  });
  wc.on("did-finish-load", () => {
    wc.setZoomFactor(settings.marketZoom);
    detectAccount(wc);
  });
  wc.loadURL(await marketHome());
  return market;
}
const marketState = () => {
  if (!market) return { zoom: settings.marketZoom, canBack: false, canForward: false, url: "" };
  const h = market.webContents.navigationHistory;
  return { zoom: settings.marketZoom, canBack: h.canGoBack(), canForward: h.canGoForward(), url: market.webContents.getURL() };
};
async function marketDo(action, arg) {
  if (action === "hide") {
    if (market) market.setVisible(false);
    return marketState();
  }
  if (action === "show") {
    const r = arg || {};
    const n = (v) => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
    const v = await marketView();
    if (!win.contentView.children.includes(v)) win.contentView.addChildView(v);
    v.setBounds({ x: n(r.x), y: n(r.y), width: n(r.width), height: n(r.height) });
    v.setVisible(true);
    return marketState();
  }
  // Price Check -> Mercado: abre a mesma busca do trade no site dentro do app
  if (action === "go") {
    if (typeof arg !== "string" || !TRADE_PAGE.test(arg)) throw new Error("Link não permitido.");
    const u = new URL(arg);
    u.hostname = new URL(marketSite()).hostname;
    const v = await marketView();
    await v.webContents.loadURL(u.toString()).catch(() => {});
    return marketState();
  }
  if (!market) return marketState();
  const wc = market.webContents;
  if (action === "back" && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  else if (action === "forward" && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  else if (action === "reload") wc.reload();
  else if (action === "home") wc.loadURL(await marketHome());
  else if (action === "zoom") {
    settings.marketZoom = Math.round(Math.min(1.3, Math.max(0.5, settings.marketZoom + (arg > 0 ? 0.1 : -0.1))) * 10) / 10;
    saveSettings();
    wc.setZoomFactor(settings.marketZoom);
  } else if (action === "open") {
    if (isPoe(wc.getURL())) await shell.openExternal(wc.getURL());
  }
  return marketState();
}

// ---------- Buscas salvas do Market ----------
const SEARCHES_MAX = 100;
const searchesFile = () => path.join(app.getPath("userData"), "buscas.json");
// Guarda sempre no endereco www (o Market troca para br. quando o app esta em portugues)
const wwwUrl = (u) => {
  const x = new URL(u);
  x.hostname = "www.pathofexile.com";
  return x.toString();
};
function searchList() {
  try {
    const raw = JSON.parse(fs.readFileSync(searchesFile(), "utf8"));
    return (Array.isArray(raw) ? raw : [])
      .filter((s) => s && typeof s.name === "string" && typeof s.url === "string" && TRADE_PAGE.test(s.url))
      .map((s) => ({ name: s.name.trim().slice(0, 60) || "?", url: s.url, at: Number.isFinite(s.at) ? s.at : 0 }))
      .slice(0, SEARCHES_MAX);
  } catch {
    return [];
  }
}
function writeSearches(list) {
  fs.writeFileSync(searchesFile() + ".tmp", JSON.stringify(list));
  fs.renameSync(searchesFile() + ".tmp", searchesFile());
  return list;
}
// Nome sugerido: o item escrito na busca do site (so le a pagina, nao mexe nela)
async function searchName() {
  if (!market) return "";
  try {
    const v = await market.webContents.executeJavaScript(
      `(()=>{for(const s of [".search-select .multiselect__single",".search-bar .multiselect__single",".multiselect__single","input.multiselect__input"]){const e=document.querySelector(s);const t=e&&(e.value||e.textContent||"").trim();if(t&&!/^(search items|buscar itens|pesquisar itens)/i.test(t))return t}return ""})()`,
      true,
    );
    return String(v || "").replace(/\s+/g, " ").trim().slice(0, 60);
  } catch {
    return "";
  }
}
async function searchesDo(action, arg) {
  let list = searchList();
  // O site as vezes poe "?lang=pt_BR" no fim do endereco: a busca e a mesma
  const cur = market ? market.webContents.getURL().split(/[?#]/)[0] : "";
  const current = TRADE_PAGE.test(cur) ? wwwUrl(cur) : "";
  if (action === "suggest") {
    if (!current) throw new Error("Faça uma busca no site antes de salvar.");
    const had = list.find((s) => s.url === current);
    return { name: had ? had.name : await searchName(), saved: !!had };
  }
  if (action === "save") {
    if (!current) throw new Error("Faça uma busca no site antes de salvar.");
    const name = String(arg || "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!name) throw new Error("Dê um nome para a busca.");
    const had = list.find((s) => s.url === current);
    if (had) had.name = name;
    else {
      if (list.length >= SEARCHES_MAX) throw new Error("Limite de 100 buscas salvas: remova alguma antes.");
      list.unshift({ name, url: current, at: Date.now() });
    }
    writeSearches(list);
  } else if (action === "update") {
    // A busca aberta entra no lugar da salva, com o mesmo nome
    if (!current) throw new Error("Faça uma busca no site antes de salvar.");
    const had = list.find((s) => s.url === arg);
    if (!had) throw new Error("Essa busca salva não existe mais.");
    const other = list.find((s) => s.url === current && s !== had);
    if (other) throw new Error(`Essa busca já está salva com o nome "${other.name}".`);
    had.url = current;
    had.at = Date.now();
    writeSearches(list);
  } else if (action === "remove") {
    list = writeSearches(list.filter((s) => s.url !== arg));
  }
  return { list, current };
}

// Abre a pagina oficial de login; fecha sozinha quando a conta aparece na pagina
let loginWin = null;
function login() {
  if (loginWin) {
    loginWin.show();
    loginWin.focus();
    return loginWin.done;
  }
  const w = new BrowserWindow({
    width: 960,
    height: 780,
    title: "Path of Exile",
    backgroundColor: "#0a0706",
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: { partition: POE_PART, contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, "screen-saver");
  // Links que abririam outra janela (login pela Steam etc.) abrem nesta mesma
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) w.loadURL(url);
    return { action: "deny" };
  });
  w.webContents.session.setPermissionRequestHandler((_w, _p, done) => done(false));
  loginWin = w;
  w.done = new Promise((resolve) => {
    const check = async () => {
      if (await detectAccount(w.webContents)) w.close();
    };
    w.webContents.on("did-finish-load", check);
    w.on("closed", async () => {
      loginWin = null;
      if (market) market.webContents.reload();
      resolve(await accountInfo());
    });
  });
  w.loadURL(`${POE}/login`);
  return w.done;
}

async function logout() {
  try {
    await session.fromPartition(POE_PART).clearStorageData();
  } catch {}
  settings.account = "";
  saveSettings();
  trade.searches.clear();
  if (market) market.webContents.reload();
  return accountInfo();
}

// Unico nao identificado: o jogo so mostra a base. Lista os unicos possiveis dela, com imagem e preco medio identificado
async function unidPlan(it, entries, cat, category) {
  const base = englishNames({ ...it, rarity: "rare", base: baseOf(it, entries) }, entries).base;
  if (!base) throw new Error("Não reconheci a base deste item único.");
  const names = (await trade.uniqueIndex()).get(base) || [];
  let lines = [];
  if (names.length > 1) {
    try {
      const group = cat && CATEGORIES.has(cat) ? CATEGORIES.get(cat).group : "";
      lines = (await prices.category((await leagueNow()).name, priceOrder(it, group)[0])).lines;
    } catch {} // sem o poe.ninja, mostra so os nomes
  }
  const options = names
    .map((name) => {
      const l = lines.filter((x) => x.name === name && x.base === base).sort((a, b) => a.corrupted - b.corrupted)[0];
      const e = entries.find((x) => x[1] === name && x[3] === "Unique");
      return { name, pt: (e && e[2]) || "", icon: l ? l.icon : "", value: l ? l.value : 0 };
    })
    .sort((a, b) => b.value - a.value);
  return { unique: { name: "", base }, unid: { base, options }, mods: [], category };
}

async function tradePlan() {
  if (!lastItem) throw new Error("Nenhum item lido ainda.");
  if (tradeCache && tradeCache.item === lastItem) return tradeCache.plan;
  const it = lastItem;
  const entries = wiki.index ? wiki.index.entries : [];
  const cat = findCategory(it, entries, bases);
  const category = cat && CATEGORIES.has(cat) ? tradeCat(cat, CATEGORIES.get(cat).cls) : null;
  let plan;
  if (it.rarity === "unique" && it.unidentified) plan = await unidPlan(it, entries, cat, category);
  else if (it.rarity === "unique") {
    const n = englishNames(it, entries);
    if (!n.name) throw new Error("Não achei o nome em inglês deste item, e o trade busca pelo nome em inglês.");
    plan = { unique: { name: n.name, base: n.base || "" }, mods: matchStats(it, await trade.statIndex(it.lang), category), category };
  } else {
    const base = englishNames({ ...it, rarity: "rare", base: baseOf(it, entries) }, entries).base;
    if (!category && !base) throw new Error("Não reconheci o tipo deste item para buscar no trade.");
    plan = {
      category,
      base: base || "",
      rarity: ["normal", "magic", "rare"].includes(it.rarity) ? it.rarity : "any",
      defs: itemDefences(it),
      exceptional: !!it.exceptional,
      ilvl: it.level || 0,
      quality: it.quality || 0,
      open: openAffixes(it, category),
      mods: it.unidentified ? [] : matchStats(it, await trade.statIndex(it.lang), category),
    };
  }
  plan.corrupted = !!it.corrupted;
  tradeCache = { item: it, plan };
  return plan;
}

async function tradeNow(choice) {
  const itemLang = lastItem ? lastItem.lang : "en"; // outro item pode ser lido durante a busca
  const plan = await tradePlan();
  const { name: league } = await leagueNow();
  const chosen = fullChoice(choice, plan);
  // Varios unicos possiveis e nenhum escolhido: pergunta antes de buscar (o mais barato da base enganaria)
  const pick = !!plan.unid && plan.unid.options.length > 1 && !chosen.name;
  const r = pick ? { id: "", total: 0, listings: [], at: Date.now() } : await trade.search(league, buildQuery(plan, chosen));
  let values = null, rates = null;
  try {
    ({ rates, values } = await tradeRates(league, r.listings.some((l) => l.price && l.price.currency === "chaos")));
  } catch {} // sem a cotacao, mostra o preco na moeda do anuncio
  return {
    league,
    plan: {
      category: plan.category, base: plan.base, unique: plan.unique || null, unid: plan.unid || null, rarity: plan.rarity || "any",
      defs: plan.defs || [], exceptional: !!plan.exceptional, ilvl: plan.ilvl || 0, quality: plan.quality || 0, open: plan.open || null,
      mods: plan.mods.map((m) => ({ ...m, def: defaultChoice(m, plan) })),
    },
    choice: chosen,
    pick,
    total: r.total,
    listings: r.listings.map((l) => ({ ...l, divine: toDivine(l.price, values) })),
    coinNames: await coinNames(r.listings),
    logged: !!(await poeCookie()),
    rates,
    url: pick ? null : tradeUrl(itemLang, league, r.id),
    at: r.at,
  };
}

const info = () => ({
  shortcut: settings.shortcut,
  shortcutLabel: shortcutLabel(settings.shortcut),
  shortcutActive: shortcutActive(),
  modsLabel: shortcutLabel(settings.modsShortcut),
  modsActive: shortcutActive("modsShortcut"),
  priceLabel: shortcutLabel(settings.priceShortcut),
  priceActive: shortcutActive("priceShortcut"),
  lang: settings.lang,
  filterCopy: settings.filterCopy,
  autostart: settings.autostart,
  version: VERSION,
});

// Toda resposta vira {ok, data} ou {ok: false, error} com texto em portugues
function handle(name, fn) {
  ipcMain.handle(name, async (event, ...args) => {
    if (!win || event.sender !== win.webContents) return { ok: false, error: say(settings.lang, "Pedido recusado.") };
    try {
      return { ok: true, data: await fn(...args) };
    } catch (e) {
      return { ok: false, error: say(settings.lang, e.message) };
    }
  });
}

handle("index", async () => {
  if (!wiki.index) {
    try {
      await ready;
    } catch {
      ready = wiki.init();
      await ready;
    }
  }
  return wiki.index;
});
handle("page", (value, force) => wiki.getPage(value, force === true));
handle("level", (value, id, level) => wiki.getLevel(value, id, level));
handle("modCats", () => categoryList(wiki.index ? wiki.index.entries : []));
handle("mods", async (id, force, withItem) => {
  const data = await wiki.getMods(id, force === true);
  return { ...data, found: withItem === true && lastItem ? matchMods(lastItem, data.sections) : [] };
});
handle("pasteItem", async (to) => ({ ...describeItem(await clipText()), to: to === "price" ? "price" : "mods" }));
handle("leagues", async () => {
  const { data, name } = await leagueNow();
  return { list: data.list, current: name, old: !!data.old };
});
handle("setLeague", async (name) => {
  const { data } = await leagueNow();
  if (!data.list.some((l) => l.name === name)) throw new Error("Liga desconhecida.");
  settings.league = name;
  saveSettings();
  return name;
});
handle("price", (force) => priceNow(force === true));
handle("trade", (choice) => tradeNow(choice));
// Conta do PoE e viagem ao hideout
handle("account", () => accountInfo());
handle("login", () => login());
handle("logout", () => logout());
handle("market", (action, arg) => marketDo(String(action), arg));
handle("searches", (action, arg) => searchesDo(String(action), arg));
handle("travel", async (token, cont) => {
  try {
    return await trade.travel(token, cont);
  } catch (e) {
    if (e.login && settings.account) {
      settings.account = "";
      saveSettings();
    }
    throw e;
  }
});
// Aba Economia: uma categoria inteira do poe.ninja
handle("economy", async (type, force) => {
  const cat = ALL.get(type);
  if (!cat) throw new Error("Categoria desconhecida.");
  const { name, league } = await leagueNow();
  const data = await prices.category(name, type, force === true);
  return {
    league: name, type, kind: cat.kind, rates: data.rates, savedAt: data.savedAt, old: !!data.old,
    page: ninjaPage(league.url, cat.page),
    lines: data.lines.map((l) => ({ ...l, url: ninjaUrl(league.url, cat.page, l.details) })),
  };
});
// Botao "Trade" da Economia: busca o unico pelo nome e abre no site
handle("tradeOpen", async (u) => {
  const ok = (s) => typeof s === "string" && s.length > 0 && s.length <= 120;
  if (!u || !ok(u.name) || (u.base && !ok(u.base))) throw new Error("Item inválido.");
  const { name: league } = await leagueNow();
  const r = await trade.search(league, buildQuery({ unique: { name: u.name, base: u.base || "" }, mods: [] }));
  const url = tradeUrl(settings.lang, league, r.id);
  if (!url) throw new Error("Não consegui montar o link do trade.");
  await shell.openExternal(url);
  hide(false);
  return r.total;
});
handle("autoRefresh", async () => {
  await ready;
  return wiki.refreshIfOld();
});
handle("refresh", async () => {
  await wiki.refreshAll();
  return wiki.index;
});
handle("info", () => {
  // A tela abriu e respondeu: a versao baixada pelo atualizador esta boa
  if (globalThis.CHACAL) globalThis.CHACAL.confirm();
  return info();
});
handle("autostart", (on) => {
  settings.autostart = on === true;
  saveSettings();
  setAutostart(settings.autostart);
  return settings.autostart;
});
handle("lang", (lang) => {
  settings.lang = lang === "pt" ? "pt" : "en";
  saveSettings();
  if (tray) updateTray();
  marketLang();
});
handle("shortcut", (next, which) => {
  const key = KEYS[which] ? which : "shortcut";
  if (typeof next !== "string" || !SHORTCUT.test(next)) throw new Error("Use uma tecla de F1 a F24, ou Ctrl/Alt com outra tecla.");
  const other = Object.keys(KEYS).find((k) => k !== key && settings[k] === next);
  if (other) throw new Error(`Esse atalho já é o ${KEY_NAMES[other]}.`);
  const cmd = commandsView().find((c) => c.key === next);
  if (cmd) throw new Error(`Essa tecla já é do comando "${cmd.regexName || cmd.name || cmd.text}".`);
  if (next === settings[key] && shortcutActive(key)) return info();
  const old = settings[key];
  let ok = false;
  try {
    ok = globalShortcut.register(next, action(key));
  } catch {}
  if (!ok) throw new Error("Esse atalho já está em uso por outro programa.");
  if (next !== old) globalShortcut.unregister(old);
  settings[key] = next;
  saveSettings();
  updateTray();
  return info();
});
// ---------- Aba Regex e comandos ----------
handle("regexInfo", async (kind, type) => ({ ...(await regexTab.info(String(kind), String(type || ""))), lang: regexLang(), saved: regexTab.list() }));
handle("regexBuild", (kind, type, spec) => regexTab.build(String(kind), String(type || ""), spec, regexLang().lang));
// Waystones -> Mercado: cria a busca no trade e devolve o endereco dela
handle("regexMarket", async (spec) => {
  const { body, missing } = await regexTab.market(spec, await trade.statIndex("en"));
  const { name: league } = await leagueNow();
  const r = await trade.search(league, body, false);
  return { url: tradeUrl(settings.lang, league, r.id), missing };
});
handle("regexLang", (lang) => {
  settings.regexLang = lang === "pt" || lang === "en" ? lang : "";
  saveSettings();
  return regexLang();
});
handle("regexSaved", async (act, arg) => {
  if (act === "save") return regexTab.save(arg || {}, regexLang().lang);
  if (act === "remove") {
    const id = String(arg);
    settings.commands = settings.commands.filter((c) => c.regex !== id); // a tecla dela vai junto
    saveSettings();
    if (gameFront) takeCommandKeys();
    return { list: regexTab.remove(id) };
  }
  if (act === "text") return regexTab.textOf(String(arg), regexLang().lang);
  return { list: regexTab.list() };
});
// Cola a busca no campo que estiver na tela do jogo (bau, loja...). "nogame" = o jogo nao esta aberto
handle("regexFind", async (text) => {
  const t = String(text || "").slice(0, 1000);
  if (!t) throw new Error("Marque alguma coisa primeiro.");
  if (!game.available() || !game.gameOpen()) return "nogame";
  const ok = await typeInGame(async () => {
    if (!(await game.focusGame())) return false;
    if (win.isVisible()) win.hide();
    focus.forget();
    return game.searchItems(t, clip);
  });
  return ok ? "ok" : "nogame";
});
handle("commands", (act, arg) => {
  let list = commandList();
  const a = arg || {};
  const at = list.findIndex((c) => c.id === a.id);
  if (act === "add") {
    if (list.length >= commands.MAX) throw new Error("Limite de 40 comandos: remova algum antes.");
    const id = "c" + Date.now().toString(36);
    if (a.regex) {
      if (!regexTab.list().some((s) => s.id === a.regex)) throw new Error("Essa regex salva não existe mais.");
      if (!list.some((c) => c.regex === a.regex)) list.push({ id, regex: a.regex, key: "" });
    } else {
      const text = commands.cleanText(a.text);
      if (!text) throw new Error("Escreva o comando.");
      if (!commands.plan(text)) throw new Error("Use @last só no começo ou no fim do comando.");
      list.push({ id, text, name: String(a.name || ""), key: "" });
    }
  } else if (act !== "list") {
    if (at < 0) throw new Error("Comando não encontrado.");
    // Os que ja vem prontos so perdem a tecla
    if (act === "remove") list[at].builtin ? (list[at].key = "") : list.splice(at, 1);
    if (act === "key") {
      const key = a.key;
      if (typeof key !== "string" || !SHORTCUT.test(key)) throw new Error("Use uma tecla de F1 a F24, ou Ctrl/Alt com outra tecla.");
      const mine = Object.keys(KEYS).find((k) => settings[k] === key);
      if (mine) throw new Error(`Esse atalho já é o ${KEY_NAMES[mine]}.`);
      const other = commandsView().find((c, i) => i !== at && c.key === key);
      if (other) throw new Error(`Essa tecla já é do comando "${other.regexName || other.name || other.text}".`);
      // Confere se outro programa ja usa (liga e desliga na hora)
      let free = commandKeys.includes(key);
      if (!free) {
        try {
          free = globalShortcut.register(key, () => {});
        } catch {}
        if (free) globalShortcut.unregister(key);
      }
      if (!free) throw new Error("Esse atalho já está em uso por outro programa.");
      list[at].key = key;
    }
  }
  if (act !== "list") {
    settings.commands = commands.toSave(list);
    saveSettings();
    if (gameFront) takeCommandKeys();
  }
  return { list: commandsView(), saved: regexTab.list().map((s) => ({ id: s.id, name: s.name })) };
});
// ---------- Aba Filtro ----------
// Filtros do PoE2: os online (copia que o jogo guarda) e os .filter da pasta do jogo.
// O app so le esses arquivos e grava um filtro novo "Chacal - <nome>.filter" na mesma pasta.
const poeDir = () => path.join(app.getPath("documents"), "My Games", "Path of Exile 2");
const OUT_PREFIX = "Chacal - ";
const FILE_OK = /^[^\\/:*?"<>|\r\n]{1,120}$/;
const filterStateFile = () => path.join(app.getPath("userData"), "filtro.json");
let filterBase = null; // {id, name, text, model, mtime}
// O arquivo do filtro aberto mudou no disco (o FilterBlade atualizou com o app aberto)?
function filterChanged() {
  try {
    return !!filterBase && fs.statSync(filterPath(filterBase.id)).mtimeMs !== filterBase.mtime;
  } catch {
    return false;
  }
}
// Antes de gravar: le de novo se mudou, para nunca salvar por cima de uma versao velha
function filterReread() {
  if (!filterChanged()) return;
  const file = filterPath(filterBase.id);
  const mtime = fs.statSync(file).mtimeMs;
  const text = fs.readFileSync(file, "utf8");
  const model = lootfilter.buildModel(lootfilter.parseFilter(text), gearBases());
  if (!model.items.size) throw new Error("Esse filtro não tem itens que o app saiba ajustar.");
  filterBase = { ...filterBase, text, model, mtime };
}

// Estado da aba: ultima base e os ajustes de cada filtro base ({id: ajustes}).
// Versoes antigas guardavam um conjunto so: ele fica com a base que estava escolhida.
const BASE_ID = /^(online|local):[^\\/:*?"<>|\r\n]{1,120}$/;
function filterState() {
  try {
    const s = JSON.parse(fs.readFileSync(filterStateFile(), "utf8"));
    const base = typeof s.base === "string" && BASE_ID.test(s.base) ? s.base : "";
    const byBase = {};
    if (s.byBase && typeof s.byBase === "object") {
      for (const [id, ov] of Object.entries(s.byBase).slice(0, 100)) if (BASE_ID.test(id)) byBase[id] = lootfilter.cleanOverrides(ov);
    } else if (base && s.overrides) byBase[base] = lootfilter.cleanOverrides(s.overrides);
    return { base, byBase };
  } catch {
    return { base: "", byBase: {} };
  }
}
function writeFilterState(st) {
  const tmp = filterStateFile() + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify({ base: st.base, byBase: st.byBase }));
  fs.renameSync(tmp, filterStateFile());
}

function filterList() {
  const dir = poeDir();
  const list = [];
  try {
    for (const f of fs.readdirSync(path.join(dir, "OnlineFilters"))) {
      if (!FILE_OK.test(f)) continue;
      try {
        const head = fs.readFileSync(path.join(dir, "OnlineFilters", f), "utf8").slice(0, 2000);
        if (!/#realm:poe2/i.test(head)) continue; // so PoE2
        const m = /^#name:(.*)$/m.exec(head);
        list.push({ id: "online:" + f, name: (m ? m[1].trim() : f).slice(0, 80), online: true });
      } catch {}
    }
  } catch {}
  try {
    for (const f of fs.readdirSync(dir)) {
      if (!/\.filter$/i.test(f) || f.startsWith(OUT_PREFIX) || !FILE_OK.test(f)) continue;
      list.push({ id: "local:" + f, name: f.replace(/\.filter$/i, "").slice(0, 80), online: false });
    }
  } catch {}
  return list;
}

function filterPath(id) {
  const m = /^(online|local):(.+)$/.exec(String(id));
  if (!m || !FILE_OK.test(m[2]) || !filterList().some((f) => f.id === id)) throw new Error("Filtro não encontrado na pasta do jogo.");
  return m[1] === "online" ? path.join(poeDir(), "OnlineFilters", m[2]) : path.join(poeDir(), m[2]);
}

const outName = (name) => OUT_PREFIX + (String(name).replace(/[^\w ()+-]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) || "Filtro") + ".filter";

function filterLoad(id) {
  const list = filterList();
  const info = list.find((f) => f.id === id);
  if (!info) throw new Error("Filtro não encontrado na pasta do jogo.");
  const mtime = fs.statSync(filterPath(id)).mtimeMs;
  const text = fs.readFileSync(filterPath(id), "utf8");
  const parsed = lootfilter.parseFilter(text);
  const model = lootfilter.buildModel(parsed, gearBases());
  if (!model.items.size) throw new Error("Esse filtro não tem itens que o app saiba ajustar.");
  filterBase = { id, name: info.name, text, model, mtime };
  const state = filterState();
  if (state.base !== id) {
    try {
      writeFilterState({ ...state, base: id });
    } catch {}
  }
  // Nome em portugues vem da lista do poe2db
  const pt = new Map();
  for (const e of wiki.index ? wiki.index.entries : []) if (e[1] && e[2] && e[2] !== e[1]) pt.set(e[1], e[2]);
  const items = [...model.items.values()].map((it) => {
    const out = { name: it.name, pt: pt.get(it.name) || "", cat: it.cat, type: it.type, tier: it.tier, show: it.show, style: it.style };
    if (it.gear && it.gear.base) {
      // Base de equipamento: fica dentro do tipo (Luvas · Raro) e aparece na busca
      const r = RAR_NAMES[it.gear.rarity];
      Object.assign(out, { label: it.gear.base, pt: pt.get(it.gear.base) || it.gear.base, grp: it.group, rar: r, ord: it.ord, sub: true, hl: it.hl });
      const bi = baseLv[it.gear.base];
      if (bi) Object.assign(out, { lv: bi[0] || 0, def: bi[1] || "" });
    } else if (it.gear) {
      const r = RAR_NAMES[it.gear.rarity];
      Object.assign(out, { label: `${r[1]} ${it.gear.cls}`, pt: `${classPt(it.gear.cls)} · ${r[0]}`, ord: it.ord, group: true });
    } else if (it.way) Object.assign(out, { label: `Waystone tier ${it.way}`, pt: `Pedra-guia nível ${it.way}`, ord: it.ord, group: true });
    return out;
  });
  // Filtro base mais novo que o gerado (o FilterBlade atualizou): avisa para salvar de novo
  let stale = false;
  try {
    const outFile = path.join(poeDir(), outName(info.name));
    stale = fs.existsSync(outFile) && fs.statSync(filterPath(id)).mtimeMs > fs.statSync(outFile).mtimeMs;
  } catch {}
  return {
    base: { id, name: info.name, online: info.online },
    out: outName(info.name),
    stale,
    items,
    tiers: Object.fromEntries(model.tiers),
    overrides: state.byBase[id] || {},
  };
}

// Bases de cada tipo de equipamento e itens que o filtro cita so pela classe (lista do poe2db, so PoE2): classe -> [nome em ingles]
function gearBases() {
  const out = new Map();
  for (const e of wiki.index ? wiki.index.entries : []) {
    if (!(lootfilter.GEAR.includes(e[3]) || lootfilter.BY_CLASS.includes(e[3])) || !e[1]) continue;
    if (!out.has(e[3])) out.set(e[3], []);
    if (!out.get(e[3]).includes(e[1])) out.get(e[3]).push(e[1]);
  }
  return out;
}

const RAR_NAMES = { rare:["Raro", "Rare"], magic: ["Mágico", "Magic"], normal: ["Normal", "Normal"] };
const normName = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
// Nome da classe em portugues (lista do poe2db)
function classPt(cls) {
  const e = (wiki.index ? wiki.index.entries : []).find((x) => x[0] === cls.replace(/ /g, "_"));
  return (e && e[2]) || cls;
}
// Classe do item copiado (vem no idioma do jogo) -> nome da classe no filtro
function classEn(cls) {
  const want = normName(cls);
  if (lootfilter.GEAR.some((c) => normName(c) === want)) return lootfilter.GEAR.find((c) => normName(c) === want);
  const e = (wiki.index ? wiki.index.entries : []).find((x) => lootfilter.GEAR.includes(x[0].replace(/_/g, " ")) && [x[1], x[2]].some((n) => n && normName(n) === want));
  return e ? e[0].replace(/_/g, " ") : "";
}

// Leva os ajustes do filtro aberto para outro filtro e ja grava o "Chacal - <outro>.filter".
// mode "merge": por cima dos ajustes que o outro ja tinha; "replace": substitui tudo.
function filterPush(toId, raw, mode) {
  if (!filterBase) throw new Error("Escolha um filtro base primeiro.");
  if (toId === filterBase.id) throw new Error("Escolha outro filtro.");
  const info = filterList().find((f) => f.id === toId);
  if (!info) throw new Error("Filtro não encontrado na pasta do jogo.");
  const text = fs.readFileSync(filterPath(toId), "utf8");
  const model = lootfilter.buildModel(lootfilter.parseFilter(text), gearBases());
  if (!model.items.size) throw new Error("Esse filtro não tem itens que o app saiba ajustar.");
  const st = filterState();
  const mine = lootfilter.cleanOverrides(raw);
  const all = mode === "replace" ? mine : { ...(st.byBase[toId] || {}), ...mine };
  const out = lootfilter.makeFilter(text, model, lootfilter.cleanOverrides(all, model));
  const file = path.join(poeDir(), outName(info.name));
  const fresh = !fs.existsSync(file);
  fs.writeFileSync(file + ".tmp", out.text, "utf8");
  fs.renameSync(file + ".tmp", file);
  st.byBase[toId] = all;
  writeFilterState({ base: st.base, byBase: st.byBase });
  return { file: path.basename(file), name: info.name, sent: Object.keys(mine).length, total: Object.keys(all).length, fresh };
}

async function filterSave(raw, reload) {
  if (!filterBase) throw new Error("Escolha um filtro base primeiro.");
  filterReread();
  // A tela manda todos os ajustes (valem para qualquer base); no arquivo entram os que existem nesta base
  const all = lootfilter.cleanOverrides(raw);
  const { text, count } = lootfilter.makeFilter(filterBase.text, filterBase.model, lootfilter.cleanOverrides(all, filterBase.model));
  const file = path.join(poeDir(), outName(filterBase.name));
  const tmp = file + ".tmp";
  // Arquivo novo com o jogo aberto: o jogo so enxerga depois de abrir a lista de filtros dele
  const fresh = !fs.existsSync(file) && game.available() && game.gameOpen();
  fs.writeFileSync(tmp, text, "utf8");
  fs.renameSync(tmp, file);
  const st = filterState();
  st.byBase[filterBase.id] = all;
  writeFilterState({ base: filterBase.id, byBase: st.byBase });
  const out = { file: path.basename(file), count, reload: "" };
  // Recarrega no jogo com /itemfilter <nome> (o comando le o arquivo de novo e ja passa a usar ele)
  if (reload === true && fresh) out.reload = "new"; // o /itemfilter falharia: a tela explica o passo no jogo
  else if (reload === true) {
    if (!game.available() || !(await game.focusGame())) out.reload = "nogame";
    else {
      typing = true;
      try {
        if (win.isVisible()) win.hide(); // o jogo ja esta na frente: a Wiki sai da frente dele
        focus.forget();
        const ok = await game.chatCommand("/itemfilter " + out.file.replace(/\.filter$/i, ""), { readText: clipText, writeText: (t) => clipboard.writeText(t) });
        out.reload = ok ? "ok" : "nogame";
      } finally {
        clipSeq = game.sequence();
        typing = false;
      }
    }
  }
  return out;
}

// Icones dos itens: vem das listas do poe.ninja (as mesmas da aba Economia)
const ICON_TYPES = ["Currency", "Fragments", "Essences", "Ritual", "Delirium", "Breach", "Abyss", "UncutGems", "LineageSupportGems", "SoulCores", "Runes", "Expedition", "Verisium", "Idols"];
async function filterIcons(type) {
  if (!ICON_TYPES.includes(type)) throw new Error("Categoria desconhecida.");
  const { name } = await leagueNow();
  const data = await prices.category(name, type);
  const out = {};
  for (const l of data.lines) if (l.name && l.icon) out[l.name] = l.icon;
  return out;
}

// Filtro que o jogo esta usando (Opcoes > Jogo > Filtro de itens): o jogo anota no config dele
function gameFilter(list) {
  let v = "";
  try {
    const m = /^item_filter=(.*)$/m.exec(fs.readFileSync(path.join(poeDir(), "poe2_production_Config.ini"), "utf8"));
    v = m ? m[1].trim() : "";
  } catch {}
  if (!v || !FILE_OK.test(v)) return "";
  if (list.some((f) => f.id === "online:" + v)) return "online:" + v;
  const file = /\.filter$/i.test(v) ? v : v + ".filter";
  if (list.some((f) => f.id === "local:" + file)) return "local:" + file;
  // Um filtro gerado pelo app ("Chacal - X"): a base dele
  const base = list.find((f) => outName(f.name).toLowerCase() === file.toLowerCase());
  return base ? base.id : "";
}

// Aviso de versao nova (GitHub): "0.9.15" ou null
handle("newVersion", () => updates.check());
// {version, light: da para atualizar com um clique, failed: ja tentou e nao abriu neste PC} ou null
handle("updateInfo", async () => {
  const version = await updates.check();
  return version ? updater.info(version) : null;
});
// Baixa a versao nova e abre o app de novo nela. A versao vem do GitHub, nunca da tela.
handle("updateRun", async () => {
  const version = await updates.check();
  if (!version) throw new UpdateError("Você já está na versão mais nova.");
  try {
    await updater.run(version);
  } catch (e) {
    logError("atualizacao", e.cause || e);
    throw e;
  }
  setTimeout(() => {
    app.relaunch({ args: process.argv.slice(1).filter((a) => a !== HIDDEN) });
    app.quit();
    setTimeout(() => app.exit(0), 3000); // se alguma janela segurar o fechamento
  }, 700);
  return version;
});

handle("filterList", () => {
  const list = filterList();
  const st = filterState();
  // Quantos ajustes cada filtro tem (para "Copiar ajustes de…")
  for (const f of list) f.count = Object.keys(st.byBase[f.id] || {}).length;
  return { list, base: st.base, active: gameFilter(list), changed: filterChanged(), folder: fs.existsSync(poeDir()) };
});
// Ajustes salvos de outro filtro, para copiar para o filtro aberto
handle("filterOverrides", (id) => {
  const ov = filterState().byBase[String(id)];
  return ov ? lootfilter.cleanOverrides(ov) : {};
});
handle("filterLoad", (id) => filterLoad(String(id)));
handle("filterSave", (overrides, reload) => filterSave(overrides, reload === true));
handle("filterPush", (toId, overrides, mode) => filterPush(String(toId), overrides, mode === "replace" ? "replace" : "merge"));
handle("filterCopy", (on) => {
  settings.filterCopy = on === true;
  saveSettings();
  return settings.filterCopy;
});
handle("filterIcons", (type) => filterIcons(String(type)));
handle("filterFolder", () => {
  const file = filterBase ? path.join(poeDir(), outName(filterBase.name)) : "";
  if (file && fs.existsSync(file)) shell.showItemInFolder(file);
  else shell.openPath(poeDir());
});
handle("hide", () => hide());
handle("copy", (text) => clipboard.writeText(String(text).slice(0, 500)));
handle("open", async (target) => {
  // So abre os dois canais, uma pagina da lista do poe2db, a pagina de um item no poe.ninja ou uma busca do trade
  let url = null;
  if (CHANNELS.includes(target)) url = target;
  else if (target === "poe2db") url = "https://poe2db.tw/us/";
  else if (target === "paypal") url = PAYPAL_PAGE;
  else if (target === "releases") url = RELEASES;
  else if (typeof target === "string" && (NINJA_PAGE.test(target) || TRADE_PAGE.test(target))) url = target;
  else if (wiki.known.has(target)) url = wiki.url(target, settings.lang === "pt" ? "pt" : "us");
  if (!url) throw new Error("Link não permitido.");
  await shell.openExternal(url);
  hide(false); // o navegador fica na frente
});

app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("window-all-closed", () => {});
