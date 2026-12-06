/**
 * Lecture du plan du site (lot E) et comparaison avec le routeur.
 *
 * `docs/plan-du-site.tsv` porte une ligne par adresse : ce qu'elle devient
 * (gardée, renommée, redirigée), dans quelle rubrique, sous quel titre. Ce
 * fichier le lit, puis dit, pour une ligne, si l'adresse se comporte dans le
 * code comme la ligne le demande. Les routes viennent de
 * `declaredRoutes()` (server/test-support/client-routes.ts), qui lit
 * `client/src/App.tsx` sans le lancer.
 *
 * Utilisé par server/plan-du-site.test.ts.
 */
import { firstRouteFor, pathOf, type DeclaredRoute } from "./client-routes";

export const COLONNES = [
  "route",
  "rubrique",
  "adresse_canonique",
  "sort",
  "cible",
  "titre",
  "niveau",
  "a_trancher",
  "remarque",
] as const;

/** Les sept rubriques publiques, dans l'ordre du menu. */
export const RUBRIQUES_PUBLIQUES = [
  "Découvrir",
  "Plantes et terroirs",
  "Molécules",
  "Matières et formules",
  "Traditions et patrimoine",
  "Relations",
  "Projet et sources",
] as const;

export const RUBRIQUE_ADMIN = "admin";

/** Une page gardée : au menu, sur la page de sa rubrique, ou hors du menu. */
export const SORTS_GARDES = ["menu", "rubrique", "hors-menu"] as const;
/** Une adresse qui ne fait plus que mener à une page gardée. */
export const SORTS_REDIRIGES = ["rediriger", "retirer"] as const;

export const NIVEAUX = ["découverte", "approfondissement", "données", "sources", "outil"] as const;

export type LignePlan = {
  /** Numéro de ligne dans le fichier, en-tête comprise (la première adresse est à la ligne 2). */
  ligne: number;
  route: string;
  rubrique: string;
  adresseCanonique: string;
  sort: string;
  cible: string;
  titre: string;
  niveau: string;
  aTrancher: string;
  remarque: string;
};

export type Plan = { entete: string[]; lignes: LignePlan[]; largeurs: number[] };

/** Lit le tableur : une ligne par adresse, colonnes séparées par des tabulations, sans guillemets. */
export function lirePlan(tsv: string): Plan {
  const rows = tsv
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter(row => row.length > 0)
    .map(row => row.split("\t"));
  const [entete = [], ...corps] = rows;
  const lignes = corps.map((cells, index) => ({
    ligne: index + 2,
    route: cells[0] ?? "",
    rubrique: cells[1] ?? "",
    adresseCanonique: cells[2] ?? "",
    sort: cells[3] ?? "",
    cible: cells[4] ?? "",
    titre: cells[5] ?? "",
    niveau: cells[6] ?? "",
    aTrancher: cells[7] ?? "",
    remarque: cells[8] ?? "",
  }));
  return { entete, lignes, largeurs: corps.map(cells => cells.length) };
}

export const estGardee = (ligne: LignePlan) => (SORTS_GARDES as readonly string[]).includes(ligne.sort);
export const estRedirigee = (ligne: LignePlan) => (SORTS_REDIRIGES as readonly string[]).includes(ligne.sort);
/** Une page gardée dont l'adresse change : l'ancienne adresse redirige vers la nouvelle. */
export const estRenommee = (ligne: LignePlan) => estGardee(ligne) && ligne.route !== ligne.adresseCanonique;

/** `/plantes/:id` et `/plantes/:slug` sont le même motif : le nom d'un paramètre est indicatif. */
export function motif(adresse: string): string {
  return pathOf(adresse)
    .split("/")
    .map(segment => (segment.startsWith(":") ? ":" : segment))
    .join("/");
}

/** Nombre de paramètres d'un motif. */
export function parametres(adresse: string): number {
  return pathOf(adresse)
    .split("/")
    .filter(segment => segment.startsWith(":")).length;
}

/** Une adresse concrète pour un motif : chaque paramètre vaut un segment quelconque. */
function exemple(adresse: string): string {
  return pathOf(adresse)
    .split("/")
    .map(segment => (segment.startsWith(":") ? "valeur-de-parametre" : segment))
    .join("/");
}

/**
 * Onglet nommé par la remarque d'une redirection (« onglet Bio-Lab » →
 * `bio-lab`) : la valeur attendue de `?tab=`.
 */
