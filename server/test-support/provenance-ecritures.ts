/**
 * Lot N4b, 2.1 : chaque chemin d'écriture d'un lien pose sa provenance.
 *
 * Les neuf tables qui portent la colonne `provenance` (migration 2026-12-20-lot-n4-relations.sql),
 * plus rarete_molecules (lot N4d, migration 2026-12-21-lot-n4d-raretes.sql), et, fichier par
 * fichier, ce qui y écrit une ligne et la provenance qu'il pose :
 * - un formulaire d'administration (Ted) : V ; un formulaire ouvert à tout compte connecté pose V
 *   pour un administrateur, P pour un autre compte (`provenanceDuFormulaire`) ;
 * - l'application de LOTUS : L ;
 * - l'import des notes de Ted : N (ses énoncés, que la vue relations marque N, et, depuis le lot
 *   N4d, les mentions de molécules des fiches RAR, rarete_molecules) ;
 * - une proposition d'un algorithme (rapprochement automatique, modèle de langage, liste écrite
 *   dans le code rapprochée par le nom) : P ;
 * - l'import d'une base externe qui ne garde pas l'article (KNApSAcK, la liste de synergies du
 *   code) : B, comme la règle de n4-provenance.mjs pour les lignes déjà en base ;
 * - un script de nettoyage : la provenance de la ligne d'origine ; une ligne nouvelle sans origine
 *   à suivre, B (n4-recettes, n4-doublons), ou H pour un lien converti d'un texte (n4-articles-json).
 *
 * `server/provenance-ecritures.test.ts` cherche chaque écriture (INSERT en SQL, `.insert(…)` de
 * Drizzle) dans server/, shared/, deploy/ et tools/ : elle doit nommer la provenance, et son fichier
 * doit être ici. Un fichier « appel » n'écrit pas lui-même : il passe la provenance à une fonction
 * qui écrit (createPlantMoleculeLink, insertMoleculeRecetteAssociation, createMolecularInteraction).
 */
import type { Provenance } from "../../shared/provenance";

export const TABLES_A_PROVENANCE = [
  "plant_molecules",
  "molecules_recettes",
  "recette_raw_materials",
  "bibliography_entity_links",
  "molecule_synergies",
  "molecular_interactions",
  "molecular_transformations",
  "pyrolysis_transformations",
  "tabac_molecule_links",
  "rarete_molecules",
  // Lot V1 : les liens du vocabulaire (migration 2026-12-30-lot-v1-vocabulaire.sql).
  "concept_liens",
] as const;

/** Les mêmes tables, sous leur nom Drizzle (bibliography_entity_links n'a pas de déclaration). */
export const DRIZZLE_A_PROVENANCE = [
  "plantMolecules",
  "moleculesRecettes",
  "recetteRawMaterials",
  "moleculeSynergies",
  "molecularInteractions",
  "molecularTransformations",
  "pyrolysisTransformations",
  "tabacMoleculeLinks",
  "rareteMolecules",
  "conceptLiens",
] as const;

export type Ecriture = { ecrit: "insert" | "appel"; sigles: Provenance[]; raison: string };

