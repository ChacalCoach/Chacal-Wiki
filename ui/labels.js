"use strict";
// Nomes em portugues das tabelas e dos status. Os numeros sempre vem do ingles.
const ELEMENTS = { Fire: "Fogo", Cold: "Gelo", Lightning: "Raio", Chaos: "Caos" };
const elName = (el) => (lang === "en" ? el : ELEMENTS[el] || el);

const STAT_PT = {
  Level: "Nível", Life: "Vida", Armour: "Armadura", "Evasion Rating": "Evasão", "Energy Shield": "Escudo de Energia",
  Damage: "Dano", "Spell Damage": "Dano Mágico", Accuracy: "Precisão", "Attack Time": "Tempo de Ataque", Experience: "Experiência",
  "Critical Hits Chance": "Chance de Acerto Crítico", "Critical Damage Bonus": "Bônus de Dano Crítico", "Attack Distance": "Distância de Ataque",
  "Damage Spread": "Variação do Dano", "Model Size": "Tamanho do Modelo", Reservation: "Reserva", Resistance: "Resistência",
  "Minion Life": "Vida (lacaio)", "Minion Damage": "Dano (lacaio)", "Minion Armour": "Armadura (lacaio)", IsSummoned: "É invocado",
};

// O nome do status pode ter link: "[[Critical_Hits|Critical Hits]] Chance"
function statLabel(s, lang) {
  const en = s.name.replace(/\[\[[^|\]]+\|([^\]]*)\]\]/g, "$1");
  const from = { Spectre: lang === "pt" ? "Espectro" : "Spectre", "Tame Beast": "Tame Beast" }[s.from] || s.from;
  return (lang === "pt" && STAT_PT[en] ? STAT_PT[en] : s.name) + (from ? ` (${from})` : "");
}

const rarityText = (t) => (lang === "en" ? t.replace(/ \/ /g, " · ") : rarityPt(t));
const rarityPt = (t) => t.replace(/Magic/g, "Mágico").replace(/Rare/g, "Raro").replace(/Unique/g, "Único").replace(/ \/ /g, " · ");

function traitText({ t, s }) {
  if (lang === "en") {
    const n = t.startsWith("Resistance") ? t.slice(10) + " Resistance" : { Armour: "Armour", Evasion: "Evasion", EnergyShield: "Energy Shield" }[t];
    return n + ({ Strong: ": strong", Weak: ": weak" }[s] || "");
  }
  const name = t.startsWith("Resistance") ? "Resistência a " + ELEMENTS[t.slice(10)] : { Armour: "Armadura", Evasion: "Evasão", EnergyShield: "Escudo de Energia" }[t];
  return name + ({ Strong: ": forte", Weak: ": fraca" }[s] || "").replace(/fraca$/, name === "Escudo de Energia" ? "fraco" : "fraca");
}

const FIELDS = { Spectre: "Pode virar Espectro:", Area: "Área:", Tags: "Tags:", DropLevel: "Nível de drop:", "Release Version": "Lançamento:", Limit: "Origem:" };
const FIELDS_EN = { Spectre: "Can be a Spectre:", DropLevel: "Drop level:", "Release Version": "Released:", Limit: "Source:" };
const fieldLabel = (f) => (lang === "en" ? FIELDS_EN[f] : FIELDS[f]) || f + ":";
const yesNo = (v) => (lang === "en" ? { "✕": "No", "✓": "Yes" } : { "✕": "Não", "✓": "Sim" })[v] || v;
const fieldValue = (v) =>
  lang === "en" ? v.replace(/^「(.+)」Dropped by$/, "dropped by $1") : v.replace(/^「(.+)」Dropped by$/, "dropado por $1").replace(/^Version /, "versão ");

