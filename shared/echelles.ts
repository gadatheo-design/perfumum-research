/**
 * Lot R4 : la convention « relation → échelle », publiée. Une ligne par groupe d'objets reliés à une
 * fiche plante : l'origine (une branche de la vue relations, ou une table hors de la vue), le sens, le
 * type d'objet lié, l'échelle, le libellé du groupe, la provenance quand la table ne la porte pas, et
 * la règle en une phrase. La page « Lire une figure » la rend telle quelle ; `figures.portrait`
 * (server/db/portrait.ts) la suit, groupe par groupe.
 *
 * Toute table d'origine de la vue, et toute table hors de la vue qui touche une plante, est soit
 * rangée ici, soit écartée avec sa raison (server/echelles.test.ts).
 */
import type { LigneDEnonceDUnObjet } from "./enonces";
import { sansAccents } from "./ordreNaturel";
import { ECHELLES, lireEchelle, type Echelle } from "./dessin/teintes";
import type { Provenance } from "./provenance";
import type { EnonceAuBord, Groupe, LigneDessinee, Marque, SpecPortrait } from "./dessin/spec";
import { cleDeMarque } from "./dessin/spec";
import { STATUT_DE_PROVENANCE, estEtabli } from "./provenance";

export { ECHELLES, type Echelle };

export const VERSION_DE_LA_CONVENTION = "relation → échelle, version 1 (lot R4, 24.12.2026)";

export type GenreDeLigne = "marques" | "liste" | "voile" | "témoins" | "énoncés";

export interface LigneDeConvention {
  /** La clé du groupe dans la spécification d'une figure. */
  cle: string;
  echelle: Echelle | "témoins" | "énoncés";
  libelle: string;
  /** L'origine, écrite pour un lecteur. */
  origine: string;
  /** Les tables lues. */
  tables: string[];
  sens: "sortant" | "entrant" | "deux sens" | "—";
  typeLie: string;
  /** La provenance, quand la table ne la porte pas ; sinon « celle de la ligne ». */
  sigle: string;
  regle: string;
  genre: GenreDeLigne;
  calculee?: true;
  /** Ce que dit la figure quand le groupe est vide. */
  absence: string;
}

const RATTACHEMENT =
  "Le rattachement est une marque de la couronne matière, dans les deux sens : c'est la seule règle de centre. Sur une espèce, ses matières et variétés ; sur une matière ou une variété, son espèce.";

