/**
 * Lot V1 : le vocabulaire du projet, côté serveur et côté page. Un concept est une notion, avec ses
 * noms ; les mots d'une langue (lot M1, shared/lexique.ts) sont autre chose.
 */
export const GENRES_DE_LIBELLE = ["préféré", "synonyme", "caché"] as const;
export const TYPES_D_ALIGNEMENT = ["alignement_exact", "alignement_proche", "alignement_plus_large"] as const;
export type TypeDAlignement = (typeof TYPES_D_ALIGNEMENT)[number];
export type TypeDeLien = "plus_large" | "associé" | TypeDAlignement;

export type LibelleDeConcept = { forme: string; langue: string | null; genre: (typeof GENRES_DE_LIBELLE)[number]; source: string | null };
export type LienDeConcept = { type: TypeDeLien; cle: string | null; uri: string | null; provenance?: string };

export type ConceptDuVocabulaire = {
  id: number;
  cle: string;
  statut: "brouillon" | "publié" | "retiré";
  definition: string | null;
  definitionSource: string | null;
  note: string | null;
  categorie: string | null;
  remplacePar: string | null;
  libelles: LibelleDeConcept[];
  liens: LienDeConcept[];
  origines: Array<{ table: string; id: number }>;
};

export const LICENCE_DU_VOCABULAIRE = { nom: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/", page: "https://creativecommons.org/licenses/by/4.0/deed.fr" };
export const ADRESSE_EXPORT_VOCABULAIRE = "/exports/vocabulaire.ttl";

/** Une adresse qui ne dépend d'aucun nom de domaine : elle survit à un déménagement du site. */
export const URI_DU_SCHEMA = "urn:perfumum:vocabulaire";
export const uriDuConcept = (cle: string) => `urn:perfumum:concept:${cle}`;
export const adresseDuConcept = (cle: string) => `/glossaire/${cle}`;

/** Le terme à afficher : le préféré français, sinon le premier préféré. */
export const termePrefere = (c: Pick<ConceptDuVocabulaire, "cle" | "libelles">): string => {
  const preferes = c.libelles.filter(l => l.genre === "préféré");
  return (preferes.find(l => l.langue === "fr") ?? preferes[0])?.forme ?? c.cle;
};

export const NOMS_DES_ALIGNEMENTS: Record<TypeDAlignement, string> = {
  alignement_exact: "Même notion",
  alignement_proche: "Notion proche",
  alignement_plus_large: "Notion plus large",
};

const LANGUES: Record<string, string> = { fr: "français", en: "anglais", es: "espagnol", it: "italien", de: "allemand", nl: "néerlandais", la: "latin", ar: "arabe", zh: "chinois", ja: "japonais" };
export const nomDeLaLangue = (code: string | null) => (code === null ? "langue non renseignée" : (LANGUES[code] ?? code));

const NOMS_ODEUROPA: Record<string, string> = {
  "olfactory-objects": "Objets olfactifs",
  "fragrant-spaces": "Lieux odorants",
  "olfactory-gestures": "Gestes olfactifs",
  noses: "Nez",
};
/**
 * Le même numéro désigne des choses différentes d'un vocabulaire à l'autre : l'adresse entière seule
 * identifie un concept.
 */
export function lireAdresseOdeuropa(uri: string): { vocabulaire: string; nom: string; numero: string } | null {
  const m = /^http:\/\/data\.odeuropa\.eu\/vocabulary\/([a-z-]+)\/(\d+)$/.exec(uri);
  return m && NOMS_ODEUROPA[m[1]] ? { vocabulaire: m[1], nom: NOMS_ODEUROPA[m[1]], numero: m[2] } : null;
}
/** La page du concept dans le Skosmos d'Odeuropa. */
export function adresseDansOdeuropa(uri: string): string | null {
  const a = lireAdresseOdeuropa(uri);
  // Leur site écrit « olfactory_objects », alors que l'adresse du concept écrit « olfactory-objects » (vérifié le 29.12).
  return a && `https://vocab.odeuropa.eu/${a.vocabulaire === "olfactory-objects" ? "olfactory_objects" : a.vocabulaire}/en/page/${a.numero}`;
}
