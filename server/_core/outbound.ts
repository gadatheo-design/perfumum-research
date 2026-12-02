/**
 * Délai d'attente des appels sortants (Wikidata, PubChem, GBIF, COCONUT…).
 *
 * Sans `signal`, `fetch` attend indéfiniment : un service externe qui ne
 * répond plus gardait la requête web ouverte, et avec elle une place dans la
 * file du serveur. Tout appel sortant porte donc un délai explicite ;
 * server/outbound-timeouts.test.ts refuse un `fetch(` sans `signal`.
 *
 *   await fetch(url, { signal: outboundSignal() });
 *   await fetch(url, { signal: outboundSignal(OUTBOUND_LONG_TIMEOUT_MS) });
 */

function fromEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 1000 ? Math.min(value, 600_000) : fallback;
}

/** Appel courant à une API : 15 s (OUTBOUND_TIMEOUT_MS pour changer). */
export const OUTBOUND_TIMEOUT_MS = fromEnv("OUTBOUND_TIMEOUT_MS", 15_000);
/** Envoi de fichier, appel à un modèle de langage : 120 s (OUTBOUND_LONG_TIMEOUT_MS). */
export const OUTBOUND_LONG_TIMEOUT_MS = fromEnv("OUTBOUND_LONG_TIMEOUT_MS", 120_000);

export function outboundSignal(ms: number = OUTBOUND_TIMEOUT_MS): AbortSignal {
  return AbortSignal.timeout(ms);
}
