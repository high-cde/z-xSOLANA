// Provider DIA "Lumina" (infrastruttura oracle di nuova generazione). SEGNAPOSTO.
// TODO migrazione (scadenza v1: 20/12/2026): DIA indica che Lumina espone i feed on-chain (oracoli EVM su DIA Lasernet,
// lettura con getValue/updates) e che l'accesso REST sostitutivo si concorda scrivendo a support@diadata.org.
// Quando ci sarà un endpoint REST compatibile: basta DIA_PROVIDER=v1 con DIA_BASE_URL nuovo (+ DIA_API_KEY).
// Se invece sarà lettura on-chain: implementare qui getQuotedAssets/getQuote con la stessa interfaccia di dia-v1.mjs
// e impostare DIA_PROVIDER=lumina. Finché non è configurato, il servizio risponde "n/d" per DIA, mai valori inventati.
export const NAME = 'lumina';
export function create() {
  const nc = () => { const e = new Error('lumina_non_configurato'); e.status = 501; throw e; };
  return { name: NAME, base: null, getQuotedAssets: nc, getQuote: nc };
}