export const CONVENTION: readonly LigneDeConvention[] = [
  // Moléculaire
  {
    cle: "contient:sortant:molécule",
    echelle: "moléculaire",
    libelle: "Molécules qu'elle contient",
    origine: "vue : contient:sortant:molécule (plant_molecules, litterature_liens)",
    tables: ["plant_molecules", "litterature_liens"],
    sens: "sortant",
    typeLie: "molécule",
    sigle: "celui de la ligne",
    regle:
      "Une ligne LOTUS est une association indexée : ni préparation, ni teneur ; la part n'est dite que si percentage_typical ou percentage est renseigné. Une ligne lue (L, V) a son article : c'est un témoin.",
    genre: "marques",
    absence: "aucune molécule",
  },
  {
    cle: "genes_terpenes",
    echelle: "moléculaire",
    libelle: "Gènes → terpènes",
    origine: "gene_terpene_links (plant_id, molecule_id)",
    tables: ["gene_terpene_links"],
    sens: "sortant",
    typeLie: "gène",
    sigle: "B",
    regle: "Un gène de synthèse et le terpène qu'il produit, relevés pour cette plante ; la marque mène à la molécule quand elle a une fiche.",
    genre: "marques",
    absence: "aucun gène relevé",
  },
  // Matière
  {
    cle: "issue_de:entrant:matière",
    echelle: "matière",
    libelle: "Matières premières qui en sont issues",
    origine: "vue : issue_de:entrant:matière (raw_materials)",
    tables: ["raw_materials"],
    sens: "entrant",
    typeLie: "matière",
    sigle: "B",
    regle: "Une matière première dont la fiche nomme cette plante ; la partie de la plante est dans les détails.",
    genre: "marques",
    absence: "aucune matière première",
  },
  ...(
    [
      ["matiere_de:sortant:plante", "Matière tirée de", "sortant"],
      ["matiere_de:entrant:plante", "Matières tirées de cette plante", "entrant"],
      ["variete_de:sortant:plante", "Variété de", "sortant"],
      ["variete_de:entrant:plante", "Ses variétés", "entrant"],
    ] as const
  ).map(
    ([cle, libelle, sens]): LigneDeConvention => ({
      cle,
      echelle: "matière",
      libelle,
      origine: `vue : ${cle} (plante_rattachements)`,
      tables: ["plante_rattachements"],
      sens,
      typeLie: "plante",
      sigle: "B",
      regle: RATTACHEMENT,
      genre: "marques",
      absence: "aucun rattachement",
    })
  ),
  {
    cle: "chimiotypes",
    echelle: "matière",
    libelle: "Chimiotypes",
    origine: "chemotypes (plant_id)",
    tables: ["chemotypes"],
    sens: "sortant",
    typeLie: "chimiotype",
    sigle: "B",
    regle: "Un chimiotype de cette plante ; la molécule dominante est dans les détails.",
    genre: "marques",
    absence: "aucun chimiotype",
  },
  {
    cle: "variations_saisonnieres",
    echelle: "matière",
    libelle: "Variations saisonnières",
    origine: "seasonal_variations (plant_id)",
    tables: ["seasonal_variations"],
    sens: "sortant",
    typeLie: "saison",
    sigle: "B",
    regle: "Une saison de récolte décrite pour cette plante.",
    genre: "marques",
    absence: "aucune variation saisonnière",
  },
  // Objet
  {
    cle: "recettes_par_matiere",
    echelle: "objet",
    libelle: "Recettes qui emploient une de ses matières",
    origine: "recette_raw_materials ⋈ raw_materials.plant_id (deux sauts)",
    tables: ["recette_raw_materials", "raw_materials", "recettes"],
    sens: "entrant",
    typeLie: "recette",
    sigle: "le plus faible des deux (B)",
    regle: "Deux sauts : la recette emploie une matière première issue de cette plante ; la marque dit par quelle matière.",
    genre: "marques",
    absence: "aucune recette",
  },
  {
    cle: "parfums",
    echelle: "objet",
    libelle: "Parfums qui l'emploient",
    origine: "plant_perfumes (plant_id)",
    tables: ["plant_perfumes"],
    sens: "entrant",
    typeLie: "parfum",
    sigle: "B",
    regle: "Un parfum n'a pas de fiche publique : nom, maison, année ; l'adresse mène à la page des parfums.",
    genre: "marques",
    absence: "aucun parfum",
  },
  {
    cle: "recettes_cigarillos",
    echelle: "objet",
    libelle: "Recettes de cigarillos",
    origine: "cigarillo_recipe_ingredients (plant_id) → cigarillo_recipes (slug)",
    tables: ["cigarillo_recipe_ingredients", "cigarillo_recipes"],
    sens: "entrant",
    typeLie: "recette de cigarillo",
    sigle: "B",
    regle: "Une recette de cigarillo dont un ingrédient est cette plante.",
    genre: "marques",
    absence: "aucune recette de cigarillo",
  },
  {
    cle: "parcours",
    echelle: "objet",
    libelle: "Parcours qui la montrent",
    origine: "journey_items (plant_id) → curated_journeys (code)",
    tables: ["journey_items", "curated_journeys"],
    sens: "entrant",
    typeLie: "parcours",
    sigle: "B",
    regle: "Un parcours olfactif dont une étape montre cette plante.",
    genre: "marques",
    absence: "aucun parcours",
  },
  {
    cle: "echantillons",
    echelle: "objet",
    libelle: "Échantillons photographiés",
    origine: "sample_images (plant_id)",
    tables: ["sample_images"],
    sens: "entrant",
    typeLie: "échantillon",
    sigle: "B",
    regle: "Une photographie d'échantillon rangée sous cette plante.",
    genre: "marques",
    absence: "aucun échantillon photographié",
  },
  {
    cle: "recettes_nommant",
    echelle: "objet",
    libelle: "Recettes qui la nomment dans leur texte",
    origine: "recettes.name, description, formula (nom ou nom latin de la fiche)",
    tables: ["recettes"],
    sens: "entrant",
    typeLie: "recette",
    sigle: "D",
    regle:
      "Calculé, jamais enregistré : le nom ou le nom latin de la fiche, en mots entiers, sans casse ni accents, dans le nom, la description ou la formule d'une recette ; une recette déjà reliée par une matière n'y est pas répétée. Couche éteinte par défaut, un geste l'allume.",
    genre: "marques",
    calculee: true,
    absence: "aucune recette ne la nomme",
  },
  // Corps
  {
    cle: "experiences",
    echelle: "corps",
    libelle: "Expériences olfactives",
    origine: "olfactive_experiences (plant_id)",
    tables: ["olfactive_experiences"],
    sens: "entrant",
    typeLie: "expérience",
    sigle: "B",
    regle: "Une perception rapportée (témoin, période, lieu) ; la référence citée n'est pas vérifiée.",
    genre: "marques",
    absence: "aucune expérience olfactive",
  },
  {
    cle: "descripteurs",
    echelle: "corps",
    libelle: "Descripteurs attribués à la plante",
    origine: "descriptor_plant_links (plant_id)",
    tables: ["descriptor_plant_links"],
    sens: "sortant",
    typeLie: "descripteur",
    sigle: "B",
    regle: "Un descripteur d'odeur attribué à la plante ; sa source est la colonne source (Pred-O3).",
    genre: "marques",
    absence: "aucun descripteur",
  },
  {
    cle: "odeur_decrite",
    echelle: "corps",
    libelle: "Odeur décrite pour ses molécules",
    origine: "pyrfume_olfactory_descriptors ⋈ plant_molecules",
    tables: ["pyrfume_olfactory_descriptors"],
    sens: "—",
    typeLie: "molécule",
    sigle: "B",
    regle: "Un compte et une liste, pas une marque par molécule : une odeur décrite dans un catalogue importé n'est pas une mesure sur la plante.",
    genre: "liste",
    absence: "",
  },
  {
    cle: "profil_en_prose",
    echelle: "corps",
    libelle: "Profil olfactif en prose",
    origine: "plants.olfactive_signature non vide",
    tables: ["plants"],
    sens: "—",
    typeLie: "—",
    sigle: "voile",
    regle: "Pas une marque : une mention « profil en prose, sans auteur ni source ».",
    genre: "voile",
    absence: "",
  },
  // Espace
  {
    cle: "terroirs",
    echelle: "espace",
    libelle: "Terroirs",
    origine: "plant_terroirs → terroirs (hors vue)",
    tables: ["plant_terroirs", "terroirs"],
    sens: "sortant",
    typeLie: "terroir",
    sigle: "B",
    regle: "Un terroir où la plante est cultivée ou récoltée ; ses coordonnées quand elles existent (beaucoup n'en ont pas).",
    genre: "marques",
    absence: "aucun terroir",
  },
  {
    cle: "zones",
    echelle: "espace",
    libelle: "Zones géographiques",
    origine: "plant_geographic_zones → geographic_zones",
    tables: ["plant_geographic_zones", "geographic_zones"],
    sens: "sortant",
    typeLie: "zone",
    sigle: "B",
    regle: "Une zone de conservation ou de concentration où la plante est relevée.",
    genre: "marques",
    absence: "aucune zone géographique",
  },
  {
    cle: "marqueurs",
    echelle: "espace",
    libelle: "Marqueurs de civilisation",
    origine: "civilizational_markers (plant_id)",
    tables: ["civilizational_markers"],
    sens: "entrant",
    typeLie: "marqueur",
    sigle: "B",
    regle: "Un usage de la plante dans une civilisation : civilisation, période et années dans les détails.",
    genre: "marques",
    absence: "aucun marqueur de civilisation",
  },
  {
    cle: "fils_narratifs",
    echelle: "espace",
    libelle: "Fils narratifs",
    origine: "story_elements (entity_type 'plant') → storylines",
    tables: ["story_elements", "storylines"],
    sens: "entrant",
    typeLie: "fil narratif",
    sigle: "B",
    regle: "Un récit du site où la plante tient un rôle ; le rôle dans le récit est dans les détails.",
    genre: "marques",
    absence: "aucun fil narratif",
  },
  {
    cle: "pays_gbif",
    echelle: "espace",
    libelle: "Pays d'occurrence (GBIF)",
    origine: "plants.gbif_countries",
    tables: ["plants"],
    sens: "—",
    typeLie: "pays",
    sigle: "B",
    regle: "Un groupe, une liste ; source GBIF ; importé, pas une relation posée : pas une marque.",
    genre: "liste",
    absence: "",
  },
  {
    cle: "traditions_nommant",
    echelle: "espace",
    libelle: "Traditions qui la nomment dans leur texte",
    origine: "traditions_olfactives.symbolicMaterials, longDescription",
    tables: ["traditions_olfactives"],
    sens: "entrant",
    typeLie: "tradition",
    sigle: "D",
    regle:
      "Calculé, jamais enregistré : le nom ou le nom latin de la fiche, en mots entiers, sans casse ni accents, dans les matériaux symboliques ou la description d'une tradition. Couche éteinte par défaut, un geste l'allume.",
    genre: "marques",
    calculee: true,
    absence: "aucune tradition ne la nomme",
  },
  // Témoins
  {
    cle: "traite_de:entrant:article",
    echelle: "témoins",
    libelle: "Articles qui en traitent",
    origine: "vue : traite_de:entrant:article (bibliography_entity_links)",
    tables: ["bibliography_entity_links", "bibliography_entries"],
    sens: "entrant",
    typeLie: "article",
    sigle: "B, H",
    regle: "Pas une couronne : les articles qui traitent de la fiche sont des témoins ; avec les articles des lignes lues, ils forment la frise.",
    genre: "témoins",
    absence: "",
  },
  {
    cle: "preuves_des_lignes",
    echelle: "témoins",
    libelle: "Articles qui rapportent ses molécules",
    origine: "les preuves des lignes L et V (litterature_liens)",
    tables: ["litterature_liens", "bibliography_entries"],
    sens: "entrant",
    typeLie: "article",
    sigle: "L, V",
    regle: "Les témoins sont la provenance des marques : exclure un témoin retire ses lignes, et seulement elles.",
    genre: "témoins",
    absence: "",
  },
  // Les énoncés de recherche, dans la couronne de leur échelle
  {
    cle: "enonces",
    echelle: "énoncés",
    libelle: "Énoncés du projet",
    origine: "enonces.parObjet pour tous ; sourcesTed.enonces.parFiche pour l'administration (rapprochements_proposes, enonce_entree_liens, enonce_document_liens, document_entree_liens, enonces)",
    tables: ["rapprochements_proposes", "enonce_entree_liens", "enonce_document_liens", "document_entree_liens", "enonces"],
    sens: "entrant",
    typeLie: "énoncé",
    sigle: "N, avec le sigle du pont (V ; ou P, pour l'administration)",
    regle:
      "Rangés dans la couronne de leur échelle (enonces.echelle), en trait N, avec ou sans article à l'appui ; sans échelle : « au bord », listés à part. Un visiteur ne voit que les énoncés publics reliés à la fiche par un pont accepté ; l'administration voit aussi les ponts candidats et les énoncés masqués.",
    genre: "énoncés",
    absence: "aucun énoncé à cette échelle",
  },
];

