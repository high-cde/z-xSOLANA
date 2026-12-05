// Premi OurVelvet · adattatori fornitore buoni regalo. © 2026 ZDOS1.3
// Nessun codice regalo passa da qui né viene salvato: il fornitore recapita il buono al destinatario.
// "manuale": lo staff invia il buono dalla dashboard del fornitore e registra solo il riferimento d'ordine.
// "tremendous": ordine via API (POST /orders, pagamento da saldo). Serve provider.key in /etc/zdos-premi (mai nei log).
// Stato: l'adattatore Tremendous è scritto sulla documentazione ufficiale e provato solo con un server finto;
// non è mai stato eseguito con un account vero (nessun account creato).
export function makeProvider(cfg, readSecret, fetchImpl = fetch) {
  const name = cfg.provider;
  if (name === "tremendous") {
    return {
      name,
      ready(premioId) {
        return !!readSecret("provider.key") && !!(cfg.provider_prodotti || {})[premioId];
      },
      async deliver({ richiesta, premio }) {
        const key = readSecret("provider.key");
        const product = (cfg.provider_prodotti || {})[premio.id];
        if (!key) throw new Error("chiave fornitore assente");
        if (!product) throw new Error("prodotto fornitore non configurato per " + premio.id);
        const base = /^https:\/\//.test(cfg.provider_url || "") ? cfg.provider_url : "https://api.tremendous.com/api/v2";
        const body = {
          external_id: "ovpremi-" + richiesta.id,
          payment: { funding_source_id: "BALANCE" },
          reward: {
            products: [product],
            value: { denomination: richiesta.valore_cent / 100, currency_code: "EUR" },
            recipient: { email: richiesta.email },
            delivery: { method: "EMAIL", meta: { sender_name: "OurVelvet" } },
          },
        };
        const r = await fetchImpl(base + "/orders", {
          method: "POST",
          headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(20000),
        });
        const j = await r.json().catch(() => ({}));
        if (!(r.status === 200 || r.status === 201) || !j.order || !j.order.id) {
          throw new Error("fornitore " + r.status + " " + String((j.errors && j.errors.message) || "").slice(0, 120));
        }
        return { rif: String(j.order.id), stato_fornitore: String(j.order.status || "") };
      },
    };
  }
  return {
    name: "manuale",
    ready() { return true; },
    async deliver({ rif }) {
      if (!rif) throw new Error("serve il riferimento d'ordine del fornitore");
      return { rif: String(rif).slice(0, 80), stato_fornitore: "manuale" };
    },
  };
}
