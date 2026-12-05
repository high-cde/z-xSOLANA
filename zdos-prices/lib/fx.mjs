// Cambio USD->EUR: tassi di riferimento BCE tramite Frankfurter (gratuito, senza chiave). Aggiornato 1 volta al giorno lavorativo.
export async function usdEur(fetchImpl = fetch) {
  const r = await fetchImpl('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR', { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('Frankfurter HTTP ' + r.status);
  const j = await r.json();
  const v = j && j.rates && j.rates.EUR;
  if (!(v > 0)) throw new Error('cambio non valido');
  return { usdEur: v, date: j.date || null, fonte: 'BCE via Frankfurter' };
}
