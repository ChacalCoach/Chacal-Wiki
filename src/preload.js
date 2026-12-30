"use strict";
const { contextBridge, ipcRenderer } = require("electron");

async function call(name, ...args) {
  const r = await ipcRenderer.invoke(name, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

contextBridge.exposeInMainWorld("wiki", {
  index: () => call("index"),
  page: (value, force) => call("page", value, force),
  level: (value, id, level) => call("level", value, id, level),
  modCats: () => call("modCats"),
  mods: (id, force, withItem) => call("mods", id, force, withItem),
  pasteItem: (to) => call("pasteItem", to),
  leagues: () => call("leagues"),
  setLeague: (name) => call("setLeague", name),
  price: (force) => call("price", force),
  trade: (choice) => call("trade", choice),
  economy: (type, force) => call("economy", type, force),
  tradeOpen: (u) => call("tradeOpen", u),
  account: () => call("account"),
  login: () => call("login"),
  logout: () => call("logout"),
  travel: (token, cont) => call("travel", token, cont),
  market: (action, arg) => call("market", action, arg),
  searches: (action, arg) => call("searches", action, arg),
  regexInfo: (kind, type) => call("regexInfo", kind, type),
  regexBuild: (kind, type, spec) => call("regexBuild", kind, type, spec),
  regexMarket: (spec) => call("regexMarket", spec),
  regexSaved: (action, arg) => call("regexSaved", action, arg),
  regexLang: (lang) => call("regexLang", lang),
  regexFind: (text) => call("regexFind", text),
  commands: (action, arg) => call("commands", action, arg),
  onAccount: (fn) => {
    ipcRenderer.on("account", () => fn());
  },
  refresh: () => call("refresh"),
  autoRefresh: () => call("autoRefresh"),
  info: () => call("info"),
  setAutostart: (on) => call("autostart", on),
  newVersion: () => call("newVersion"),
  updateInfo: () => call("updateInfo"),
  updateRun: () => call("updateRun"),
  onUpdate: (fn) => {
    ipcRenderer.on("update", (_e, percent) => fn(percent));
  },
  setLang: (lang) => call("lang", lang),
  setShortcut: (s, which) => call("shortcut", s, which),
  filterList: () => call("filterList"),
  filterLoad: (id) => call("filterLoad", id),
  filterSave: (overrides, reload) => call("filterSave", overrides, reload),
  filterCopy: (on) => call("filterCopy", on),
  filterOverrides: (id) => call("filterOverrides", id),
  filterPush: (toId, overrides, mode) => call("filterPush", toId, overrides, mode),
  onFilterItem: (fn) => {
    ipcRenderer.on("filterItem", (_e, r) => fn(r));
  },
  filterIcons: (type) => call("filterIcons", type),
  filterFolder: () => call("filterFolder"),
  hide: () => call("hide"),
  copy: (text) => call("copy", text),
  open: (target) => call("open", target),
  onItem: (fn) => {
    ipcRenderer.on("item", (_e, r) => fn(r));
  },
  onTabKey: (fn) => {
    ipcRenderer.on("tabKey", (_e, to) => fn(to));
  },
  onShown: (fn) => {
    ipcRenderer.on("shown", () => fn());
  },
});