/** Ce qui touche une plante, ou appartient à la vue, sans être dessiné, et pourquoi. */
export const ECARTEES: Readonly<Record<string, string>> = {
  molecules_recettes: "relie une recette à une molécule : pas un lien de la plante (portrait des recettes, lot suivant).",
  tabac_molecule_links: "relie une fiche tabac à une molécule ; une fiche tabac n'est pas une fiche plante.",
  bibliography_cross_citations: "relie deux articles : une citation entre témoins, pas une marque.",
  molecule_synergies: "relie deux molécules : portrait des molécules, lot suivant.",
  molecular_interactions: "relie deux molécules : portrait des molécules, lot suivant.",
  molecular_transformations: "relie deux molécules : portrait des molécules, lot suivant.",
  pyrolysis_transformations: "relie deux molécules : portrait des molécules, lot suivant.",
  lieux_periodes: "relie deux lieux-périodes des notes de Ted : pas une relation de la plante.",
  rarete_molecules: "relie une fiche RAR à une molécule (notes de Ted) : pas une relation de la plante.",
  olfactive_emissions: "1 745 lignes, dont 1 461 tirées de plant_molecules : un doublon d'enrichissement.",
  raw_material_plants: "23 lignes jugées doublons ou contradictions au lot N4b ; raw_materials.plant_id fait foi.",
  plant_varieties: "101 lignes, doublon probable des variétés rattachées du lot N3 (plante_rattachements fait foi).",
  varieties: "fiches de variétés à part des fiches plante ; les variétés rattachées (plante_rattachements) font foi.",
  cannabis_landraces: "0 ligne par plante.",
  reference_entity_links: "identifiants d'une autre bibliographie, en texte : pas une fiche d'article du site.",
  molecule_evidence: "identifiants d'une autre bibliographie, en texte : pas une fiche d'article du site.",
  litterature_lotus_enonces: "la matière première des lectures LOTUS, pas une relation : les couples posés sont dans plant_molecules et litterature_liens.",
};

