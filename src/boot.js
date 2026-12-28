"use strict";
// Primeiro arquivo que roda: escolhe entre a versao que veio com o programa e uma mais nova baixada
// pelo atualizador. Se a baixada nao abrir, marca ela e volta sozinho para a anterior.
const path = require("path");
const { app } = require("electron");
const { Store, BASE } = require("./updater");

const ROOT = path.join(__dirname, "..");
const WAIT_MS = 60000; // tempo para a tela da versao nova responder

function boot() {
  let store = null, version = null;
  try {
    store = new Store({ dir: path.join(app.getPath("userData"), "versoes"), bundled: require("../package.json").version });
    // Rodando pelo codigo (npm start): sempre o codigo desta pasta
    if (app.isPackaged) do version = store.pick();
    while (version && !store.opening(version));
  } catch {
    version = null;
  }
  globalThis.CHACAL = { root: ROOT, base: BASE, store, confirm: () => {} };
  if (!version) return require("./main");

  const giveUp = (why) => {
    console.error(`Versao ${version} nao abriu: ${(why && why.stack) || why}`);
    try {
      store.fail(version);
      require("fs").appendFileSync(path.join(app.getPath("userData"), "erros.log"), `[${new Date().toISOString()}] atualizacao ${version}: ${(why && why.stack) || why}\n`);
    } catch {}
    app.relaunch();
    app.exit(0);
  };
  let timer = null;
  if (!store.state().ok.includes(version)) timer = setTimeout(() => giveUp("a tela nao respondeu"), WAIT_MS);
  globalThis.CHACAL.confirm = () => {
    clearTimeout(timer);
    globalThis.CHACAL.confirm = () => {};
    try {
      store.confirm(version);
    } catch {}
  };
  try {
    require(path.join(store.file(version), "src", "main.js"));
  } catch (e) {
    giveUp(e);
  }
}

// O app ja esta aberto: so avisa ele (a tentativa nao conta)
if (!app.requestSingleInstanceLock()) app.quit();
else boot();
