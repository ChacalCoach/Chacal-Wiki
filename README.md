# Chacal Wiki – overlay de Path of Exile 2

Feito por Chacal ([youtube.com/@Chacal-OP](https://youtube.com/@Chacal-OP) · [twitch.tv/chacalcoach](https://twitch.tv/chacalcoach))

**[⬇ Baixar o app (zip completo) / Download the app (full zip)](https://github.com/ChacalCoach/Chacal-Wiki/releases/download/v0.9.24/Chacal-Wiki-0.9.24.zip)**

Depois de abrir, clique em "Nova versão" no rodapé e em "Atualizar agora" para ir para a [última versão](https://github.com/ChacalCoach/Chacal-Wiki/releases/latest). / After opening it, click "New version" in the footer and then "Update now" to get the [latest version](https://github.com/ChacalCoach/Chacal-Wiki/releases/latest).

## Português

### Como usar
1. Extraia o .zip inteiro numa pasta (não rode de dentro do .zip).
2. Abra `Chacal Wiki.exe`.
3. O Windows pode mostrar "O Windows protegeu o computador", porque o app não tem assinatura paga. Clique em "Mais informações" e depois em "Executar assim mesmo".
4. O app fica perto do relógio (ícone da raposa). Atalhos padrão:
   - **F7** = abrir e fechar o app (Wiki)
   - **F6** = Mods do item embaixo do mouse
   - **F4** = Price Check do item embaixo do mouse

   Os atalhos, o idioma (Português / English) e a liga mudam na engrenagem ⚙. O app abre sempre no lugar onde você deixou ele na tela.

### O que o app faz
- **Wiki:** busca no PoE2DB (gemas, únicos, moedas, monstros, áreas...).
- **Mods:** prefixos e sufixos do item, com tiers e o que já está no item. Inclui Marcas de Sangue, profanados, essências, corrompidos, runas e encaixes. As listas se atualizam sozinhas pelo PoE2DB.
- **Economia:** tabelas de preço do poe.ninja.
- **Price Check:**
  - Único não identificado: mostra o preço dele não identificado (se a base tiver mais de um único, você escolhe pela imagem).
  - Lê os mods que vieram da corrupção (Espírito num elmo, por exemplo) e já põe na busca.
  - moedas, fragmentos, runas, soul cores, essências, presságios e gemas brutas: preço do Faustus (troca de moedas do jogo), pelo poe.ninja;
  - equipamentos: busca no site oficial de trade (Instant Buyout), com os mods do item;
  - armas: filtros de DPS total, físico e elemental;
  - bases Exceptional: a busca já filtra pela quantidade de encaixes;
  - mods de nível de skill (+3 em todas as magias etc.) já vêm com o valor exato;
  - botão "Abrir no Mercado": leva a mesma busca para a aba Mercado do app;
  - a busca começa pedindo todos os mods marcados; em "O anúncio precisa ter" você pode pedir menos (4 de 6, por exemplo);
  - "Tirar os corrompidos" deixa só itens não corrompidos na busca;
  - os mínimos têm uma barra de arrastar;
  - para ver outro item, é só pôr o mouse nele no jogo e apertar o atalho de novo.
- **Mercado:** o site oficial de trade dentro do app. "Salvar busca" guarda a busca aberta (mods e filtros) numa lista para abrir depois; "Atualizar salva" troca os filtros dela pelos de agora; "Remover" apaga.
- **Regex:** monta a busca do baú, da loja e da mochila com o menor número de letras possível (o jogo aceita até 250).
  - Waystones, Vendedor, Tablets, Relíquias e Itens: marque "Quero" ou "Não quero" em cada mod e ponha os valores mínimos.
  - "Buscar no jogo" cola a busca no jogo; "Copiar" só copia; "★ Salvar" guarda com um nome.
  - A busca sai no idioma do jogo (inglês ou português).
  - Nas Waystones, "Abrir no Mercado" procura no trade mapas prontos com os mesmos filtros.
- **Comandos do jogo (na engrenagem):** uma tecla para `/hideout`, `/leave`, convidar quem te mandou a última mensagem, qualquer outro comando do chat ou uma busca salva. As teclas só valem com o PoE2 na frente.
- **Abrir junto com o Windows:** opção na engrenagem (desligada por padrão); o app abre escondido, só com o ícone perto do relógio.
- **Versão nova:** quando sair uma versão nova, aparece "Nova versão" no rodapé. Clique em "Atualizar agora": o app baixa só o que mudou (uns 2 MB), confere a assinatura e abre de novo. Se a versão nova não abrir, ele volta sozinho para a anterior. Algumas vezes por ano a versão nova pede o download completo.
- **Filtro:** escolha o seu filtro (o online do FilterBlade ou um .filter da pasta do jogo) e mude como cada item aparece no chão.
  - O que dá para mudar: mostrar ou esconder, tier, cores, tamanho, feixe de luz, ícone no minimapa e som.
  - Também ajusta:
    - equipamentos normais, mágicos e raros, por tipo e base por base;
    - waystones, por tier;
    - bases de armadura separadas pela defesa (AR, EV, ES e as misturas), em ordem de nível.
  - "Levar ajustes para…" leva os seus ajustes para outro filtro (ou copia de outro filtro para este).
  - "Salvar no jogo" grava um filtro novo, `Chacal - <nome>.filter`. O filtro original não é alterado.
  - O app guarda uma cópia dos filtros online: se o jogo esvaziar a pasta deles, o filtro continua na lista, com os seus ajustes.

O app não lê a memória do jogo. Ele só faz três coisas no jogo:
- copia o item embaixo do mouse (Ctrl + Alt + C) quando você aperta o atalho com o PoE2 na frente;
- na aba Filtro, lê e grava filtros na pasta do jogo e, ao salvar, digita `/itemfilter` no chat;
- cola a busca ou digita o comando que você escolheu, uma ação por clique ou tecla.

Configurações ficam em `%APPDATA%\Chacal Wiki`.

### Rodar pelo código
Instale o Node.js e rode estes comandos nesta pasta:
- `npm install`
- `npm start`
- `npm test` (testes)

## English

### How to use
1. Download the [full `.zip`](https://github.com/ChacalCoach/Chacal-Wiki/releases/download/v0.9.24/Chacal-Wiki-0.9.24.zip) and extract the whole file into a folder.
2. Open `Chacal Wiki.exe`. If Windows shows "Windows protected your PC", click "More info" and then "Run anyway". It shows this because the app has no paid signature.
3. Default shortcuts:
   - **F7** = Wiki
   - **F6** = item mods
   - **F4** = Price Check

   Change shortcuts, language and league in the gear ⚙.

### What the app does
- **Wiki:** search PoE2DB (gems, uniques, currency, monsters, areas...).
- **Mods:** prefixes and suffixes of the item, with tiers and what the item already has. Includes Bloodmarks, desecrated, essences, corrupted, runes and sockets. The lists update by themselves from PoE2DB.
- **Economy:** poe.ninja price tables.
- **Price Check:**
  - Unidentified uniques: shows the unidentified price (if the base has more than one unique, you pick it by its image).
  - Reads the mods added by corruption (Spirit on a helmet, for example) and puts them in the search.
  - currency, fragments, runes, soul cores, essences, omens and uncut gems: Faustus price (in-game currency exchange), from poe.ninja;
  - gear: official trade site search (Instant Buyout) with the item's mods;
  - weapons: Total, Physical and Elemental DPS filters; Exceptional bases filter by number of sockets;
  - skill level mods (+3 to all Spell Skills etc.) come with the exact value;
  - the search starts by asking for all the ticked mods; in "The listing must have" you can ask for fewer (4 of 6, for example);
  - "Leave out corrupted items" keeps only non-corrupted items in the search;
  - "Open in Market" button: takes the same search to the app's Market tab.
- **Market:** the official trade site inside the app. "Save search" keeps the open search in a list to open later; "Update saved" replaces its filters with the current ones; "Remove" deletes it.
- **Regex:** builds the stash, shop and inventory search with as few characters as possible (the game allows up to 250).
  - Waystones, Vendor, Tablets, Relics and Items: pick "Want" or "Avoid" on each mod and set minimum values.
  - "Search in game" pastes the search in the game; "Copy" only copies it; "★ Save" keeps it with a name.
  - The search comes out in the game's language (English or Portuguese).
  - On Waystones, "Open in Market" searches the trade for ready-made maps with the same filters.
- **Game commands (in the gear):** one key for `/hideout`, `/leave`, inviting whoever sent you the last message, any other chat command or a saved search. The keys only work with PoE2 in front.
- **Start with Windows:** option in the gear (off by default); the app starts hidden, with just the icon near the clock.
- **New version:** when a new version is out, "New version" shows in the footer. Click "Update now": the app downloads only what changed (about 2 MB), checks the signature and opens again. If the new version does not open, it goes back to the previous one by itself. A few times a year the new version needs the full download.
- **Filter:** pick your filter and change how each item shows on the ground. "Move changes to…" takes your changes to another filter. "Save to game" writes a new `Chacal - <name>.filter`; the original filter is not changed. The app keeps a copy of online filters: if the game empties their folder, the filter stays in the list, with your changes.

The app does not read game memory. It does three things in the game:
- it copies the item under the mouse (Ctrl + Alt + C) when you press a shortcut;
- the Filter tab writes a new `Chacal - <name>.filter` in the game folder and, when saving, types `/itemfilter` in the chat;
- it pastes the search or types the command you chose, one action per click or key press.

To run from source: `npm install`, then `npm start`.

---

Este app não é oficial e não tem ligação com a Grinding Gear Games. / This app is not official and is not affiliated with Grinding Gear Games.

Créditos completos em [CREDITOS.txt](CREDITOS.txt).