const TITLES = {
  Anoint: "Unção", "Version history": "Histórico de versões", "Recommended Support Gems": "Suportes recomendados", "Skill Gems": "Gemas de habilidade",
  "Level Effect": "Efeito por nível", "Forge Recipe": "Receita da forja", "相同物品 Recipe": "Troca por itens iguais", "Equip Recipe": "Receita de equipamento",
  "Minion Gem Level": "Lacaios por nível", "Item mods": "Mods de itens", "Monsters mods": "Mods de monstros", "Map mods": "Mods de mapas",
  "Misc mods": "Mods de frascos e joias", "Relic Mods": "Mods de relíquias", "Timeless Jewel Passive Additions": "Adições da joia atemporal",
  "Map Device Recipes": "Dispositivo de mapas", "Vaal Orb Corrupted Enchantment": "Corrupção (Vaal Orb)", "Skill Gems Gemcutting": "Lapidação: habilidades",
  "Spirit Gems Gemcutting": "Lapidação: espírito", "Tier Level": "Níveis da gema bruta", "Community Wiki": "Artigo da comunidade", From: "De onde vem", De: "De onde vem",
};

function sectionTitle(t) {
  if (lang === "en") return / Attr$/.test(t) ? "Details" : t === "De" ? "From" : t || "More information";
  if (TITLES[t]) return TITLES[t];
  if (/ Attr$/.test(t)) return "Detalhes";
  if (/^Act \d+ Area$/.test(t)) return "Áreas do ato " + t.match(/\d+/)[0];
  if (/ Monster$/.test(t)) return "Monstros: " + t.slice(0, -8);
  return t || "Mais informações";
}

function tableTitle(t) {
  if (t.market) return L("Mercado (24 h)", "Market (24 h)");
  if (t.cols.includes("Life") && t.cols.includes("Experience")) return L("Chefes da área", "Area bosses");
  if (t.title) return sectionTitle(t.title);
  const c = t.cols.join("|");
  if (c === "Class|Modifier|Pre/Suf|Required Level") return L("Efeito por tipo de item", "Effect by item type");
  if (/^#\|/.test(c)) return L("Etapas", "Steps");
  if (/^Tier\|(Skill|Spirit) Gems$/.test(c)) return t.cols[1] === "Skill Gems" ? L("Gemas de habilidade", "Skill Gems") : L("Gemas de espírito", "Spirit Gems");
  return c === "Normal" ? L("Recompensas", "Rewards") : L("Tabela", "Table");
}

const COLS = {
  Name: "Nome", Value: "Valor", Level: "Nível", Damage: "Dano", Description: "Descrição", Weight: "Peso", Domain: "Tipo", Class: "Tipo de item", Modifier: "Modificador",
  "Required Level": "Nível exigido", "Requires Level": "Nível exigido", "Req Level": "Nível exigido", From: "De", To: "Para", Type: "Tipo", Items: "Itens", Result: "Resultado",
  Global: "Modificador", "24h Value": "Valor (24 h)", "24h volume traded": "Volume trocado (24 h)", Version: "Versão", Changes: "Mudanças", Tier: "Grau", Gems: "Gemas",
  "Skill Gems": "Gemas de habilidade", "Spirit Gems": "Gemas de espírito", Offer: "Oferta", "Your Offer": "Sua Oferta", Map: "Mapa", Boss: "Chefe",
  Detail: "Detalhe", Experience: "Experiência", "Attack Time": "Tempo de Ataque", Life: "Vida", Armour: "Armadura", "Energy Shield": "Escudo de Energia", Weapon: "Arma",
  "Item Level": "Nível do item", "Gem Level": "Nível da gema", "Minion Level": "Nível do lacaio", "Socket Number": "Encaixes", "Skill Level": "Nível da habilidade",
  "Fire Resistance": "Resistência a Fogo", "Cold Resistance": "Resistência a Gelo", "Lightning Resistance": "Resistência a Raio", "Chaos Resistance": "Resistência a Caos",
  Faction: "Facção", Category: "Categoria", Note: "Observação",
};
function colTitle(c, lang) {
  if (/^(Show Full Descriptions|Mostrar Descrições Completas)$/.test(c)) return lang === "pt" ? "Valor" : "Value";
  return (lang === "pt" && COLS[c]) || c;
}
