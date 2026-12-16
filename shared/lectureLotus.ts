/**
 * Lot L3, 14.12 : les erreurs d'une lecture de LOTUS, et les boutons d'une lecture.
 *
 * Lu par le serveur (liste des plantes en erreur) et par la page /admin/bibliographie/lotus.
 *
 * La sorte d'une erreur se lit dans le message de server/utils/sparql.ts (sparqlQuery, appelé
 * par la lecture avec 2 nouveaux essais et 25 s par essai) :
 *   - délai : aucune réponse en 25 s, trois fois de suite (AbortError, nouvel essai) ;
 *   - débit : Wikidata a répondu 429 ou 503 trois fois (nouvel essai, Retry-After respecté) ;
 *   - serveur : une autre erreur 5xx (500, 502, 504…), sans nouvel essai ;
 *   - illisible : la réponse n'est pas du JSON (page d'erreur HTML, réponse coupée), sans
 *     nouvel essai ;
 *   - réseau : connexion refusée, coupée, nom introuvable (nouvel essai) ;
 *   - autre : le reste (une erreur 4xx, par exemple).
 */

export type SorteDErreurLotus = "délai" | "débit" | "serveur" | "illisible" | "réseau" | "autre";

export const SORTES_D_ERREUR_LOTUS: Record<SorteDErreurLotus, string> = {
  "délai": "Wikidata n'a pas répondu en 25 s (3 essais)",
  "débit": "Wikidata limite le débit : HTTP 429 ou 503 (3 essais)",
  serveur: "erreur du serveur de Wikidata : HTTP 5xx (sans nouvel essai)",
  illisible: "réponse illisible : pas du JSON (sans nouvel essai)",
  "réseau": "réseau : connexion refusée ou coupée (3 essais)",
  autre: "autre erreur",
};

export function sorteDErreurLotus(message: string | null | undefined): SorteDErreurLotus {
  const m = message ?? "";
  if (/timed out|AbortError|ETIMEDOUT/i.test(m)) return "délai";
  if (/rate limited|HTTP 429\b|HTTP 503\b/i.test(m)) return "débit";
  if (/SPARQL HTTP 5\d\d\b/.test(m)) return "serveur";
  if (/JSON|Unexpected token|Unexpected end|SyntaxError/i.test(m)) return "illisible";
  if (/fetch failed|ECONNRESET|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|socket hang up|network/i.test(m)) return "réseau";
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
