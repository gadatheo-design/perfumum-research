import { defineConfig } from "vitest/config";
import path from "path";

const templateRoot = path.resolve(import.meta.dirname);

/**
 * Tests d'intégration : ils interrogent une vraie base MySQL/TiDB peuplée.
 *
 * `getDb()` (server/db/core.ts) renvoie `null` quand `DATABASE_URL` est
 * absent, et ces suites échouent alors avec « Database not initialized » ou
 * sur des assertions portant sur des données réelles. Ce ne sont pas des
 * tests unitaires mockés : sans base, ils ne peuvent pas passer.
 *
 * Ils sont donc exclus de `pnpm test` (utilisé par le CI) et regroupés sous
 * `pnpm test:integration`, à lancer avec un `DATABASE_URL` pointant sur une
 * base de test peuplée.
 *
 * Pour régénérer cette liste après avoir ajouté/corrigé des tests : lancer
 * `pnpm test:all` sans DATABASE_URL, puis relever les fichiers marqués FAIL
 * dans la sortie (une entrée par fichier, chemin relatif à la racine).
 */
export const DB_DEPENDENT_TESTS = [
  "server/analytical-methods-molecule.test.ts",
  "server/api-corrections-lot-b.test.ts",
  "server/api-smoke.test.ts",
  "server/auto-linking.test.ts",
  "server/axes-ted-base.test.ts",
  "server/bibliography-axis.test.ts",
  "server/bibliography-citations.test.ts",
  "server/bibliography-import.test.ts",
  "server/bibliography.test.ts",
  "server/catalogue-bibliographie.test.ts",
  "server/champs-sensibles.test.ts",
  "server/chemotypes.test.ts",
  "server/citations.test.ts",
  "server/climate-tl.test.ts",
  "server/conservation.test.ts",
  "server/contributor.test.ts",
  "server/couples-par-pages.test.ts",
  "server/reseau-plantes-molecules.test.ts",
  "server/finitions-l3-base.test.ts",
  "server/coverage-goal.test.ts",
  "server/crossSearch.test.ts",
  "server/csv-import.test.ts",
  "server/curatedJourneys.test.ts",
  "server/data-quality-remediation.test.ts",
  "server/descriptor-links-schema.test.ts",
  "server/enrich-koppen.test.ts",
  "server/europeana.sprint1.test.ts",
  "server/europeana.sprint2.test.ts",
  "server/europeana.test.ts",
  "server/favorites.test.ts",
  "server/feature-batch-march6.test.ts",
  "server/forceGraph.test.ts",
  "server/garde-admin.test.ts",
  "server/explorateur-garde-fou.test.ts",
  "server/explorateur-noms-garde-fou.test.ts",
  "server/geographic-origins.test.ts",
  "server/geographic-zones.test.ts",
  "server/ghost-variety-links.test.ts",
  "server/google-analytics.test.ts",
  "server/heritage-conservation.test.ts",
  "server/ifra-molecules.test.ts",
  "server/ifra.test.ts",
  "server/link-analysis.test.ts",
  "server/molecule-origins.test.ts",
  "server/network.test.ts",
  "server/nettoyage-base.test.ts",
  "server/nettoyage-n2-base.test.ts",
  "server/nettoyage-n2-scripts.test.ts",
  "server/nettoyage-n2-references.test.ts",
  "server/nettoyage-n2-lotus-retrait.test.ts",
  "server/nettoyage-n3-scripts.test.ts",
  "server/nettoyage-n3-retrait-cibles-fausses.test.ts",
  "server/nettoyage-n3b.test.ts",
  "server/nettoyage-n3e.test.ts",
  "server/nettoyage-n3c.test.ts",
  "server/nettoyage-n3d.test.ts",
  "server/nettoyage-n3-defauts.test.ts",
  "server/nettoyage-n3-masquer.test.ts",
  "server/nettoyage-n4-recettes.test.ts",
  "server/nettoyage-n4-doublons.test.ts",
  "server/nettoyage-n4-articles-json.test.ts",
  "server/nettoyage-n4-transformations.test.ts",
  "server/nettoyage-n4-provenance.test.ts",
  "server/nettoyage-n4f-scripts.test.ts",
  "server/relations-voisins.test.ts",
  "server/lot-r1-base.test.ts",
  "server/lot-s1-base.test.ts",
  // Lot R4 : le portrait aux cinq échelles (figures.portrait), sur données synthétiques.
  "server/lot-r4-base.test.ts",
  "server/lot-x1-base.test.ts",
  "server/lot-x1-parcours.test.ts",
  "server/lot-x1-noms.test.ts",
  "server/emissions-olfactives.test.ts",
  "server/citations-entre-fiches.test.ts",
  "server/transformations-calculees.test.ts",
  "server/radar-pondere.test.ts",
  "server/plantes-masquees.test.ts",
  "server/new-features.test.ts",
  "server/pages-lot-e0.test.ts",
  "server/plants-molecules.test.ts",
  "server/pages-de-liste.test.ts",
  "server/base-a-l-echelle.test.ts",
  "server/poids-des-pages.test.ts",
  "server/poids-des-reponses.test.ts",
  "server/recherche-rapide.test.ts",
  "server/catalogue-molecules.test.ts",
  "server/catalogue-plantes.test.ts",
  "server/catalogue-recettes.test.ts",
  "server/parcours-olfactif.test.ts",
  "server/ordre-naturel-base.test.ts",
  "server/reponses-bornees.test.ts",
  "server/point3-extended.test.ts",
  "server/points123.test.ts",
  "server/rawMaterialDetail.test.ts",
  "server/recette.test.ts",
  "server/regulatory-profile.test.ts",
  "server/research.genomics.test.ts",
  "server/research.historicCigarettes.test.ts",
  "server/routers/api-enrichments.test.ts",
  "server/session-06jan.test.ts",
  "server/situatedSmells.test.ts",
  "server/sources-import-base.test.ts",
  "server/sources-migration-base.test.ts",
  "server/sources-relire-base.test.ts",
  "server/sources-rapprochements-base.test.ts",
  "server/sources-nom-contenu-base.test.ts",
  "server/sources-n4e-base.test.ts",
  "server/sources-n4d-base.test.ts",
  "server/sources-publication-base.test.ts",
  "server/sources-doi-titre-base.test.ts",
  "server/litterature-migration-base.test.ts",
  "server/litterature-base.test.ts",
  "server/fiches-masquees.test.ts",
  "server/standalone-garde-fou.test.ts",
  "server/synergies.test.ts",
  "server/tagetes-recipes.test.ts",
  "server/terroir-graph.test.ts",
  "server/zenodo-olfactory-pilot.test.ts"
];

export default defineConfig({
  root: templateRoot,
  resolve: {
    alias: {
      "@": path.resolve(templateRoot, "client", "src"),
      "@shared": path.resolve(templateRoot, "shared"),
      "@assets": path.resolve(templateRoot, "attached_assets"),
    },
  },
  test: {
    environment: "node",
    include: ["server/**/*.test.ts", "server/**/*.spec.ts"],
    exclude: ["**/node_modules/**", "**/dist/**", ...DB_DEPENDENT_TESTS],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
