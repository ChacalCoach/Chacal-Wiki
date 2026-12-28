# Chacal Wiki – overlay de Path of Exile 2

Feito por Chacal ([youtube.com/@Chacal-OP](https://youtube.com/@Chacal-OP) · [twitch.tv/chacalcoach](https://twitch.tv/chacalcoach))

**[⬇ Baixar a última versão](https://github.com/ChacalCoach/Chacal-Wiki/releases/latest)**: baixe o arquivo `Chacal-Wiki-<versão>.zip` em "Assets".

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
- **Mercado:** o site oficial de trade dentro do app. "Salvar busca" guarda a busca aberta (mods e filtros) numa lista para abrir depois; "Remover" apaga.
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

O app não lê a memória do jogo. Ele só faz duas coisas no jogo:
- copia o item embaixo do mouse (Ctrl + Alt + C) quando você aperta o atalho com o PoE2 na frente;
- na aba Filtro, lê e grava filtros na pasta do jogo.

Configurações ficam em `%APPDATA%\Chacal Wiki`.

### Rodar pelo código
Instale o Node.js e rode estes comandos nesta pasta:
- `npm install`
- `npm start`
- `npm test` (testes)

## English

### How to use
1. Download the `.zip` from [Releases](https://github.com/ChacalCoach/Chacal-Wiki/releases/latest) and extract the whole file into a folder.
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
  - currency, fragments, runes, soul cores, essences, omens and uncut gems: Faustus price (in-game currency exchange), from poe.ninja;
  - gear: official trade site search (Instant Buyout) with the item's mods;
  - weapons: Total, Physical and Elemental DPS filters; Exceptional bases filter by number of sockets;
  - skill level mods (+3 to all Spell Skills etc.) come with the exact value;
  - the search starts by asking for all the ticked mods; in "The listing must have" you can ask for fewer (4 of 6, for example);
  - "Leave out corrupted items" keeps only non-corrupted items in the search;
  - "Open in Market" button: takes the same search to the app's Market tab.
- **Market:** the official trade site inside the app. "Save search" keeps the open search in a list to open later; "Remove" deletes it.
- **Start with Windows:** option in the gear (off by default); the app starts hidden, with just the icon near the clock.
- **New version:** when a new version is out, "New version" shows in the footer. Click "Update now": the app downloads only what changed (about 2 MB), checks the signature and opens again. If the new version does not open, it goes back to the previous one by itself. A few times a year the new version needs the full download.
- **Filter:** pick your filter and change how each item shows on the ground. "Move changes to…" takes your changes to another filter. "Save to game" writes a new `Chacal - <name>.filter`; the original filter is not changed.

The app does not read game memory. It does two things in the game:
- it copies the item under the mouse (Ctrl + Alt + C) when you press a shortcut;
- the Filter tab writes a new `Chacal - <name>.filter` in the game folder.

To run from source: `npm install`, then `npm start`.

---

Este app não é oficial e não tem ligação com a Grinding Gear Games. / This app is not official and is not affiliated with Grinding Gear Games.

Créditos completos em [CREDITOS.txt](CREDITOS.txt).