/**
 * Les autres tables qui désignent une plante (carte des références, deploy/nettoyage/references.json),
 * absentes de la convention du brief : non dessinées par la version 1, chacune avec sa raison. Celles
 * marquées « à examiner » sont à ranger ou à écarter par une version suivante de la convention.
 */
export const HORS_CONVENTION_V1: Readonly<Record<string, string>> = {
  api_enrichments: "identifiants vérifiés dans des services externes : un journal d'enrichissement, pas une relation.",
  cinema_smellscapes: "identifiants de plantes écrits en texte (linked_plant_ids) : pas une relation posée.",
  olfaction_memory: "identifiants de plantes écrits en texte (related_plant_ids) : pas une relation posée.",
  olfactive_archives: "identifiants de plantes écrits en texte (plant_ids) : pas une relation posée.",
  research_entries: "identifiants de plantes écrits en texte (linked_plant_ids) : pas une relation posée.",
  litterature_lotus_lectures: "le journal des lectures LOTUS (état, nombre d'énoncés), pas une relation.",
  molecule_plant_sources: "vidée au lot N4a : plant_molecules fait foi.",
  plant_samples: "table réservée (échantillons physiques) : jamais lue pour un visiteur.",
  plantes_masquees: "le masquage de la fiche, pas une relation.",
  plant_contributions: "contributions des comptes, en attente de modération : pas une relation publiée.",
  terroir_contributions: "contributions des comptes, en attente de modération : pas une relation publiée.",
  botanical_states: "à examiner : les stades botaniques de la plante, des attributs de la fiche plutôt qu'un objet relié.",
  europeana_bookmarks: "à examiner : signets de recherche vers Europeana (linked_plant_id).",
  extended_supplier_materials: "à examiner : offres de fournisseurs (prix, disponibilité), données commerciales.",
  genomic_plant_links: "à examiner : liens génomiques (référence, axe génomique), candidats de la couronne moléculaire.",
  ghost_variety_plant_links: "à examiner : variétés « fantômes » rattachées à la plante.",
  lost_varieties: "à examiner : variétés disparues de la plante.",
  material_sources: "à examiner : doublon probable de raw_materials.plant_id (partie, méthode d'extraction).",
  perfumum_plant_molecules: "à examiner : doublon probable de plant_molecules (sans source ni provenance).",
  plant_analyses: "à examiner : analyses de laboratoire (profil moléculaire en texte).",
  plant_extractions: "à examiner : extractions décrites (méthode, rendement), candidates de la couronne matière.",
  sustainable_alternatives: "à examiner : une plante proposée en remplacement d'une plante menacée (deux plantes).",
  terp_profile_plants: "à examiner : profils terpéniques qui nomment la plante.",
  terroir_specialties: "à examiner : spécialités d'un terroir, en double de plant_terroirs pour une part.",
  variety_images: "à examiner : images de variétés, en double de sample_images pour une part.",
};

