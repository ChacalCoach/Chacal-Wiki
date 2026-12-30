"use strict";
// Comandos do jogo com tecla (engrenagem). Uma tecla = um comando digitado no chat, so com o PoE2 na frente.
const MAX = 40;
const TEXT_MAX = 200;
// Os que ja vem na lista, sem tecla. "@last" = quem mandou a ultima mensagem.
const BUILTIN = [
  { id: "hideout", text: "/hideout" },
  { id: "invite", text: "/invite @last" },
  { id: "leave", text: "/leave" },
  { id: "trade", text: "/tradewith @last" },
  { id: "thanks", text: "@last ty, gl!" },
  { id: "guild", text: "/guild" },
  { id: "remaining", text: "/remaining" },
];
const LAST = /@(?:last|último|ultimo)(?![\p{L}\d_])/giu;

const cleanText = (t) => String(t || "").replace(/[\r\n\t\u0000-\u001f]+/g, " ").replace(LAST, "@last").replace(/ {2,}/g, " ").trim().slice(0, TEXT_MAX);

// Como digitar: { how: "plain" | "end" | "start", text }. null = "@last" num lugar que o jogo nao permite
function plan(text) {
  const t = cleanText(text);
  if (!t) return null;
  const count = (t.match(/@last(?![\p{L}\d_])/gu) || []).length;
  if (!count) return { how: "plain", text: t };
  if (count > 1) return null;
  if (t.startsWith("@last ")) return { how: "start", text: t.slice(6) };
  if (t.endsWith(" @last")) return { how: "end", text: t.slice(0, -5) }; // o espaco fica: "/invite " + nome
  return null;
}

// Lista guardada -> lista valida (os que ja vem prontos primeiro, na ordem). ok(key): tecla valida
function normalize(raw, ok) {
  const list = Array.isArray(raw) ? raw.filter((c) => c && typeof c === "object") : [];
  const used = new Set();
  const key = (c) => {
    const k = c && typeof c.key === "string" && ok(c.key) && !used.has(c.key) ? c.key : "";
    if (k) used.add(k);
    return k;
  };
  const out = BUILTIN.map((b) => ({ ...b, builtin: true, key: key(list.find((c) => c.id === b.id)) }));
  for (const c of list) {
    if (out.length >= MAX || typeof c.id !== "string" || !/^[a-z0-9]{1,24}$/i.test(c.id) || out.some((o) => o.id === c.id)) continue;
    if (typeof c.regex === "string" && /^[a-z0-9]{1,24}$/i.test(c.regex)) out.push({ id: c.id, regex: c.regex, key: key(c) });
    else if (plan(c.text)) out.push({ id: c.id, text: cleanText(c.text), name: String(c.name || "").replace(/\s+/g, " ").trim().slice(0, 60), key: key(c) });
  }
  return out;
}

// So guarda o que a pessoa mudou
const toSave = (list) => list.filter((c) => !c.builtin || c.key).map(({ id, text, name, regex, key, builtin }) => (builtin ? { id, key } : regex ? { id, regex, key } : { id, text, name, key }));

module.exports = { BUILTIN, MAX, cleanText, plan, normalize, toSave };
