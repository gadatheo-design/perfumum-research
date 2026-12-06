/**
 * Les redirections du site (lot E, étape 3).
 *
 * Une seule table, `client/src/config/redirections.json`, produite à partir
 * de `docs/plan-du-site.tsv` par `pnpm redirections` (tools/redirections.ts) :
 * ne pas la modifier à la main. Un seul composant la déroule dans le routeur,
 * `Redirection` (client/src/components/Redirection.tsx).
 *
 * Ce fichier porte ce qui se teste sans navigateur : la table, et le calcul
 * de l'adresse d'arrivée.
 */
import table from "../config/redirections.json";

/** `de` : un motif de route (`/plants/:id`). `vers` : l'adresse d'arrivée, avec les mêmes paramètres et, parfois, un onglet (`?tab=`). */
export type Redirection = { de: string; vers: string };

/**
 * Deux groupes, parce que le routeur retient la première route qui
 * correspond : les adresses fixes se déroulent en tête du routeur, les
 * adresses à paramètre à la fin, après toutes les pages.
 */
export type GroupeDeRedirections = "fixes" | "aParametre";

export const REDIRECTIONS: Record<GroupeDeRedirections, Redirection[]> = {
  fixes: table.fixes,
  aParametre: table.aParametre,
};

/** Ce qu'on lit de l'adresse du navigateur (`window.location` convient). */
export type AdresseCourante = { pathname: string; search: string; hash: string };

/**
 * L'adresse où mène une redirection, pour l'adresse que le visiteur a
 * demandée. Elle garde :
 *
 *   - les paramètres : `/plants/12` → `/plantes/12`. Ils sont repris tels
 *     qu'ils sont écrits dans l'adresse, sans décodage ;
 *   - la chaîne de requête : `/plants?search=rose` → `/plantes?search=rose`.
 *     Si la redirection ouvre un onglet, il s'ajoute à la requête, et
 *     l'emporte sur un `tab` déjà présent ;
 *   - l'ancre : `/plants#carte` → `/plantes#carte`.
 */
export function adresseRedirigee({ de, vers }: Redirection, courante: AdresseCourante): string {
  const [chemin = "", requeteDeLaTable = ""] = vers.split("?");

  const segments = courante.pathname.split("/");
  const valeurs = new Map<string, string>();
  de.split("/").forEach((segment, rang) => {
    if (segment.startsWith(":")) valeurs.set(segment.slice(1), segments[rang] ?? "");
  });
  const cheminRempli = chemin
    .split("/")
    .map(segment => (segment.startsWith(":") ? (valeurs.get(segment.slice(1)) ?? segment) : segment))
    .join("/");

  let requete = courante.search.replace(/^\?/, "");
  if (requeteDeLaTable !== "") {
    const fusion = new URLSearchParams(requete);
    for (const [cle, valeur] of new URLSearchParams(requeteDeLaTable)) fusion.set(cle, valeur);
    requete = fusion.toString();
  }

  return cheminRempli + (requete === "" ? "" : `?${requete}`) + courante.hash;
}
