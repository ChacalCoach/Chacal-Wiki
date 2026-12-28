"use strict";
// O koffi (fala com o Windows) tem um arquivo .node que fica sempre na pasta do programa.
// Numa versao baixada pelo atualizador, ele vem de la, e nao do arquivo da versao nova.
const path = require("path");
const root = globalThis.CHACAL && globalThis.CHACAL.root;
module.exports = require(root ? path.join(root, "node_modules", "koffi") : "koffi");