export const ECRITURES_DE_PROVENANCE: Record<string, Ecriture> = {
  // ─── concept_liens (lot V1) ────────────────────────────────────────────────
  "deploy/glossaire/v1-ecrire.mjs": { ecrit: "insert", sigles: ["V"], raison: "les liens entre concepts que Ted a écrits dans le fichier des décisions" },
  "deploy/glossaire/v1-odeuropa.mjs": { ecrit: "insert", sigles: ["V"], raison: "les équivalences vers Odeuropa que Ted a acceptées une à une" },
  // ─── plant_molecules ───────────────────────────────────────────────────────
  "server/routers/moleculeManager.ts": { ecrit: "insert", sigles: ["V"], raison: "addPlantMoleculeRelation : formulaire d'administration" },
  "server/db/molecules-plant-sources.ts": {
    ecrit: "insert",
    sigles: ["V"],
    raison: "addMoleculeToPlant (administration) ; createPlantMoleculeLink reçoit la provenance de son appelant",
  },
  "server/routers/contributor.ts": { ecrit: "appel", sigles: ["V"], raison: "createPlantMoleculeLink : formulaire d'administration" },
  "server/routers/plant-molecule-links.ts": { ecrit: "appel", sigles: ["V"], raison: "create : formulaire d'administration" },
  "server/routers/coconut.ts": {
    ecrit: "appel",
    sigles: ["P"],
    raison: "croisement des organismes de COCONUT avec les plantes, par le nom latin ou le seul genre : proposition",
  },
  "server/routers/knapsack.ts": { ecrit: "insert", sigles: ["B"], raison: "import de KNApSAcK, sans l'article : présent dans la base" },
  "server/routers/lotus.ts": { ecrit: "insert", sigles: ["L"], raison: "enrichPlantLinks : application de LOTUS" },
  "server/routers/lotus-enrichment.ts": { ecrit: "insert", sigles: ["L"], raison: "importLotusToPlant, batchImportByGenus : application de LOTUS" },
  "server/litterature/lotusEnMasse.ts": { ecrit: "insert", sigles: ["L"], raison: "méthode A en masse : application de LOTUS" },
  "server/litterature/controle.ts": { ecrit: "insert", sigles: ["V"], raison: "deciderLien : un lien validé par un administrateur" },
  "server/plant-composition-enrichment.ts": {
    ecrit: "insert",
    sigles: ["P"],
    raison: "compositions écrites dans le code, rapprochées des plantes par le nom : proposition",
  },
  "server/db/import_export.ts": { ecrit: "insert", sigles: ["V"], raison: "import GC-MS de l'administration (/admin)" },
  "server/db/plants-contributions.ts": { ecrit: "insert", sigles: ["V"], raison: "reviewPlantContribution : contribution approuvée par un administrateur" },
  "tools/essai-retrait-lotus.mjs": { ecrit: "insert", sigles: ["L"], raison: "essai du retrait de LOTUS, sur une base synthétique : des couples LOTUS" },
  // ─── molecules_recettes, recette_raw_materials, plant_molecules (recettes.ts) ─
  "server/db/recettes.ts": {
    ecrit: "insert",
    sigles: ["V", "P"],
    raison: "formulaires et imports de l'administration (V) ; autoLinkMoleculeRecettes et autoLinkPlantMolecules (P)",
  },
  "server/db/molecules-recipes.ts": {
    ecrit: "insert",
    sigles: ["P"],
    raison: "insertMoleculeRecetteAssociation reçoit la provenance ; enrichGammeAssociations tire des molécules de la gamme (P)",
  },
  "server/routers/recettes-inline.ts": { ecrit: "appel", sigles: ["V"], raison: "addMoleculeAssociation : formulaire d'administration" },
  "server/enrich.ts": { ecrit: "insert", sigles: ["P"], raison: "enrichOrphanRecipes (non monté) : molécules tirées de la gamme, proposition" },
  "deploy/nettoyage/n4-recettes.mjs": { ecrit: "insert", sigles: ["B"], raison: "report de recette_molecules : présent dans la base" },
  // ─── bibliography_entity_links ─────────────────────────────────────────────
  "server/routers/bibliography.ts": {
    ecrit: "insert",
    sigles: ["V", "P"],
    raison: "liens posés par un administrateur (V) ; autoLinkByLLM, importFromPubMed (P) ; importFromOpenAlex selon le compte",
  },
  "deploy/nettoyage/n4-articles-json.mjs": { ecrit: "insert", sigles: ["H"], raison: "liens convertis du texte JSON des articles : hérité" },
  // ─── molecule_synergies ────────────────────────────────────────────────────
  "server/routers/molecular-synergies.ts": { ecrit: "insert", sigles: ["B"], raison: "importToDatabase : la liste de synergies écrite dans le code, sans source" },
  "deploy/nettoyage/n4-doublons.mjs": {
    ecrit: "insert",
    sigles: ["B"],
    raison: "couples de molecule_plant_sources et synergies de la table des terpènes vidée (1.2 e) reportés : présents dans la base",
  },
  // ─── molecular_interactions ────────────────────────────────────────────────
  "server/db/tabacs.ts": { ecrit: "insert", sigles: [], raison: "createMolecularInteraction reçoit la provenance de son appelant" },
  "server/routers/molecular-interactions.ts": {
    ecrit: "appel",
    sigles: ["V", "P"],
    raison: "create, ouvert à tout compte connecté : V pour un administrateur, P sinon",
  },
  // ─── molecular_transformations ─────────────────────────────────────────────
  "server/routers/research.ts": { ecrit: "insert", sigles: ["V"], raison: "createMolecularTransformation : formulaire d'administration" },
  "server/db/genomics.ts": { ecrit: "insert", sigles: ["V"], raison: "createMolecularTransformation (sans appelant) : administration" },
  // ─── rarete_molecules (lot N4d) ────────────────────────────────────────────
  "server/sources/import.ts": { ecrit: "insert", sigles: ["N"], raison: "import des notes de Ted : les mentions de molécules des fiches RAR" },
};

/** Ce qui, dans un fichier, pose chaque sigle. */
export const EXPRESSIONS_DU_SIGLE: Record<Provenance, RegExp> = {
  V: /PROVENANCE_DE_L_ECRITURE\.formulaireAdministration|provenanceDuFormulaire\(|["']V["']/,
  N: /PROVENANCE_DE_L_ECRITURE\.notesDeTed|["']N["']/,
  L: /PROVENANCE_DE_L_ECRITURE\.lotus|["']L["']/,
  B: /PROVENANCE_DE_L_ECRITURE\.importSansPreuve|["']B["']/,
  H: /["']H["']/,
  P: /PROVENANCE_DE_L_ECRITURE\.proposition|provenanceDuFormulaire\(|["']P["']/,
  D: /$^/,
};
