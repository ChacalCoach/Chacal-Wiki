"use strict";
// Idioma do app: PT-BR ou EN-US. Um so idioma para tudo (tela, Wiki, Mods, Economia, Price Check).
// "lang" fica no app.js ("pt" ou "en"); estas funcoes so leem na hora de desenhar.

const L = (pt, en) => (lang === "en" ? en : pt);
const LOCALE = () => (lang === "en" ? "en-US" : "pt-BR");

// Grupos e listas da aba Mods (os nomes internos sao em portugues)
const GROUP_EN = {
  "Armas de uma mão": "One-handed weapons", "Armas de duas mãos": "Two-handed weapons", "Mão secundária": "Off-hand",
  Acessórios: "Accessories", Elmos: "Helmets", Peitorais: "Body armours", Luvas: "Gloves", Botas: "Boots", Joias: "Jewels",
  "Frascos e patuás": "Flasks and charms", Waystones: "Waystones", Tábuas: "Tablets", Relíquias: "Relics",
};
const groupName = (g) => L(g, GROUP_EN[g] || g);
const SECTION_EN = {
  normal: "Normal", desecrated: "Desecrated", essence: "Essence", perfect_essence: "Perfect essence and alloys", corrupted: "Corrupted", bloodmark: "Bloodmarks",
  corruption_upgrade: "Orb of Sacrifice", liquid: "Liquid emotions", breach_caster: "Genesis Tree: caster", breach_minion: "Genesis Tree: minion",
  breach_otherworldly: "Otherworldly", socketable: "Runes and socketables", bonded: "Bonded mods",
};
const sectionName = (s) => L(s.title, SECTION_EN[s.key] || s.en || s.title);

