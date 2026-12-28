"use strict";
// Guarda a janela que estava na frente (o jogo) e devolve o foco a ela.
// blur() ou minimize() do Electron nao bastam: com dois monitores, o foco
// pode ir para a barra de tarefas ou para outra janela.
let api = null;
try {
  const user32 = require("./native").load("user32.dll");
  api = {
    get: user32.func("intptr_t __stdcall GetForegroundWindow()"),
    set: user32.func("bool __stdcall SetForegroundWindow(intptr_t hWnd)"),
    exists: user32.func("bool __stdcall IsWindow(intptr_t hWnd)"),
  };
} catch (e) {
  console.error("Controle de foco indisponível:", e.message);
}

let previous = null;

module.exports = {
  available: () => !!api,
  // own = janela da propria Wiki: nunca guardar ela como se fosse o jogo
  remember(own) {
    const hwnd = api ? api.get() : null;
    previous = hwnd && BigInt(hwnd) !== own.readBigInt64LE() ? hwnd : null;
  },
  forget() {
    previous = null;
  },
  restore() {
    const hwnd = previous;
    previous = null;
    return !!(api && hwnd && api.exists(hwnd) && api.set(hwnd));
  },
};
