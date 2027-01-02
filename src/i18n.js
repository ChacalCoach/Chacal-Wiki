"use strict";
// Mensagens do motor em ingles. O motor escreve em portugues; com o app em EN, troca aqui antes de mostrar.

const FIXED = {
  "Pedido recusado.": "Request refused.",
  "Não achei um item copiado do jogo. No jogo, deixe o mouse no item e aperte Ctrl + Alt + C.": "No item copied from the game. In game, hover the item and press Ctrl + Alt + C.",
  "Não achei um item embaixo do mouse. Tente de novo com o mouse no item ou escolha na lista.": "No item under the mouse. Try again with the mouse on the item or pick from the list.",
  "Não achei um item embaixo do mouse. Tente de novo com o mouse no item.": "No item under the mouse. Try again with the mouse on the item.",
  "Nenhum item lido ainda.": "No item read yet.",
  "Não achei o nome em inglês deste item, e o trade busca pelo nome em inglês.": "Could not find this item's English name, and the trade site searches by English name.",
  "Não reconheci o tipo deste item para buscar no trade.": "Could not recognize this item type to search the trade site.",
  "O trade mudou o formato da lista de itens.": "The trade site changed the item list format.",
  "Não reconheci a base deste item único.": "Could not recognize the base of this unique item.",
  "Liga desconhecida.": "Unknown league.",
  "Categoria desconhecida.": "Unknown category.",
  "Filtro não encontrado na pasta do jogo.": "Filter not found in the game folder.",
  "Esse filtro não tem itens que o app saiba ajustar.": "This filter has no items the app can adjust.",
  "Escolha um filtro base primeiro.": "Pick a base filter first.",
  "Escolha um tipo de item.": "Pick an item type.",
  "Marque alguma coisa primeiro.": "Pick something first.",
  "Limite de 100 regex salvas: remova alguma antes.": "Limit of 100 saved regexes: remove one first.",
  "Essa regex salva não existe mais.": "This saved regex no longer exists.",
  "Escreva o comando.": "Type the command.",
  "Comando não encontrado.": "Command not found.",
  "Limite de 40 comandos: remova algum antes.": "Limit of 40 commands: remove one first.",
  "Use @last só no começo ou no fim do comando.": "Use @last only at the start or at the end of the command.",
  "Escolha outro filtro.": "Pick another filter.",
  "O trade não aceita tantos mods numa busca. Tire alguns ou entre na sua conta pela engrenagem (aumenta o limite).": "The trade does not accept this many mods in one search. Remove some or log in from the gear (raises the limit).",
  "Essa busca salva não existe mais.": "This saved search no longer exists.",
  "Faça uma busca no site antes de salvar.": "Do a search on the site before saving.",
  "Dê um nome para a busca.": "Give the search a name.",
  "Limite de 100 buscas salvas: remova alguma antes.": "Limit of 100 saved searches: remove one first.",
  "Item inválido.": "Invalid item.",
  "Não consegui montar o link do trade.": "Could not build the trade link.",
  "Use uma tecla de F1 a F24, ou Ctrl/Alt com outra tecla.": "Use a key from F1 to F24, or Ctrl/Alt with another key.",
  "Esse atalho já está em uso por outro programa.": "This shortcut is already used by another program.",
  "Link não permitido.": "Link not allowed.",
  "O poe.ninja mudou o formato dos preços.": "poe.ninja changed its price format.",
  "O poe.ninja mudou a moeda base dos preços.": "poe.ninja changed its base currency.",
  "O poe.ninja pediu uma pausa. Tente de novo em alguns minutos.": "poe.ninja asked for a break. Try again in a few minutes.",
  "Sem conexão com o poe.ninja.": "No connection to poe.ninja.",
  "O poe.ninja mandou uma resposta que não é de preços.": "poe.ninja sent a reply that is not prices.",
  "Lista de ligas vazia.": "Empty league list.",
  "Categoria de preço desconhecida.": "Unknown price category.",
  "O trade mudou o formato da lista de mods.": "The trade site changed its mod list format.",
  "Sem conexão com o trade oficial.": "No connection to the official trade site.",
  "O trade recusou o pedido (erro 403).": "The trade site refused the request (error 403).",
  "O trade mandou uma resposta estranha.": "The trade site sent an odd reply.",
  "O trade mudou o formato da busca.": "The trade site changed its search format.",
  "O trade mudou o formato da lista de moedas.": "The trade site changed its currency list format.",
  "O trade mudou o formato da troca de moedas.": "The trade site changed its currency exchange format.",
  "Lista de busca incompleta.": "Incomplete search list.",
  "Lista de busca em formato inesperado.": "Search list in an unexpected format.",
  "A lista recebida é do PoE1.": "The list received is from PoE1.",
  "O poe2db pediu uma pausa. Tente de novo em alguns minutos.": "poe2db asked for a break. Try again in a few minutes.",
  "Sem conexão com o poe2db.": "No connection to poe2db.",
  "O poe2db ainda não tem essa página.": "poe2db does not have this page yet.",
  "Não achei a lista de busca no site.": "Could not find the search list on the site.",
  "Não achei a lista de busca do PoE2.": "Could not find the PoE2 search list.",
  "Página desconhecida.": "Unknown page.",
  "Use um nível de 1 a 90.": "Use a level from 1 to 90.",
  "Monstro desconhecido.": "Unknown monster.",
  "O poe2db mandou uma resposta inesperada.": "poe2db sent an unexpected reply.",
  "O poe2db não tem os dados desse nível.": "poe2db does not have data for this level.",
  "Tipo de item desconhecido.": "Unknown item type.",
  "O poe2db mudou o formato dos mods desta página.": "poe2db changed the mod format on this page.",
  "Imagem não permitida.": "Image not allowed.",
  "O poe2db pediu uma pausa.": "poe2db asked for a break.",
  "Imagem indisponível.": "Image unavailable.",
  "Imagem inválida.": "Invalid image.",
  "A atualização não tem a assinatura do Chacal.": "The update is not signed by Chacal.",
  "O arquivo baixado é maior do que o esperado.": "The downloaded file is bigger than expected.",
  "O download parou. Tente de novo.": "The download stalled. Try again.",
  "Não consegui falar com o GitHub.": "Could not reach GitHub.",
  "Versão inválida.": "Invalid version.",
  "A atualização já está em andamento.": "The update is already running.",
  "Esta versão precisa do download completo.": "This version needs the full download.",
  "O arquivo baixado veio com defeito. Tente de novo.": "The downloaded file is damaged. Try again.",
  "Não consegui atualizar.": "Could not update.",
  "Você já está na versão mais nova.": "You already have the newest version.",
  "Anúncio sem viagem ao hideout.": "This listing has no hideout travel.",
  "Entre na conta do Path of Exile pela engrenagem para ir ao hideout.": "Sign in to your Path of Exile account in the settings (gear) to travel to hideouts.",
  "O site não aceitou o seu login. Entre na conta de novo pela engrenagem.": "The site did not accept your sign-in. Sign in again in the settings (gear).",
};
const KEY_EN = { "da Wiki": "Wiki", "dos Mods": "Mods", "do Price Check": "Price Check" };
const RULES = [
  [/^Essa busca já está salva com o nome "(.*)"\.$/, (m) => `This search is already saved as "${m[1]}".`],
  [/^Essa tecla já é do comando "(.*)"\.$/, (m) => `This key is already used by the command "${m[1]}".`],
  [/^Esse atalho já é o (da Wiki|dos Mods|do Price Check)\.$/, (m) => `This shortcut is already the ${KEY_EN[m[1]]} shortcut.`],
  [/^Muitas buscas seguidas no trade\. Espere (\d+) s e tente de novo\.$/, (m) => `Too many trade searches in a row. Wait ${m[1]} s and try again.`],
  [/^O trade pediu uma pausa de (\d+) s\.$/, (m) => `The trade site asked for a ${m[1]} s break.`],
  [/^O trade respondeu com erro (\d+)\.(.*)$/s, (m) => `The trade site replied with error ${m[1]}.${m[2]}`],
  [/^O trade respondeu: (.*)$/s, (m) => `The trade site replied: ${m[1]}`],
  [/^O poe\.ninja respondeu com erro (\d+)\.$/, (m) => `poe.ninja replied with error ${m[1]}.`],
  [/^O poe2db respondeu com erro (\d+)\.$/, (m) => `poe2db replied with error ${m[1]}.`],
];

function toEnglish(msg) {
  if (typeof msg !== "string") return msg;
  if (FIXED[msg]) return FIXED[msg];
  for (const [re, fn] of RULES) {
    const m = msg.match(re);
    if (m) return fn(m);
  }
  return msg;
}

// Texto do motor no idioma do app
const say = (lang, msg) => (lang === "en" ? toEnglish(msg) : msg);

module.exports = { toEnglish, say, FIXED };