/** Les tables d'origine de la vue relations (migrations des lots N4b et N4d), une fois chacune. */
export const TABLES_DE_LA_VUE: readonly string[] = [
  "plant_molecules",
  "litterature_liens",
  "molecules_recettes",
  "recette_raw_materials",
  "raw_materials",
  "plante_rattachements",
  "tabac_molecule_links",
  "bibliography_entity_links",
  "bibliography_cross_citations",
  "molecule_synergies",
  "molecular_interactions",
  "molecular_transformations",
  "pyrolysis_transformations",
  "lieux_periodes",
  "rapprochements_proposes",
  "enonce_entree_liens",
  "enonce_document_liens",
  "document_entree_liens",
  "rarete_molecules",
];

/** Les tables hors de la vue qui touchent une fiche plante. */
export const TABLES_HORS_VUE: readonly string[] = [
  "gene_terpene_links",
  "chemotypes",
  "seasonal_variations",
  "recettes",
  "plant_perfumes",
  "cigarillo_recipe_ingredients",
  "cigarillo_recipes",
  "journey_items",
  "curated_journeys",
  "sample_images",
  "olfactive_experiences",
  "descriptor_plant_links",
  "pyrfume_olfactory_descriptors",
  "plants",
  "plant_terroirs",
  "terroirs",
  "plant_geographic_zones",
  "geographic_zones",
  "civilizational_markers",
  "story_elements",
  "storylines",
  "traditions_olfactives",
  "enonces",
  "bibliography_entries",
  "olfactive_emissions",
  "raw_material_plants",
  "plant_varieties",
  "varieties",
  "cannabis_landraces",
  "reference_entity_links",
  "molecule_evidence",
  "litterature_lotus_enonces",
];

