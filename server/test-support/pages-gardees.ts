/**
 * Les pages gardées du plan du site, prêtes à être ouvertes dans un
 * navigateur (lot E, étape 1 bis).
 *
 * Une page gardée affiche l'en-tête du site une fois, son pied de page une
 * fois, et un seul fil d'Ariane. Le garde-fou
 * (server/standalone-garde-fou.test.ts) ouvre chaque ligne gardée de
 * `docs/plan-du-site.tsv` et compte. Ce fichier lui donne l'adresse à ouvrir
 * pour chaque ligne, et la liste des pages qui échappent à la règle, chacune
 * avec sa raison.
 */
import { estGardee, RUBRIQUE_ADMIN, type LignePlan } from "./plan-du-site";

/**
 * Valeur d'un paramètre d'adresse dans la base de test : `deploy/test-db/load.mjs`
 * remplit chaque colonne de texte par « colonne-numéro de ligne ».
 */
const VALEURS: Record<string, string> = {
  code: "code-1",
  slug: "slug-1",
  name: "name-1",
  genus: "genus-1",
  // Lot M1 : un mot du corpus (research/mots/mots.json), pas une ligne de la base.
  cle: "xun",
};

/** `/plantes/:id` → `/plantes/1`, `/storyline/:slug` → `/storyline/slug-1`. */
export function adresseDExemple(route: string): string {
  return route
    .split("/")
    .map(segment => (segment.startsWith(":") ? (VALEURS[segment.slice(1)] ?? "1") : segment))
    .join("/");
}

export type Exception = {
  raison: string;
  /** Ce que la page affiche, si elle s'ouvre : absent, la page n'est pas comptée. */
  attendu?: { entetes: number; pieds: number };
};

/**
 * Pages publiques qui n'affichent pas un en-tête et un pied de page.
 * La liste ne s'allonge pas sans raison écrite ; une page réparée en sort.
 */
export const PAGES_HORS_REGLE: Record<string, Exception> = {
  "/login": { raison: "page de connexion, plein écran par construction", attendu: { entetes: 0, pieds: 0 } },
  "/404": { raison: "page introuvable, plein écran par construction", attendu: { entetes: 0, pieds: 0 } },
  "/compare": {
    raison: "sans sélection, la page affiche son en-tête mais pas de pied de page (contenu de la page, relevé dans le rapport du lot E)",
    attendu: { entetes: 1, pieds: 0 },
  },
  "/prototypes/:code": {
    raison:
      "aucun prototype de la base de test ne se retrouve par son code : la page affiche « Prototype non trouvé », avec son en-tête mais sans pied de page (contenu de la page, relevé dans le rapport du lot E)",
    attendu: { entetes: 1, pieds: 0 },
  },
  // /spectres-masse et /landraces/:slug ont quitté cette liste le 07.12 : la suite du lot E0 les a réparées
  // (pull request #6), elles affichent un en-tête et un pied de page. /recette/:id, réparée elle aussi,
  // s'affichait sans l'un ni l'autre : elle quitte la liste au début de l'étape 5 (décision du 07.12).
  // /storyline/:slug (servie à /fils-narratifs/:slug) a quitté cette liste le 09.12 : elle ne plante plus sur une
  // colonne qui n'est pas un tableau JSON (lot E, étape 7 c), et affiche un en-tête et un pied de page.
};

/**
 * Pages d'administration dont on exige, comme d'une page publique, un en-tête
 * et un pied de page : celles qu'une réparation a laissées sans l'un ni
 * l'autre. Les autres pages d'administration attendent leur coquille (lot D).
 */
export const PAGES_ADMIN_COMPTEES: ReadonlySet<string> = new Set([
  // Réparée par la suite du lot E0 (pull request #6) ; décision du 07.12.
  "/admin/liaison-cigarillos-molecules",
]);

export type PageGardee = {
  /** La ligne du plan (colonne `route`) ; c'est elle qui indexe `PAGES_HORS_REGLE`. */
  route: string;
  /** L'adresse à ouvrir : celle où la page est servie. */
  adresse: string;
  rubrique: string;
  /** Une page d'administration peut n'avoir ni en-tête ni pied de page du site (sa coquille relève du lot D). */
  admin: boolean;
  exception?: Exception;
};

/**
 * `adresseServie` : l'adresse où la page d'une ligne est servie aujourd'hui —
 * son adresse canonique une fois la route déplacée (étapes 4 et 5 du lot E),
 * sa route actuelle sinon. Sans lui, la route actuelle.
 */
export function pagesGardees(lignes: LignePlan[], adresseServie: (ligne: LignePlan) => string = ligne => ligne.route): PageGardee[] {
  return lignes.filter(estGardee).map(ligne => ({
    route: ligne.route,
    adresse: adresseDExemple(adresseServie(ligne)),
    rubrique: ligne.rubrique,
    admin: ligne.rubrique === RUBRIQUE_ADMIN,
    exception: PAGES_HORS_REGLE[ligne.route],
  }));
}

export type Compte = { entetes: number; pieds: number; filsAriane: number };

/**
 * Ce qu'une page doit afficher, ou `null` si elle le fait.
 *
 *   - page publique : un en-tête, un pied de page ;
 *   - page d'administration : au plus un de chaque, sauf celles de `PAGES_ADMIN_COMPTEES`, comptées comme une page publique ;
 *   - partout : au plus un fil d'Ariane.
 */
export function defautDe(page: PageGardee, compte: Compte): string | null {
  const defauts: string[] = [];
  const attendu = page.exception?.attendu ?? (page.admin && !PAGES_ADMIN_COMPTEES.has(page.route) ? undefined : { entetes: 1, pieds: 1 });
  if (attendu) {
    if (compte.entetes !== attendu.entetes) defauts.push(`${compte.entetes} en-tête(s) au lieu de ${attendu.entetes}`);
    if (compte.pieds !== attendu.pieds) defauts.push(`${compte.pieds} pied(s) de page au lieu de ${attendu.pieds}`);
  } else {
    if (compte.entetes > 1) defauts.push(`${compte.entetes} en-têtes`);
    if (compte.pieds > 1) defauts.push(`${compte.pieds} pieds de page`);
  }
  if (compte.filsAriane > 1) defauts.push(`${compte.filsAriane} fils d'Ariane`);
  return defauts.length === 0 ? null : defauts.join(", ");
}
