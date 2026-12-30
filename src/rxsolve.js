"use strict";
// Procura o MENOR texto de busca que acha as linhas escolhidas e nenhuma outra.
// Nao conhece o jogo: recebe linhas de texto (numeros como "#") e devolve pedacos de regex.

const ESC = /[\\^$.*+?()[\]{}|]/g;
const esc = (s) => s.replace(ESC, "\\$&");
const costOf = (s) => s.length;
// So letras (com ou sem um espaco no meio) pode bater num nome sorteado de item raro
const loose = (s) => /^\p{L}+$/u.test(s);
// Trecho fragil: sem letra, ou uma letra so com espaco ("w " bateria em qualquer palavra que acabe em "w")
// min: menor trecho so de letras que se aceita (3 quando ha nomes sorteados que nao conhecemos)
const weak = (s, min = 3) => {
  const letters = (s.match(/\p{L}/gu) || []).length;
  if (/[,.%+:#\d]/.test(s)) return !letters;
  return letters < (/\p{L}[^\p{L}]+\p{L}/u.test(s) ? 2 : min);
};

// Linha -> texto comparavel. Maiuscula com acento e trocada por um sinal que nunca entra na busca,
// porque nao da para garantir que o jogo a trate como a minuscula.
const fold = (line) => line.replace(/[À-Þ]/g, "\u0001").toLowerCase();
const CANT = /[#\u0001"\n]/;

// A mesma busca, para testar nas linhas em que os numeros ainda sao "#"
const onTemplate = (rx) => new RegExp(rx.replace(/\\d\+?/g, "#"), "m");

// ---------- Trechos literais ----------

// Todos os trechos de uma linha, com as pontas "^" e "$" (viram \n no texto juntado)
// all: aceita numero no meio ("\\d+") e maiuscula com acento (".")
function pieces(line, max, all = false) {
  const full = "\n" + line + "\n";
  const out = new Map();
  for (let i = 0; i < full.length; i++) {
    for (let n = 1; n <= max + 2 && i + n <= full.length; n++) {
      const raw = full.slice(i, i + n);
      const head = raw[0] === "\n";
      const tail = raw.length > 1 && raw[raw.length - 1] === "\n";
      const mid = raw.slice(head ? 1 : 0, tail ? -1 : undefined);
      if (!mid) continue;
      if (mid.length > max) break;
      // Numero so entra na ponta do trecho, como "\\d"
      const inner = mid.replace(/^#|#$/g, "");
      if (mid === "#" && head && !tail) {
        out.set(raw, "^\\d");
        continue;
      }
      if (all && inner) {
        out.set(raw, (head ? "^" : "") + esc(mid).replace(/#/g, "\\d+").replace(/\u0001/g, ".") + (tail ? "$" : ""));
        continue;
      }
      if (!inner || CANT.test(inner)) {
        if (inner && CANT.test(inner.slice(0, -1))) break;
        continue;
      }
      if (inner === " ") continue;
      let rx = esc(mid).replace(/#/g, "\\d");
      if (head && mid[0] === "#") rx = "\\d+" + rx.slice(2); // no comeco da linha o numero vai inteiro
      if (!out.has(raw)) out.set(raw, (head ? "^" : "") + rx + (tail ? "$" : ""));
    }
  }
  return out;
}

// ---------- Cobertura ----------

// items: [{ lines: [texto, ...] }]: cada um precisa ser achado por pelo menos uma das suas linhas
// avoid: linhas proibidas; names: linhas proibidas soltas (nomes de itens); minLoose: menor trecho so de letras
// check(regex): confere com numeros de verdade
function solve(items, avoid, { names = [], minLoose = 3, check = () => true, prefix = "" } = {}) {
  if (!items.length) return [];
  const bad = "\n" + avoid.join("\n") + "\n";
  const badNames = "\n" + names.join("\n") + "\n";
  const all = [...new Set(items.flatMap((i) => i.lines))];
  const joined = items.map((i) => "\n" + i.lines.join("\n") + "\n");
  const banned = new Set();
  const cands = new Map(); // regex -> { rx, cost, hits:Set }
  // Sozinha, uma palavra simples dispensa as aspas (2 letras a menos)
  const price = (rx) => costOf(rx) + (items.length === 1 && !/^[a-z0-9]+$/.test(rx) ? 2 : 0);
  const add = (rx, hits, extra = 0) => {
    if (!hits.length || banned.has(rx)) return;
    const had = cands.get(rx);
    if (!had) cands.set(rx, { rx, cost: price(rx), tie: extra, hits: new Set(hits) });
    else for (const h of hits) had.hits.add(h);
  };
  const best = new Array(items.length).fill(Infinity);
  const lineItems = (l) => items.reduce((a, it, k) => (it.lines.includes(l) ? (a.push(k), a) : a), []);

  // 1. Trechos simples
  const max = 12;
  const seen = new Set();
  const holes = new Map(); // "ab|cd" -> letras que cabem no meio
  for (const line of all) {
    for (const [raw, rx] of pieces(line, prefix ? 24 : max)) {
      if (prefix && !raw.startsWith("\n" + prefix)) {
        if (!raw.startsWith(prefix)) continue;
      }
      if (seen.has(raw)) continue;
      seen.add(raw);
      const mid = raw.replace(/\n/g, "");
      if (weak(raw, minLoose)) continue;
      if (bad.includes(raw) || badNames.includes(raw)) continue;
      const hits = [];
      for (let k = 0; k < items.length; k++) if (joined[k].includes(raw)) hits.push(k);
      // Empate: prefere comeco de palavra e trecho sem as pontas
      const tie = (/^[^\p{L}]|^\p{L}/u.test(mid) && new RegExp("(^|[^\\p{L}])" + esc(mid), "u").test(line) ? 0 : 0.2) + (/\n/.test(raw) ? 0.1 : 0);
      add(rx, hits, tie);
      for (const h of hits) best[h] = Math.min(best[h], price(rx));
    }
  }

  // 2. Um caractere trocado por "." ou "[xy]", so quando serve para mais de uma linha
  if (items.length > 1) {
    for (const line of all) {
      const its = lineItems(line);
      for (let n = 3; n <= 8; n++) {
        for (let i = 0; i + n <= line.length; i++) {
          const s = line.slice(i, i + n);
          if (CANT.test(s)) continue;
          for (let h = 0; h < n; h++) {
            const key = s.slice(0, h) + "\u0002" + s.slice(h + 1);
            if (!holes.has(key)) holes.set(key, new Map());
            const m = holes.get(key);
            if (!m.has(s[h])) m.set(s[h], new Set());
            for (const k of its) m.get(s[h]).add(k);
          }
        }
      }
    }
    for (const [key, chars] of holes) {
      if (chars.size < 2) continue;
      const cover = new Set([...chars.values()].flatMap((s) => [...s]));
      if (cover.size < 2) continue;
      const [a, b] = key.split("\u0002");
      const word = (a + "e" + b);
      if (weak(a + "e" + b, minLoose) || !/\p{L}/u.test(a + b)) continue;
      const dot = new RegExp(esc(a) + "[^\\n]" + esc(b));
      if (!dot.test(bad) && !dot.test(badNames)) add(esc(a) + "." + esc(b), [...cover], 0.3);
      else {
        const ok = [...chars.keys()].filter((c) => /[\p{L}\d]/u.test(c) && !bad.includes(a + c + b) && !badNames.includes(a + c + b));
        if (ok.length > 1) add(esc(a) + "[" + ok.sort().join("") + "]" + esc(b), [...new Set(ok.flatMap((c) => [...chars.get(c)]))], 0.4);
      }
    }
  }

  // 3. "A.*B": dois pedacos curtos na mesma linha, para linhas parecidas demais com outras
  if (!prefix) {
    const cache = new Map();
    const where = (raw) => {
      let w = cache.get(raw);
      if (w) return w;
      w = new Map();
      for (let p = bad.indexOf(raw); p >= 0; p = bad.indexOf(raw, p + 1)) {
        const row = rowOf(p + (raw[0] === "\n" ? 1 : 0));
        const v = w.get(row);
        if (v) v[1] = p;
        else w.set(row, [p, p]);
      }
      cache.set(raw, w);
      return w;
    };
    const starts = [0];
    for (let p = bad.indexOf("\n"); p >= 0; p = bad.indexOf("\n", p + 1)) starts.push(p + 1);
    const rowOf = (p) => {
      let lo = 0, hi = starts.length - 1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (starts[m] <= p) lo = m;
        else hi = m - 1;
      }
      return lo;
    };
    for (const line of all) {
      const its = lineItems(line);
      const limit = Math.min(12, Math.max(...its.map((k) => best[k])) - (items.length === 1 ? 3 : 1)); // so vale a pena se for menor
      if (limit < 4) continue;
      const parts = [...pieces(line, 4)].map(([raw, rx]) => ({ raw, rx, c: costOf(rx) })).filter((p) => p.c <= limit - 3);
      const full = "\n" + line + "\n";
      const heads = parts.filter((p) => !p.rx.endsWith("$")).map((p) => ({ ...p, at: full.indexOf(p.raw) + p.raw.length }));
      const tails = parts.filter((p) => !p.rx.startsWith("^")).map((p) => ({ ...p, at: full.lastIndexOf(p.raw) }));
      let found = limit + 1;
      for (let total = 4; total <= Math.min(limit, found); total++) {
        for (const a of heads) {
          for (const b of tails) {
            if (a.c + b.c + 2 !== total || b.at < a.at || weak((a.raw + b.raw).replace(/[ \n]/g, ""))) continue;
            const wa = where(a.raw), wb = where(b.raw);
            const [small, big] = wa.size < wb.size ? [wa, wb] : [wb, wa];
            let clash = false;
            for (const row of small.keys()) {
              if (!big.has(row)) continue;
              if (wa.get(row)[0] + a.raw.length <= wb.get(row)[1]) {
                clash = true;
                break;
              }
            }
            if (clash) continue;
            const rx = a.rx + ".*" + b.rx;
            const re = onTemplate(rx);
            if (re.test(badNames)) continue;
            add(rx, items.reduce((s, it, k) => (it.lines.some((l) => re.test(l)) ? (s.push(k), s) : s), []), 0.5);
            found = Math.min(found, total);
          }
        }
      }
    }
  }

  // 4. Ultimo recurso: linha cujo texto esta inteiro dentro de outra ("#% increased Damage"): prende as duas pontas
  const reached = new Set([...cands.values()].flatMap((c) => [...c.hits]));
  items.forEach((it, k) => {
    if (reached.has(k) || prefix) return;
    for (const line of it.lines) {
      const parts = [...pieces(line, line.length, true)].map(([raw, rx]) => ({ raw, rx }));
      const heads = parts.filter((p) => p.rx.startsWith("^") && !p.rx.endsWith("$"));
      const tails = parts.filter((p) => p.rx.endsWith("$") && !p.rx.startsWith("^"));
      const full = parts.filter((p) => p.rx.startsWith("^") && p.rx.endsWith("$")).map((p) => p.rx);
      const list = [...full, ...heads.flatMap((a) => tails.filter((b) => a.raw.length + b.raw.length <= line.length + 2).map((b) => a.rx + ".*" + b.rx))];
      list.sort((a, b) => a.length - b.length);
      let n = 0;
      // A linha inteira sempre serve: garante uma resposta
      list.splice(400, Infinity, ...full);
      for (const rx of list) {
        if (!/\p{L}/u.test(rx.replace(/\\d/g, ""))) continue;
        const re = onTemplate(rx);
        if (re.test(bad) || re.test(badNames)) continue;
        add(rx, [k], 0.6);
        if (++n > 40) break;
      }
    }
  });

  // Escolhe a combinacao mais curta; o que nao passar na conferencia com numeros sai e tenta de novo
  for (let round = 0; round < 40; round++) {
    const picked = cover(items.length, [...cands.values()]);
    if (!picked) return null;
    const wrong = picked.filter((c) => !check(c.rx, [...c.hits].map((h) => items[h].lines)));
    if (!wrong.length) return picked.map((c) => c.rx);
    for (const w of wrong) {
      banned.add(w.rx);
      cands.delete(w.rx);
    }
  }
  return null;
}

// Cobertura de conjuntos com o menor numero de letras (cada pedaco custa o tamanho + 1 do "|")
function cover(n, list) {
  const w = (c) => c.cost + 1 + c.tie / 50;
  // Fica so o mais curto de cada conjunto
  const byKey = new Map();
  for (const c of list) {
    const key = [...c.hits].sort((a, b) => a - b).join(",");
    const had = byKey.get(key);
    if (!had || w(c) < w(had)) byKey.set(key, c);
  }
  let cs = [...byKey.values()].sort((a, b) => w(a) - w(b));
  cs = cs.filter((c, i) => !cs.some((d, j) => j < i && d.hits.size > c.hits.size && [...c.hits].every((h) => d.hits.has(h))));
  const reach = new Set(cs.flatMap((c) => [...c.hits]));
  if (reach.size < n) return null;

  // Resposta exata quando sao poucas linhas
  if (n <= 12) {
    const size = 1 << n;
    const cost = new Float64Array(size).fill(Infinity);
    const from = new Int32Array(size).fill(-1);
    const prev = new Int32Array(size);
    cost[0] = 0;
    const masks = cs.map((c) => [...c.hits].reduce((m, h) => m | (1 << h), 0));
    const byBit = Array.from({ length: n }, (_, b) => masks.reduce((a, m, i) => (m & (1 << b) ? (a.push(i), a) : a), []));
    for (let m = 0; m < size - 1; m++) {
      if (cost[m] === Infinity) continue;
      let b = 0;
      while (m & (1 << b)) b++;
      for (const i of byBit[b]) {
        const to = m | masks[i];
        const c = cost[m] + w(cs[i]);
        if (c < cost[to]) {
          cost[to] = c;
          from[to] = i;
          prev[to] = m;
        }
      }
    }
    const out = [];
    for (let m = size - 1; m; m = prev[m]) out.push(cs[from[m]]);
    return out.reverse();
  }

  // Muitas linhas: varias tentativas gulosas com sorteio fixo, guardando a melhor
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let bestSet = null, bestCost = Infinity;
  for (let t = 0; t < 60; t++) {
    const left = new Set(Array.from({ length: n }, (_, i) => i));
    let pick = [];
    while (left.size) {
      let top = null, score = Infinity;
      for (const c of cs) {
        let gain = 0;
        for (const h of c.hits) if (left.has(h)) gain++;
        if (!gain) continue;
        const s = (w(c) / gain) * (t ? 1 + rnd() * 0.35 : 1);
        if (s < score) [top, score] = [c, s];
      }
      pick.push(top);
      for (const h of top.hits) left.delete(h);
    }
    for (const c of [...pick].sort((a, b) => w(b) - w(a))) {
      const rest = pick.filter((p) => p !== c);
      const got = new Set(rest.flatMap((p) => [...p.hits]));
      if (got.size === n) pick = rest;
    }
    const total = pick.reduce((s, c) => s + w(c), 0);
    if (total < bestCost) [bestSet, bestCost] = [pick, total];
  }
  return bestSet;
}

// ---------- Juntar pedacos com comeco ou fim igual ----------

// Quebra em caracteres de regex: "\\+" e "[ab]" contam como um so
const atoms = (rx) => rx.match(/\\.|\[[^\]]*\]|\.\*|\([^)]*\)|[^]/g) || [];

function factor(list) {
  let cur = [...new Set(list)];
  const size = (l) => l.join("|").length;
  for (;;) {
    let best = null;
    const split = cur.map(atoms);
    for (const side of ["start", "end"]) {
      const groups = new Map();
      split.forEach((a, i) => {
        if (cur[i].includes("|")) return;
        for (let n = 1; n < a.length; n++) {
          const part = side === "start" ? a.slice(0, n) : a.slice(-n);
          // "^" e "$" so valem na ponta
          const k = part.join("");
          if (!groups.has(k)) groups.set(k, []);
          groups.get(k).push(i);
        }
      });
      for (const [k, ids] of groups) {
        if (ids.length < 2) continue;
        const rest = ids.map((i) => (side === "start" ? cur[i].slice(k.length) : cur[i].slice(0, -k.length)));
        const single = rest.every((r) => /^[\p{L}\d]$/u.test(r));
        const inner = single ? "[" + rest.sort().join("") + "]" : "(" + rest.join("|") + ")";
        const merged = side === "start" ? k + inner : inner + k;
        const next = [...cur.filter((_, i) => !ids.includes(i)), merged];
        if (size(next) < size(cur) && (!best || size(next) < size(best))) best = next;
      }
    }
    if (!best) return cur;
    cur = best;
  }
}

// ---------- Numeros ----------

// Regex dos inteiros de lo a hi. min/max: valores que podem existir; fora deles tanto faz.
// any: o que usar para "qualquer digito"
function numberAlts(lo, hi, min, max, any = ".", tight = 0) {
  const out = [];
  const cls = (a, b) => (a === b ? String(a) : a === 0 && b === 9 ? any : b === a + 1 ? `[${a}${b}]` : `[${a}-${b}]`);
  // Prefixos com o mesmo tamanho: de a ate b, com L digitos
  const same = (a, b, L) => {
    if (L === 1) return [cls(a, b)];
    const p = 10 ** (L - 1);
    const da = Math.floor(a / p), db = Math.floor(b / p);
    const res = [];
    const full = Array(L - 1).fill(any).join("");
    let s = da, e = db;
    const pad = (list) => list;
    if (da === db) {
      if (a % p === 0 && b % p === p - 1) return [cls(da, db) + full];
      return pad(same(a % p, b % p, L - 1)).map((r) => da + r);
    }
    if (a % p !== 0) {
      res.push(...same(a % p, p - 1, L - 1).map((r) => da + r));
      s++;
    }
    let last = [];
    if (b % p !== p - 1) {
      last = same(0, b % p, L - 1).map((r) => db + r);
      e--;
    }
    if (s <= e) res.push(cls(s, e) + full);
    return res.concat(last);
  };
  for (let L = 1; L <= String(max).length; L++) {
    const from = L === 1 ? 0 : 10 ** (L - 1), to = 10 ** L - 1;
    if (lo > to || hi < from || max < from) continue;
    // Folga: valores que nao existem podem entrar
    const a = lo <= Math.max(from, min) ? (L === 1 ? 0 : from) : lo;
    const b = hi < Math.min(to, max) ? hi : tight === 1 ? Math.min(to, max) : tight === 2 ? Math.min(to, Math.floor(max / 10) * 10 + 9) : to;
    if (a <= b) out.push(...same(a, b, L).map((r) => (L > 1 && r.startsWith("[1-9]") ? "\\d" + r.slice(5) : r)));
  }
  return out;
}

// Menor busca para "rotulo + numero": template tem um "#" (a posicao do numero escolhido)
// ok(v): valores aceitos; domain: todos os valores possiveis; test(rx): nao pega outra linha
function solveNumber(template, slot, lo, hi, min, max, test, { limit = 60000, hint = "", more = [] } = {}) {
  const parts = template.split("#");
  const before = parts.slice(0, slot + 1).join("#");
  const after = parts.slice(slot + 1).join("#");
  const values = [];
  for (let v = min; v <= max; v++) values.push(v);
  // Os outros numeros da linha variam: nenhum deles pode ser confundido com o escolhido
  const fills = template.split("#").length > 2 || more.some((m) => m.includes("#")) ? [...new Set(["7", "45", "120", String(lo), String((lo + Math.min(hi, max)) >> 1), String(Math.min(hi, max))])] : ["7"];
  // more: outros finais possiveis da mesma linha
  const rows = (v) => fills.flatMap((f) => [after, ...more].map((a) => fold(before.replace(/#/g, f) + v + a.replace(/#/g, f))));
  const good = values.filter((v) => v >= lo && v <= hi).flatMap(rows);
  const wrong = values.filter((v) => v < lo || v > hi).flatMap(rows);
  if (!good.length) return null;
  const nums = new Set();
  for (const [any, tight] of [".", "\\d"].flatMap((d) => [[d, 0], [d, 1], [d, 2]])) {
    const alts = numberAlts(lo, hi, min, max, any, tight);
    if (!alts.length) continue;
    const f = factor(alts);
    for (const l of [alts, f]) nums.add(l.length > 1 ? "(" + l.join("|") + ")" : l[0]);
  }
  const near = before.split("#").pop();
  const next = after.split("#")[0];
  const heads = new Set([""]);
  const f1 = fold(near);
  for (let i = 0; i < f1.length; i++) {
    const s = f1.slice(i);
    if (s.length <= 14 && !CANT.test(s)) heads.add(esc(s));
    for (let n = 2; n <= 7 && i + n <= f1.length; n++) {
      const p = f1.slice(i, i + n);
      if (!CANT.test(p) && !weak(p, 2)) heads.add(esc(p) + ".*");
    }
  }
  if (!before.includes("#")) heads.add("^" + esc(f1));
  const tails = new Set([""]);
  const f2 = fold(next);
  for (let n = 1; n <= Math.min(14, f2.length); n++) if (!CANT.test(f2.slice(0, n))) tails.add(esc(f2.slice(0, n)));
  if (f2 && !after.includes("#") && f2.length <= 40) tails.add(esc(f2) + "$");
  const rest = fold(after); // tudo o que vem depois, com os outros numeros da linha
  for (let i = 1; i < rest.length; i++) {
    for (let n = 1; n <= 6 && i + n <= rest.length; n++) {
      const p = rest.slice(i, i + n);
      if (CANT.test(p)) continue;
      const end = i + n === rest.length ? ["", "$"] : [""];
      for (const e of end) for (const first of ["", esc(f2[0])]) tails.add(first + ".*" + esc(p) + e);
    }
  }
  // hint: menor busca do mod sem o numero; serve de comeco ou de fim
  if (hint && !hint.includes("|")) {
    const cut = hint.split(".*");
    if (cut.length === 2) {
      if (!/\\d/.test(cut[0])) heads.add(cut[0] + ".*");
      tails.add(".*" + cut[1]);
      if (f2) tails.add(esc(f2[0]) + ".*" + cut[1]);
    }
    if (!hint.endsWith("$")) heads.add(hint + ".*");
    if (!hint.startsWith("^")) {
      tails.add(".*" + hint);
      if (f2) tails.add(esc(f2[0]) + ".*" + hint);
    }
  }
  const all = [];
  for (const h of heads) for (const n of nums) for (const t of tails) all.push(h + n + t);
  all.sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  let tries = 0;
  for (const rx of all) {
    if (!/\p{L}/u.test(rx.replace(/\\d/g, ""))) continue; // so numero e fragil: pode bater na faixa "(10-16)"
    const re = new RegExp(rx, "m");
    if (!good.every((l) => re.test(l)) || wrong.some((l) => re.test(l))) continue;
    if (test(re)) return rx;
    if (++tries > limit) break;
  }
  return null;
}

module.exports = { esc, fold, solve, factor, numberAlts, solveNumber, atoms };