export const ligneDeConvention = (cle: string): LigneDeConvention | undefined => CONVENTION.find(l => l.cle === cle);

/** Les lignes de convention d'une échelle, dans l'ordre. */
export const groupesDeLEchelle = (echelle: Echelle) => CONVENTION.filter(l => l.echelle === echelle);

export const LIBELLE_D_ECHELLE: Record<Echelle, string> = {
  moléculaire: "ce qu'elle contient",
  matière: "ce qu'on en tire, ce dont elle est tirée",
  objet: "les objets qui l'emploient ou la montrent",
  corps: "ce qu'on en sent",
  espace: "où et quand elle compte",
};

export const CE_QU_UNE_MARQUE_COMPTE =
  "Une marque compte des lignes et des témoins : les lignes de la base qui relient cet objet à la fiche, et les articles qui les soutiennent. Elle ne dit jamais une teneur, ni une solidité : un objet relié par une seule ligne présente dans la base et un objet relu dans sept articles ont chacun une marque ; le second est plus long, pas plus vrai.";

/** Un nom écrit en mots entiers dans un texte, sans casse ni accents ; null sinon. */
export function nommeDansLeTexte(texte: unknown, noms: Array<string | null | undefined>): string | null {
  const t = sansAccents(String(texte ?? ""));
  if (!t) return null;
  for (const nom of noms) {
    const aiguille = sansAccents(String(nom ?? "")).trim().replace(/\s+/g, " ");
    if ([...aiguille].length < 3) continue;
    const motif = aiguille.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
    if (new RegExp(`(?<![\\p{L}\\p{N}])${motif}(?![\\p{L}\\p{N}])`, "u").test(t)) return String(nom);
  }
  return null;
}

