"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { typical, slimOffers, indexStatic, exchangeUrl } = require("../src/trade");

test("preco tipico ignora iscas muito abaixo do resto", () => {
  const offers = [1, 65, 65, 70, 75, 80, 100, 150].map((unit) => ({ unit }));
  assert.strictEqual(typical(offers), 70);
  assert.strictEqual(typical([]), null);
  assert.strictEqual(typical([{ unit: 3 }]), 3);
});

test("oferta da troca de moedas vira preco por unidade", () => {
  const r = { id: "abc", listing: { indexed: "2026-12-12T19:23:55+00:00", account: { lastCharacterName: "Main", online: { status: "afk" } },
    offers: [{ exchange: { currency: "exalted", amount: 65 }, item: { currency: "divine", amount: 1, stock: 3 } }] } };
  const [o] = slimOffers(r);
  assert.deepStrictEqual([o.unit, o.payCur, o.getCur, o.stock, o.seller, o.afk], [65, "exalted", "divine", 3, "Main", true]);
  assert.deepStrictEqual(slimOffers({ listing: { offers: [{ exchange: { amount: 0 }, item: { amount: 1 } }] } }), []);
});

test("lista de moedas do trade pula separadores e codigos estranhos", () => {
  const list = indexStatic({ result: [{ id: "Currency", entries: [{ id: "sep", text: "x" }, { id: "divine", text: "Divine Orb", image: "/gen/image/a/b.png" }, { id: "bad id", text: "y" }] }] });
  assert.deepStrictEqual(list, [{ id: "divine", text: "Divine Orb", image: "https://web.poecdn.com/gen/image/a/b.png", group: "Currency" }]);
  assert.strictEqual(exchangeUrl("pt", "Standard", "abc"), "https://br.pathofexile.com/trade2/exchange/poe2/Standard/abc");
  assert.strictEqual(exchangeUrl("en", "Standard", "a/b"), null);
});

test("faustus: guarda o par mais negociado e recusa moeda estranha", () => {
  const { slim } = require("../src/price");
  const raw = {
    core: { primary: "divine", rates: { exalted: 144.9, chaos: 27.05 } },
    items: [{ id: "alch", name: "Orb of Alchemy", detailsId: "orb-of-alchemy" }, { id: "x", name: "X", detailsId: "x" }],
    lines: [
      { id: "alch", primaryValue: 0.01108, volumePrimaryValue: 249.5, maxVolumeCurrency: "exalted", maxVolumeRate: 0.6229 },
      { id: "x", primaryValue: 1, maxVolumeCurrency: "<b>", maxVolumeRate: 2 },
    ],
  };
  const d = slim("exchange", raw);
  assert.deepStrictEqual(d.lines[0].pair, { cur: "exalted", rate: 0.6229 });
  assert.strictEqual(d.lines[1].pair, null);
  assert.strictEqual(d.rates.exalted, 144.9);
});