// Textos fixos do index.html: [seletor, propriedade, pt, en]
const STATIC = [
  ["[data-tab=wiki] span", "text", "Wiki", "Wiki"],
  ["[data-tab=mods] span", "text", "Mods", "Mods"],
  ["[data-tab=eco] span", "text", "Economia", "Economy"],
  ["[data-tab=price] span", "text", "Price Check", "Price Check"],
  ["[data-tab=market] span", "text", "Mercado", "Market"],
  ["[data-tab=filtro] span", "text", "Filtro", "Filter"],
  ["[data-tab=regex] span", "text", "Regex", "Regex"],
  ["#rfind", "text", "Buscar no jogo", "Search in game"],
  ["#rfind", "title", "Abra o baú, a loja ou a mochila no jogo e clique aqui: o app cola a busca lá", "Open the stash, shop or inventory in game and click here: the app pastes the search there"],
  ["#rcopy", "text", "Copiar", "Copy"],
  ["#rmarket", "text", "Abrir no Mercado", "Open in Market"],
  ["#rmarket", "title", "Procura no trade waystones prontas com estes mesmos filtros", "Searches the trade for ready-made waystones with these same filters"],
  ["#mkupd", "text", "↻ Atualizar salva", "↻ Update saved"],
  ["#rclear", "text", "Limpar", "Clear"],
  ["#lbrlang", "text", "Jogo em", "Game in"],
  ["#lbrlang", "title", "A busca precisa sair no idioma em que o jogo está", "The search must be in the language the game uses"],
  ["#rroundt", "text", "Arredondar para 10", "Round to 10"],
  ["#lbrround", "title", "Troca 15 por 10, 28 por 20…: a busca fica bem menor", "Turns 15 into 10, 28 into 20…: the search gets much shorter"],
  ["#rcustom", "placeholder", "+ Texto próprio", "+ Custom text"],
  ["#rcustom", "aria-label", "Texto próprio, colocado no fim da busca", "Custom text, added to the end of the search"],
  ["#rsdt", "text", "Salvar regex", "Save regex"],
  ["#rsdlb", "text", "Nome", "Name"],
  ["#rsno", "text", "Cancelar", "Cancel"],
  ["#rsnew", "text", "Salvar como nova", "Save as new"],
  ["#cgeral", "text", "Geral", "General"],
  ["#ccmd", "text", "Comandos do jogo", "Game commands"],
  ["#cmdhelp", "text", "Uma tecla, um comando. Só funciona com o jogo na frente; nos outros programas a tecla continua normal.", "One key, one command. Only works with the game in front; in other programs the key works as usual."],
  ["#cmdtext", "placeholder", "Novo comando: /played", "New command: /played"],
  ["#cmdtext", "aria-label", "Novo comando", "New command"],
  ["#cmdadd", "text", "+ Adicionar", "+ Add"],
  ["#cmdaddrx", "text", "+ Tecla para busca", "+ Key for search"],
  ["#cmdsaved", "aria-label", "Regex salva", "Saved regex"],
  ["#cmdtip", "text", "@last é quem te mandou a última mensagem. Ex.: /invite @last ou @last já vou!", "@last is whoever sent you the last message. E.g. /invite @last or @last coming!"],
  ["#lbfbase", "text", "Base", "Base"],
  ["#ffolder", "text", "Abrir pasta", "Open folder"],
  ["#fmove", "text", "Levar ajustes para…", "Move changes to…"],
  ["#fmove", "title", "Leva os ajustes deste filtro para outro, ou copia de outro para este", "Moves this filter's changes to another one, or copies from another one to this"],
  ["#fcopyt", "text", "Ctrl+C no jogo abre aqui", "Ctrl+C in game opens here"],
  ["#lbfcopy", "title", "Com o mouse num item no jogo, Ctrl+C abre ele aqui para ajustar", "With the mouse on an item in game, Ctrl+C opens it here to adjust"],
  ["#fsave", "text", "Salvar no jogo", "Save to game"],
  ["#marcasub", "text", "GUIA & FERRAMENTAS", "GUIDE & TOOLS"],
  ["#mkback", "title", "Voltar", "Back"],
  ["#mkfwd", "title", "Avançar", "Forward"],
  ["#mkrel", "title", "Recarregar", "Reload"],
  ["#mkhome", "text", "Busca nova", "New search"],
  ["#mksaved", "aria-label", "Buscas salvas", "Saved searches"],
  ["#mkdel", "text", "Remover", "Remove"],
  ["#mkdel", "title", "Remove a busca salva escolhida na lista", "Removes the saved search picked in the list"],
  ["#mksdt", "text", "Salvar busca", "Save search"],
  ["#mksdlb", "text", "Nome da busca", "Search name"],
  ["#mksok", "text", "Salvar", "Save"],
  ["#mksno", "text", "Cancelar", "Cancel"],
  ["#lbmkzoom", "text", "Tamanho", "Size"],
  ["#mkzm", "aria-label", "Diminuir", "Smaller"],
  ["#mkzp", "aria-label", "Aumentar", "Bigger"],
  ["#mkext", "text", "Abrir no navegador ↗", "Open in browser ↗"],
  ["#mkload", "text", "Carregando o site do trade…", "Loading the trade site…"],
  ["#cfg", "title", "Configurações", "Settings"],
  ["#cfg", "aria-label", "Configurações", "Settings"],
  ["#x", "title", "Fechar (Esc)", "Close (Esc)"],
  ["#x", "aria-label", "Fechar", "Close"],
  ["#bk", "text", "← Voltar", "← Back"],
  ["#q", "placeholder", "Busque qualquer coisa: gema, único, moeda, monstro…", "Search anything: gem, unique, currency, monster…"],
  ["#q", "aria-label", "Buscar na wiki", "Search the wiki"],
  ["#mler", "text", "Ler item copiado", "Read copied item"],
  ["#mler", "title", "Lê o item que você copiou no jogo com Ctrl + Alt + C", "Reads the item you copied in game with Ctrl + Alt + C"],
  ["#lbtipo", "text", "Tipo", "Type"],
  ["#lbnivel", "text", "Nível do item", "Item level"],
  ["#mq", "placeholder", "Buscar mod: fire, cast speed, mana…", "Search mod: fire, cast speed, mana…"],
  ["#mq", "aria-label", "Buscar mod", "Search mod"],
  ["#mfoot .l1", "text", "Já está no item", "Already on the item"],
  ["#mfoot .l2", "text", "Melhor tier para esse nível", "Best tier for this level"],
  ["#mfoot .l3", "text", "Precisa de item com nível maior", "Needs a higher item level"],
  ["#mpeso", "text", "O peso compara mods da mesma lista; não é a chance exata.", "Weight compares mods in the same list; it is not the exact chance."],
  ["#matt", "text", "Atualizar lista", "Update list"],
  ["#enav", "aria-label", "Categorias", "Categories"],
  ["#eq", "placeholder", "Filtrar pelo nome (EN ou PT)", "Filter by name"],
  ["#eq", "aria-label", "Filtrar pelo nome", "Filter by name"],
  ["#lbshow", "text", "Mostrar", "Show"],
  ["#eshow option[value=auto]", "text", "Automático", "Auto"],
  ["#lbeliga", "text", "Liga", "League"],
  ["#eatt", "title", "Atualizar preços", "Refresh prices"],
  ["#lbconta", "text", "Conta do Path of Exile", "Path of Exile account"],
  ["#contatxt", "text", "Entre na sua conta para usar o botão \"Ir ao hideout\" nos anúncios do Price Check. O login é feito na página oficial da GGG; o app não vê a sua senha.", "Sign in to your account to use the \"Travel to hideout\" button on Price Check listings. You sign in on GGG's official page; the app never sees your password."],
  ["#eninja", "title", "Abrir esta lista no site do poe.ninja", "Open this list on the poe.ninja website"],
  ["#eatt", "aria-label", "Atualizar preços", "Refresh prices"],
  ["#pler", "text", "Ler item copiado", "Read copied item"],
  ["#pler", "title", "Lê o item que você copiou no jogo com Ctrl + Alt + C", "Reads the item you copied in game with Ctrl + Alt + C"],
  ["#lbpliga", "text", "Liga", "League"],
  ["footer .yt", "title", "YouTube do Chacal", "Chacal's YouTube"],
  ["footer .yt", "aria-label", "YouTube do Chacal", "Chacal's YouTube"],
  ["footer .tw", "title", "Twitch do Chacal", "Chacal's Twitch"],
  ["footer .tw", "aria-label", "Twitch do Chacal", "Chacal's Twitch"],
  ["#cafetxt", "text", "Doar o Café", "Buy me a coffee"],
  ["#att", "text", "Atualizar", "Update"],
  ["#att", "title", "Baixa a lista nova e renova as páginas quando você abrir", "Downloads the new list and refreshes pages when you open them"],
  ["#pixt", "text", "Doar o Café", "Buy me a coffee"],
  ["#pixmsg", "text", "Curtiu o app? Pague um café para o Chacal!", "Enjoying the app? Buy Chacal a coffee!"],
  ["#pixlb", "text", "Pix", "Pix (Brazil only)"],
  ["#copiar", "text", "Copiar chave Pix", "Copy Pix key"],
  ["#copiarpp", "text", "Copiar e-mail", "Copy e-mail"],
  ["#abrepp", "text", "Abrir o PayPal", "Open PayPal"],
  ["#ppdica", "text", "No PayPal, escolha Enviar e cole o e-mail (ele já fica copiado ao abrir).", "On PayPal, choose Send and paste the e-mail (it is copied when you open it)."],
  ["[data-close]", "text", "Fechar", "Close"],
  ["#cft", "text", "Configurações", "Settings"],
  ["#lbidioma", "text", "Idioma do app", "App language"],
  ["#lbatalhos", "text", "Atalhos", "Shortcuts"],
  ["#lbatalho", "text", "Abrir e fechar o app (Wiki)", "Open and close the app (Wiki)"],
  ["#atalho", "aria-label", "Atalho para abrir e fechar o app", "Shortcut to open and close the app"],
  ["#lbmodstecla", "text", "Mods", "Mods"],
  ["#modstecla", "aria-label", "Atalho dos Mods", "Mods shortcut"],
  ["#lbprecotecla", "text", "Price Check", "Price Check"],
  ["#precotecla", "aria-label", "Atalho do Price Check", "Price Check shortcut"],
  ["#lbautostart", "text", "Abrir junto com o Windows", "Start with Windows"],
  ["#lbautostart", "title", "O app abre escondido, só com o ícone perto do relógio", "The app starts hidden, with just the icon near the clock"],
  ["#lbcliga", "text", "Liga dos preços", "Price league"],
  ["#ajuda", "text", "Clique no campo e aperte a tecla nova. No jogo, os atalhos dos Mods e do Price Check copiam o item embaixo do mouse (Ctrl + tecla dos detalhes + C, uma vez por aperto). Eles só apertam essas teclas com o PoE2 na frente.", "Click a field and press the new key. In game, the Mods and Price Check shortcuts copy the item under the mouse (Ctrl + details key + C, once per press). They only press these keys when PoE2 is in front."],
  ["#cred", "text", "Dados e textos: PoE2DB (poe2db.tw), conteúdo da wiki em CC BY-NC-SA 3.0, salvo indicação do site. Preços: poe.ninja e trade oficial do PoE2. Tabela de bases: Exiled Exchange 2 (MIT). Ícones do rodapé: Font Awesome Free (CC BY 4.0). Path of Exile 2 e suas imagens são da Grinding Gear Games. Este app não é oficial nem tem ligação com a GGG.", "Data and texts: PoE2DB (poe2db.tw), wiki content under CC BY-NC-SA 3.0 unless the site says otherwise. Prices: poe.ninja and the official PoE2 trade site. Base table: Exiled Exchange 2 (MIT). Footer icons: Font Awesome Free (CC BY 4.0). Path of Exile 2 and its images belong to Grinding Gear Games. This app is not official and is not affiliated with GGG."],
  ["#abrepoe2db", "text", "Abrir o poe2db", "Open poe2db"],
];

// Credito do rodape: muda com a aba (Wiki e Mods = PoE2DB, Economia = poe.ninja, Price Check = trade oficial ou poe.ninja)
const SOURCES = {
  poe2db: ["Fonte: PoE2DB (poe2db.tw)", "Source: PoE2DB (poe2db.tw)"],
  ninja: ["Fonte: poe.ninja", "Source: poe.ninja"],
  trade: ["Fonte: site oficial de trade do Path of Exile", "Source: official Path of Exile trade website"],
  filtro: ["Fonte: seu filtro, na pasta do jogo", "Source: your filter, in the game folder"],
};
let sourceKind = "poe2db";
function setSource(kind) {
  if (SOURCES[kind]) sourceKind = kind;
  const el = document.getElementById("fonte");
  if (el) el.textContent = L(...SOURCES[sourceKind]);
}

function applyStatic() {
  setSource();
  document.documentElement.lang = LOCALE();
  for (const [sel, prop, pt, en] of STATIC) {
    for (const el of document.querySelectorAll(sel)) {
      if (prop === "text") el.textContent = L(pt, en);
      else el.setAttribute(prop, L(pt, en));
    }
  }
}
