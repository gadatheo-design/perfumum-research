/**
 * Bibliographie publique, page par page (lot P, suite 2 : décision de Ted du
 * 13.12).
 *
 * `bibliography.list` rend une page de fiches, comme les catalogues du lot P :
 * 48 par défaut, 200 au plus, avec le total exact et la position de la page
 * suivante. Le filtre et le tri se font dans la requête du serveur
 * (server/db/bibliography.ts) ; ce fichier porte ce que la page et le serveur
 * doivent dire de la même façon : les tris proposés et les limites.
 */

export const BIBLIOGRAPHIE_PAGE_DEFAUT = 48;
export const BIBLIOGRAPHIE_PAGE_MAX = 200;

/**
 * Les tris de la liste. `recentes` est l'ordre d'avant le 13.12 (année de
 * publication, puis date d'ajout, la plus récente d'abord) ; les tris par
 * titre et par auteurs suivent l'ordre alphabétique naturel.
 */
export const TRIS_BIBLIOGRAPHIE = ["recentes", "titre", "auteurs", "ajout"] as const;
export type TriBibliographie = (typeof TRIS_BIBLIOGRAPHIE)[number];

export const LIBELLES_TRI_BIBLIOGRAPHIE: Record<TriBibliographie, string> = {
  recentes: "Publication la plus récente",
  titre: "Titre (A → Z)",
  auteurs: "Auteurs (A → Z)",
  ajout: "Ajout le plus récent",
};

/** Combien de fiches l'aperçu montre : les plus récentes, puis par domaine et par année. */
export const APERCU_RECENTES = 5;
export const APERCU_PAR_GROUPE = 3;
