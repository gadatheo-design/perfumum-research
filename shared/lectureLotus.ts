/**
 * Lot L3, 14.12 : les erreurs d'une lecture de LOTUS, et les boutons d'une lecture.
 *
 * Lu par le serveur (liste des plantes en erreur) et par la page /admin/bibliographie/lotus.
 *
 * La sorte d'une erreur se lit dans le message de server/utils/sparql.ts (sparqlQuery). Depuis le
 * lot L4, la lecture l'appelle avec un nouvel essai et 55 s par essai, page par page
 * (server/litterature/lotusPages.ts) : une page en panne est réessayée ou redécoupée (500, 250,
 * 125 lignes) avant que la plante soit déclarée en erreur. Les lectures d'avant le lot L4 avaient
 * 2 nouveaux essais de 25 s, en une seule requête.
 *   - délai : aucune réponse dans le délai, après les nouveaux essais (AbortError) ;
 *   - débit : Wikidata a répondu 429 ou 503 trois fois (nouvel essai, Retry-After respecté) ;
 *   - serveur : une autre erreur 5xx (500, 502, 504…) ;
 *   - illisible : la réponse n'est pas du JSON (page d'erreur HTML, réponse coupée) ;
 *   - réseau : connexion refusée, coupée, nom introuvable, réponse interrompue (« terminated ») ;
 *   - autre : le reste (une erreur 4xx, par exemple).
 */

export type SorteDErreurLotus = "délai" | "débit" | "serveur" | "illisible" | "réseau" | "autre";

export const SORTES_D_ERREUR_LOTUS: Record<SorteDErreurLotus, string> = {
  "délai": "Wikidata n'a pas répondu dans le délai, même par petites pages",
  "débit": "Wikidata limite le débit : HTTP 429 ou 503, même après de nouveaux essais",
  serveur: "erreur du serveur de Wikidata : HTTP 5xx, même par petites pages",
  illisible: "réponse illisible (pas du JSON, ou coupée), même par petites pages",
  "réseau": "réseau : connexion refusée, coupée ou interrompue",
  autre: "autre erreur",
};

export function sorteDErreurLotus(message: string | null | undefined): SorteDErreurLotus {
  const m = message ?? "";
  if (/timed out|AbortError|ETIMEDOUT/i.test(m)) return "délai";
  if (/rate limited|HTTP 429\b|HTTP 503\b/i.test(m)) return "débit";
  if (/SPARQL HTTP 5\d\d\b/.test(m)) return "serveur";
  if (/JSON|Unexpected token|Unexpected end|SyntaxError/i.test(m)) return "illisible";
  if (/fetch failed|ECONNRESET|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|socket hang up|network|\bterminated\b/i.test(m)) return "réseau";
  return "autre";
}

/**
 * Les boutons d'une lecture. `tourne` : le service la fait tourner en ce moment.
 * - « Reprendre » : une lecture pas finie (interrompue, ou « en cours » mais arrêtée par un
 *   redémarrage). Elle saute les plantes lues et relit celles en erreur.
 * - « Relire les plantes en erreur » : une lecture finie qui a des plantes en erreur. Seules
 *   celles-là sont relues.
 * - « Abandonner » (lot N2) : une lecture pas finie qui ne tourne pas. Abandonnée, elle ne se
 *   reprend plus et ne s'applique pas.
 */
export function actionsDeLaLecture(l: { etat: string; erreurs: number; tourne: boolean }): {
  reprendre: boolean;
  relireErreurs: boolean;
  abandonner: boolean;
} {
  if (l.tourne || l.etat === "abandonné") return { reprendre: false, relireErreurs: false, abandonner: false };
  if (l.etat !== "fini") return { reprendre: true, relireErreurs: false, abandonner: true };
  return { reprendre: false, relireErreurs: l.erreurs > 0, abandonner: false };
}