// ——— Les énoncés du projet dans les couronnes ———

/**
 * Les énoncés reliés à la fiche, réduits à ce que le portrait lit : ce que rend
 * sourcesTed.enonces.parFiche (administration), ou enoncesPublicsDeLaFiche (visiteur).
 */
export interface EnoncesDeLaFiche {
  /** Tous les énoncés reliés à la fiche par un pont, avec ou sans article. */
  enonces?: Array<{ id: number; cle: string; statut: string; echelle: string | null; sigle: "V" | "P" }>;
  articles: Array<{
    id: number;
    titre: string;
    annee: number | null;
    enonces: Array<{ id: number; cle: string; statut: string; echelle: string | null; sigle: "V" | "P"; par?: Array<{ par: "article" } | { par: "document"; id: number; titre: string }> }>;
  }>;
}

const PONT: Record<"V" | "P", string> = { V: "accepté (V)", P: "candidat (P)" };

/** Les lignes d'enonces.parObjet (publiques, au pont accepté), dans la forme que lit avecEnonces. */
export function enoncesPublicsDeLaFiche(lignes: LigneDEnonceDUnObjet[]): EnoncesDeLaFiche {
  const enonces = lignes.map(l => ({ id: l.id, cle: l.cleCourte, statut: l.statut, echelle: l.echelle, sigle: "V" as const }));
  const articles = new Map<number, EnoncesDeLaFiche["articles"][number]>();
  lignes.forEach((l, i) => {
    for (const a of l.articles) {
      if (!articles.has(a.id)) articles.set(a.id, { ...a, enonces: [] });
      articles.get(a.id)!.enonces.push(enonces[i]);
    }
  });
  return { enonces, articles: [...articles.values()] };
}

/**
 * Ajoute les énoncés à une spécification : chacun entre dans la couronne de son échelle, en trait N,
 * avec le sigle de son pont en détail ; ses articles sont ses témoins, et sans article il est sa
 * propre ligne, sans témoin. Ceux sans échelle vont « au bord ». `publics` : la lecture d'un
 * visiteur, qui ne dit rien des énoncés qu'il ne voit pas. Rend une nouvelle spécification.
 */