export function ongletDe(remarque: string): string | undefined {
  const found = /(?:^|;\s*)onglet\s+([^;]+?)\s*(?:;|$)/i.exec(remarque);
  if (!found?.[1]) return undefined;
  return found[1]
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function ongletVise(adresse: string): string | null {
  const query = adresse.split("#", 1)[0]?.split("?")[1];
  return query ? new URLSearchParams(query).get("tab") : null;
}

/**
 * Ce que fait une adresse aujourd'hui : la première route qui lui correspond
 * (celle que le routeur retient), ou rien. Une route fixe déclarée après une
 * route à paramètre qui la recouvre n'est jamais atteinte : on le voit ici,
 * parce que la première route trouvée n'a pas le motif demandé.
 */
function etatDe(adresse: string, routes: DeclaredRoute[]): { route?: DeclaredRoute; masqueePar?: DeclaredRoute } {
  const first = firstRouteFor(exemple(adresse), routes);
  if (!first) return {};
  if (motif(first.path) !== motif(adresse)) return { masqueePar: first };
  return { route: first };
}

function dire(route: DeclaredRoute): string {
  return route.redirectTo !== undefined ? `redirige vers ${route.redirectTo}` : `affiche ${route.component ?? "une page"}`;
}

/** Pourquoi une adresse n'affiche pas une page, ou `null` si elle en affiche une. */
function pasServie(adresse: string, routes: DeclaredRoute[]): string | null {
  const { route, masqueePar } = etatDe(adresse, routes);
  if (masqueePar) return `masquée par ${masqueePar.path}, déclarée avant elle`;
  if (!route) return "aucune route";
  if (route.redirectTo !== undefined) return `redirige vers ${route.redirectTo}`;
  return null;
}

/**
 * Écart entre une ligne du plan et le code : une phrase, ou `null` si
 * l'adresse se comporte comme la ligne le demande.
 *
 *   - page gardée à son adresse : la route existe, n'est pas masquée, et
 *     affiche une page ;
 *   - page renommée : la page est servie à l'adresse canonique, et
 *     l'ancienne adresse y redirige en un saut ;
 *   - adresse redirigée ou retirée : elle redirige en un saut vers la cible,
 *     qui affiche une page ; si la remarque nomme un onglet, la redirection
 *     l'ouvre (`?tab=`).
 */
export function ecartDe(ligne: LignePlan, routes: DeclaredRoute[]): string | null {
  if (estGardee(ligne) && !estRenommee(ligne)) {
    const defaut = pasServie(ligne.route, routes);
    return defaut === null ? null : `page gardée : ${defaut}`;
  }

  const destination = estRenommee(ligne) ? ligne.adresseCanonique : ligne.cible;
  const constats: string[] = [];

  const defautDestination = pasServie(destination, routes);
  if (defautDestination !== null) {
    constats.push(estRenommee(ligne) ? `${destination} n'est pas encore servie (${defautDestination})` : `la cible ${destination} n'affiche pas de page (${defautDestination})`);
  }

  const { route, masqueePar } = etatDe(ligne.route, routes);
  if (masqueePar) constats.push(`masquée par ${masqueePar.path}, déclarée avant elle`);
  else if (!route) constats.push("aucune route");
  else if (route.redirectTo === undefined) constats.push(`${dire(route)} au lieu de rediriger vers ${destination}`);
  else {
    if (motif(route.redirectTo) !== motif(destination)) constats.push(`redirige vers ${route.redirectTo}, pas vers ${destination}`);
    const onglet = estRedirigee(ligne) ? ongletDe(ligne.remarque) : undefined;
    if (onglet !== undefined && ongletVise(route.redirectTo) !== onglet) constats.push(`n'ouvre pas l'onglet ${onglet}`);
  }

  return constats.length === 0 ? null : constats.join(" ; ");
}

/** La liste versionnée des écarts : une ligne par adresse, « adresse, tabulation, constat ». */
export function lireEcarts(texte: string): Map<string, string> {
  const ecarts = new Map<string, string>();
  for (const row of texte.split(/\r?\n/)) {
    if (row.trim() === "" || row.startsWith("#")) continue;
    const [route = "", ...constat] = row.split("\t");
    ecarts.set(route, constat.join("\t"));
  }
  return ecarts;
}

export function ecrireEcarts(enTete: string, ecarts: Map<string, string>): string {
  const corps = [...ecarts].map(([route, constat]) => `${route}\t${constat}`);
  return `${enTete.trimEnd()}\n${corps.join("\n")}${corps.length ? "\n" : ""}`;
}

/** Adresses déclarées plus d'une fois dans le routeur : seule la première déclaration sert. */
export function declareesDeuxFois(routes: DeclaredRoute[]): string[] {
  const vues = new Map<string, DeclaredRoute>();
  const doubles: string[] = [];
  for (const route of routes) {
    const cle = motif(route.path);
    const premiere = vues.get(cle);
    if (premiere) doubles.push(`${route.path} (ligne ${route.line}) : déjà déclarée ligne ${premiere.line}, où elle ${dire(premiere)}`);
    else vues.set(cle, route);
  }
  return doubles;
}

/** Routes fixes qu'une route à paramètre, déclarée avant elles, recouvre. */
export function masquees(routes: DeclaredRoute[]): string[] {
  const vues = new Set<string>();
  const trouvees: string[] = [];
  for (const route of routes) {
    const cle = motif(route.path);
    if (vues.has(cle)) continue;
    vues.add(cle);
    const { masqueePar } = etatDe(route.path, routes);
    if (masqueePar) trouvees.push(`${route.path} (ligne ${route.line}) : masquée par ${masqueePar.path} (ligne ${masqueePar.line})`);
  }
  return trouvees;
}
