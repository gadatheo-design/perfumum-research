/**
 * Réponses enregistrées d'OpenAlex, pour des tests qui ne touchent pas le réseau (lot L).
 *
 * Chaque fichier de `server/test-support/openalex/` porte l'adresse demandée, la date, le statut,
 * les en-têtes utiles (`x-ratelimit-*`, `retry-after`) et le corps. Les fichiers qui ont un champ
 * `source` ne sont pas des enregistrements : ils sont écrits d'après la documentation, faute de
 * pouvoir provoquer la réponse (un refus 429, `/rate-limit` avec une clé).
 */
import fs from "node:fs";
import path from "node:path";

export type Recorded = {
  demande: string;
  enregistre_le: string;
  source?: string;
  statut: number;
  entetes: Record<string, string>;
  corps: unknown;
};

const dossier = path.join(import.meta.dirname, "openalex");

export function recorded(nom: string): Recorded {
  return JSON.parse(fs.readFileSync(path.join(dossier, `${nom}.json`), "utf8")) as Recorded;
}

/** La réponse HTTP d'un enregistrement, telle que `fetch` la rendrait. */
export function responseOf(enregistrement: Recorded, entetes: Record<string, string> = {}): Response {
  const corps = typeof enregistrement.corps === "string" ? enregistrement.corps : JSON.stringify(enregistrement.corps);
  return new Response(corps, { status: enregistrement.statut, headers: { ...enregistrement.entetes, ...entetes } });
}

export type FakeCall = { url: string; headers: Record<string, string>; signal: AbortSignal | null; at: number };

/**
 * Un faux `fetch` : `repondre` reçoit l'adresse et le numéro de l'appel, et rend une réponse (ou
 * lève une erreur). Chaque appel est noté, avec ses en-têtes et l'heure de l'horloge du test.
 */
export function fakeFetch(repondre: (url: URL, index: number) => Response | Promise<Response>, horloge: () => number = Date.now) {
  const calls: FakeCall[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? String(input) : input.url);
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((valeur, cle) => {
      headers[cle.toLowerCase()] = valeur;
    });
    calls.push({ url: url.toString(), headers, signal: init?.signal ?? null, at: horloge() });
    return repondre(url, calls.length - 1);
  }) as typeof fetch;
  return { fetch: fetchImpl, calls };
}

/**
 * Une horloge de test : `sleep` n'attend pas, il avance le temps. Plusieurs attentes lancées
 * ensemble se réveillent dans l'ordre de leur échéance, comme avec une vraie horloge.
 */
export function fakeClock(depart = Date.UTC(2026, 11, 11, 10, 0, 0)) {
  let maintenant = depart;
  const attentes: number[] = [];
  const file: Array<{ echeance: number; reveiller: () => void }> = [];
  let planifie = false;
  const planifier = () => {
    if (planifie) return;
    planifie = true;
    // Une tâche, pas une microtâche : le code réveillé a fini de courir avant le réveil suivant.
    setTimeout(() => {
      planifie = false;
      file.sort((a, b) => a.echeance - b.echeance);
      const prochaine = file.shift();
      if (!prochaine) return;
      maintenant = Math.max(maintenant, prochaine.echeance);
      prochaine.reveiller();
      if (file.length > 0) planifier();
    }, 0);
  };
  return {
    now: () => maintenant,
    sleep: (ms: number) =>
      new Promise<void>(resolve => {
        attentes.push(ms);
        file.push({ echeance: maintenant + ms, reveiller: resolve });
        planifier();
      }),
    avancer: (ms: number) => {
      maintenant += ms;
    },
    attentes,
  };
}
