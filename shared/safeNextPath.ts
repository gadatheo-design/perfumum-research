/**
 * Où aller après la connexion : le paramètre `next` de `/connexion` (`/login` jusqu'à l'étape 5 du lot E).
 *
 * Le paramètre vient de l'adresse : n'importe qui peut l'écrire dans un lien
 * (`/connexion?next=//autre-site`). Il n'est suivi que s'il désigne un chemin du
 * même site ; tout le reste ramène à l'accueil. Sont refusés :
 *   - une adresse absolue (`https://…`, `javascript:…`) ou sans barre initiale ;
 *   - `//…` : une adresse sans protocole, donc un autre site ;
 *   - toute barre inverse : le navigateur la lit comme une barre (`/\…`) ;
 *   - les caractères de contrôle et les espaces, que le navigateur retire
 *     avant de lire l'adresse (`/<tab>/…` devient `//…`).
 * En dernier contrôle, l'adresse est résolue comme le ferait le navigateur :
 * elle doit rester sur le site.
 *
 * Une seule définition, lue par la page de connexion
 * (client/src/pages/Login.tsx) et par son test (server/login-next.test.ts).
 */
const HOME = "/";
/** Site fictif, pour résoudre l'adresse comme le navigateur. */
const PROBE_ORIGIN = "https://site.invalid";

export function safeNextPath(next: string | null | undefined): string {
  if (!next || next[0] !== "/" || next[1] === "/") return HOME;
  // Barre inverse, caractères de contrôle (dont tabulation et retours à la ligne), espaces.
  if (/[\\\u0000-\u0020\u007f-\u00a0\u2028\u2029]/.test(next)) return HOME;
  try {
    if (new URL(next, PROBE_ORIGIN).origin !== PROBE_ORIGIN) return HOME;
  } catch {
    return HOME;
  }
  return next;
}