export function avecEnonces(spec: SpecPortrait, donnees: EnoncesDeLaFiche, { publics = false }: { publics?: boolean } = {}): SpecPortrait {
  const enonces = new Map<number, { cle: string; statut: string; echelle: string | null; sigle: "V" | "P"; articles: Map<number, "article" | "document"> }>();
  const articles = new Map<number, { titre: string; annee: number | null }>();
  for (const e of donnees.enonces ?? []) enonces.set(e.id, { cle: e.cle, statut: e.statut, echelle: e.echelle, sigle: e.sigle, articles: new Map() });
  for (const a of donnees.articles) {
    articles.set(a.id, { titre: a.titre, annee: a.annee });
    for (const e of a.enonces) {
      const x = enonces.get(e.id) ?? { cle: e.cle, statut: e.statut, echelle: e.echelle, sigle: e.sigle, articles: new Map() };
      if (e.sigle === "V") x.sigle = "V";
      x.articles.set(a.id, e.par?.some(p => p.par === "article") || !e.par ? "article" : "document");
      enonces.set(e.id, x);
    }
  }
  const lignes: LigneDessinee[] = [...spec.lignes];
  const bord: EnonceAuBord[] = [...(spec.bord?.enonces ?? [])];
  const parEchelle = new Map<Echelle, Marque[]>();
  const regle = CONVENTION.find(l => l.cle === "enonces")!;
  const absence = publics ? regle.absence.replace("énoncé", "énoncé public") : regle.absence;
  for (const [id, e] of [...enonces.entries()].sort((a, b) => a[1].cle.localeCompare(b[1].cle, "fr", { numeric: true }) || a[0] - b[0])) {
    const echelle = lireEchelle(e.echelle);
    if (!echelle) {
      if (!bord.some(b => b.id === id)) bord.push({ id, cle: e.cle, sigle: e.sigle });
      continue;
    }
    const groupe = `enonces:${echelle}`;
    const cle = cleDeMarque(groupe, "énoncé", id);
    const temoins = [...e.articles.keys()].sort((a, b) => a - b);
    for (const [article, par] of [...e.articles.entries()].sort((a, b) => a[0] - b[0]))
      lignes.push({ table: par === "article" ? "enonce_entree_liens" : "enonce_document_liens", ligne: `${id}-${article}`, provenance: "N", marque: cle, groupe, temoin: article });
    if (!temoins.length) lignes.push({ table: "enonces", ligne: String(id), provenance: "N", marque: cle, groupe, temoin: null });
    const marques = parEchelle.get(echelle) ?? [];
    marques.push({
      cle,
      type: "énoncé",
      id,
      nom: e.cle,
      adresse: null,
      sigle: "N",
      statut: STATUT_DE_PROVENANCE.N,
      etabli: estEtabli("N"),
      preuves: temoins.length,
      temoins,
      origine: { table: "enonces", ligne: String(id) },
      details: [
        { cle: "pont", libelle: "pont vers la fiche", valeur: PONT[e.sigle] },
        { cle: "statut", libelle: "statut de l'énoncé", valeur: e.statut },
        { cle: "echelle", libelle: "échelle", valeur: echelle },
      ],
      dansLaVue: false,
    });
    parEchelle.set(echelle, marques);
  }

  const couronnes = spec.couronnes.map(c => {
    const marques = (parEchelle.get(c.echelle) ?? []).sort((a, b) => b.temoins.length - a.temoins.length || a.nom.localeCompare(b.nom, "fr", { numeric: true }));
    const sansEnonces = c.groupes.filter(g => !g.cle.startsWith("enonces:"));
    if (!marques.length) return { ...c, groupes: sansEnonces, lacune: c.lacune ? { phrase: c.lacune.phrase.replace(/\.$/, `, ${absence}.`) } : null };
    const groupe: Groupe = {
      cle: `enonces:${c.echelle}`,
      libelle: regle.libelle,
      regle: regle.regle,
      genre: "marques",
      absence,
      total: marques.length,
      parSigle: { N: marques.length },
      marques,
      offset: 0,
      nextOffset: null,
    };
    const parSigle = { ...c.parSigle, N: (c.parSigle.N ?? 0) + marques.length } as Partial<Record<Provenance, number>>;
    return { ...c, groupes: [...sansEnonces, groupe], total: c.total + marques.length, parSigle, lacune: null };
  });

  // Les témoins : ceux des énoncés s'ajoutent ; chacun compte les marques qu'il soutient.
  const temoins = new Map(spec.temoins.map(t => [t.id, { ...t }]));
  for (const [id, a] of articles)
    if (!temoins.has(id)) temoins.set(id, { id, annee: a.annee, titre: [...a.titre].length > 60 ? `${[...a.titre].slice(0, 59).join("").trimEnd()}…` : a.titre, revue: null, adresse: `/articles/${id}`, marques: 0, traite: null });
  const parTemoin = new Map<number, Set<string>>();
  for (const l of lignes) if (l.temoin !== null && l.marque) (parTemoin.get(l.temoin) ?? parTemoin.set(l.temoin, new Set()).get(l.temoin)!).add(l.marque);
  const listeTemoins = [...temoins.values()]
    .filter(t => parTemoin.has(t.id) || t.traite)
    .map(t => ({ ...t, marques: parTemoin.get(t.id)?.size ?? 0 }))
    .sort((a, b) => (a.annee === null ? 1 : 0) - (b.annee === null ? 1 : 0) || (a.annee ?? 0) - (b.annee ?? 0) || a.id - b.id);

  return { ...spec, couronnes, temoins: listeTemoins, lignes, bord: { enonces: bord } };
}
