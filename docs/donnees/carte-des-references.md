# Carte des références entre tables (lot N1)

Ce document dit, colonne par colonne, quelles colonnes de la base désignent
une fiche de `plants`, `molecules`, `recettes`, `raw_materials`,
`bibliography_entries`, `tabacs`, `terroirs` ou `traditions_olfactives`, et ce
que les scripts du lot N1 en font.

- La carte lue par les scripts est `deploy/nettoyage/references.json`. Elle est
  fabriquée par `pnpm carte-des-references` (`tools/carte-des-references.ts`)
  à partir du schéma du dépôt (`deploy/schema/schema-2026-11-14.sql` et les
  migrations de `deploy/schema/migrations/`), de ses clés étrangères, de
  règles de nom de colonne et de choix écrits dans l'outil, chacun avec sa
  raison (lus dans le SQL de `server/`). Elle ne se modifie pas à la main ;
  `server/nettoyage-carte.test.ts` vérifie qu'elle est à jour, et que toute
  colonne du schéma qui, par son nom, peut désigner une fiche y est, ou est
  écartée avec sa raison.
- La liste des tables lues par le code : `docs/donnees/tables-lues-par-main.tsv`
  (`pnpm tables-lues`), résumée à la fin.

## Les trois genres

- **clé simple** : une colonne entière qui contient l'identifiant d'une fiche
  (`molecule_id`, `plant_id`, `recetteId`, `molecule1_id`…).
- **lien à type d'entité** : une colonne de type et une colonne d'identifiant.
  Seules les valeurs de type dont la table est connue sont contrôlées ; les
  autres sont « hors carte » et ne sont jamais touchées.
- **identifiants rangés en texte** : une liste (JSON ou texte) d'identifiants.
  Comptés par le contrôle, jamais modifiés : le lot N4 les convertira en liens.

## Ce que le lot N1 fait d'une référence vers une fiche absente

La colonne « N1 fait » des tableaux dit ce que `n1-orphelins.mjs` fait d'une
ligne dont la fiche visée n'existe pas :

| Valeur | Quand | Ce que fait le script |
|---|---|---|
| retirer | la ligne n'existe que par ce lien (`liaison`) : colonne `NOT NULL`, ou table de liaison déclarée (`olfactive_emissions`, `descriptor_molecule_links`, `descriptor_plant_links`, `journey_items`) | archive la ligne dans `archive_valeurs`, puis la retire |
| signaler | la ligne est une fiche (`fiche` : `raw_materials.plant_id`, `recettes.tabacId`…) ou porte la référence en option (`reference-facultative` : colonne qui accepte `NULL`, dans une table qui a son propre contenu, comme `chemotypes`, `varieties`, `milestones`) | imprime le compte ; n'écrit rien. Retirer une fiche ou vider sa colonne serait une décision de fond : lot N2 |
| compter | journal (`analytics_events`, `modification_history`, `descriptor_link_audit_log`) ou table de travail des lots L2 et L3 (`sources_*`, `litterature_*`, `enonces`, `rapprochements_proposes`, `entrees_notion`…) ; identifiants rangés en texte | compté à part par le contrôle ; jamais modifié |

Exception tenue par le script, pas par la carte : dans `molecules_recettes`,
les lignes dont la molécule absente est 4, 5, 6, 7, 30009, 90048, 210005,
660002, 1110027, 810022 ou 810043 sont gardées (leurs notes nomment la
molécule ; elles seront redirigées au lot N2).

## Ce que la carte ajoute à la liste de Cowork, ou y corrige

1. **Deux tables presque homonymes.** `molecules_recettes` (avec un « s » :
   `molecule_id`, `recette_id`, proportion, notes, rôle, sans clé étrangère,
   clé unique sur le couple) et `molecule_recettes` (`moleculeId`,
   `recetteId`, sans clé, avec clés étrangères). Les 1 856 lignes orphelines
   de Cowork sont dans la première ; la seconde, tenue par ses clés
   étrangères, ne devrait pas en avoir. Les deux sont dans la carte.
2. **`bibliography_entity_links.bibliography_id` est lu de deux façons.**
   La plupart du code le joint à `bibliography_entries`
   (`server/routers/bibliography.ts`, `server/bibliographie/base.ts`), mais
   `server/routers/bibliography-sources.ts` le joint à `bibliography_sources`.
   La carte vise `bibliography_entries`, comme Cowork ; le contrôle dit en plus
   combien des identifiants absents de `bibliography_entries` existent dans
   `bibliography_sources`, et `n1-orphelins` **garde** ces lignes-là (à
   trancher au lot N2).
3. **Valeurs de type laissées hors carte.** `bibliography_entity_links` :
   `variety`, `region`, `accord`, et `civilization`, que
   `bibliography-sources.ts` lit avec un identifiant de *plante* — à trancher.
   `citations` : `prototype`, `accord`. `story_elements` : `experience`.
   `reference_entity_links` : `leaf_economy`, `prototype`, `supplier`.
4. **Types d'entité ajoutés à la liste du brief** : `sparql_saved_queries`
   (`linked_entity_type`, `linked_entity_id`), `modification_history`
   (journal, compté à part), `rapprochements_proposes.objet_table`/`objet_id`,
   `litterature_file`, `litterature_lots` (travail L3, comptés seulement).
5. **`molecule_evidence` n'est pas un lien vers le site.** Son `entity_id` est
   un `varchar(100)` et ses types sont `plant`, `animal`, `material`,
   `reference` : des identifiants externes. Son `lost_molecule_id` vise
   `lost_molecules`. Hors carte.
6. **Colonnes au nom trompeur, hors carte** : `accord_civilisations.civilisation_id`
   vise la table `civilisations` (`server/db/graphs.ts`), pas
   `traditions_olfactives` ; `cigarillo_recipe_ingredients.recipe_id` et
   `cigarillo_molecule_links.cigarillo_recipe_id` visent `cigarillo_recipes` ;
   `final_recipe_terp_profiles.final_recipe_id` vise `final_recipes`.
7. **Clés ajoutées à la main** : `recipe_contributions.recipe_id` (une fiche
   recette), `bibliography_cross_citations.source_id` et `.target_id`
   (`server/routers/crossref.ts`), `landraces.native_terroir` (d'après son
   nom seulement : à confirmer).
8. **Identifiants en texte** : la liste du brief, plus
   `heritage_chemotypes_timeline.linked_molecule_ids`,
   `research_entries.linked_molecule_ids` et `.linked_recette_ids`,
   `cinema_smellscapes.linked_molecule_ids`, `.linked_plant_ids`,
   `.linked_recipe_ids`, `shared_collections.molecule_ids`. À vérifier au lot
   N4, hors carte faute de savoir s'ils portent des noms ou des
   identifiants : `civilizational_timeline.related_molecules`,
   `.related_plants`, `.related_traditions` ; `historical_trade_routes.related_molecules`,
   `.related_plants` ; `entourage_rules.primary_molecules` ; `termes.molecules`
   (travail L2).
9. **Tables sans identifiant.** `plant_molecules`, `molecule_recettes`,
   `tabac_molecules`, `tabac_civilisations` : 22 tables de la carte, surtout
   des tables de jonction, n'ont pas de colonne `id`. Une ligne y est désignée par sa clé
   unique, ou, sans clé, par toutes ses colonnes (`ligne` dans la carte) ;
   l'archive l'écrit dans `ligne_cle`.
10. **Clés étrangères.** 69 colonnes de la carte sont tenues par une clé
    étrangère du schéma. Si la base les applique (MySQL, TiDB avec
    `foreign_key_checks`), elles ne peuvent pas avoir d'orphelin ; le contrôle
    les compte quand même.
11. **Doublons.** `molecule_synergies` a une clé unique sur
    (`molecule1_id`, `molecule2_id`) : seules les paires inversées peuvent y
    être en double, comme Cowork l'a vu. `molecules_recettes` et neuf autres
    tables de liens ont aussi une clé unique sur leurs références : le
    contrôle les passe en revue, sans résultat attendu. `plant_molecules`
    (LOTUS) est écartée.

## Ce que le lot N2 ajoute (15.12)

- `plante_rattachements` (migration du lot N2) : `plant_id` et `espece_id` visent
  `plants` ; une table de liens, que la fusion redirige.
- `fusions` et `nettoyage_cles` : des journaux. La fiche gardée et la fiche
  créée sont suivies à part ; `fusions.absorbe_id` est hors de la carte, la
  fiche absorbée manquant par définition.
- `litterature_liens` de type « couple » (méthode A du lot L3) : `entite_id`
  est la plante, `entite_id2` la molécule. La carte du lot N1 les omettait.
- Les tableaux ci-dessous sont refaits par `pnpm carte-des-references`.

## Les tableaux

Les colonnes sont écrites `table.colonne`.

### Clés simples (177)

| Colonne | Fiche visée | NULL permis | Catégorie | N1 fait | Origine |
|---|---|---|---|---|---|
| `api_enrichments.plant_id` | plants | non | liaison | retirer | clé étrangère du schéma |
| `bibliography_author_links.bibliography_entry_id` | bibliography_entries | oui | reference-facultative | signaler | clé étrangère du schéma |
| `bibliography_axis_links.bibliography_id` | bibliography_entries | non | liaison | retirer | nom de la colonne |
| `bibliography_cross_citations.source_id` | bibliography_entries | non | liaison | retirer | server/routers/crossref.ts : l'article qui cite |
| `bibliography_cross_citations.target_id` | bibliography_entries | oui | reference-facultative | signaler | server/routers/crossref.ts : LEFT JOIN bibliography_entries ON id = target_id |
| `bibliography_entity_links.bibliography_id` | bibliography_entries | non | liaison | retirer | nom de la colonne |
| `botanical_states.plant_id` | plants | non | liaison | retirer | clé étrangère du schéma |
| `cannabis_landraces.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `chemotypes.dominant_molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `chemotypes.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `cigarillo_molecule_links.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `cigarillo_recipe_ingredients.molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `cigarillo_recipe_ingredients.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `civilizational_markers.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `classification_reviews.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `descriptor_molecule_links.molecule_id` | molecules | oui | liaison | retirer | nom de la colonne |
| `descriptor_plant_links.plant_id` | plants | oui | liaison | retirer | nom de la colonne |
| `document_entree_liens.bibliography_entry_id` | bibliography_entries | non | travail | compter | nom de la colonne |
| `enonce_entree_liens.bibliography_entry_id` | bibliography_entries | non | travail | compter | nom de la colonne |
| `entrees_notion.bibliography_entry_id` | bibliography_entries | non | travail | compter | nom de la colonne |
| `europeana_bookmarks.linked_molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `europeana_bookmarks.linked_plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `evidence_bibliography_links.bibliography_id` | bibliography_entries | non | liaison | retirer | clé étrangère du schéma |
| `experimental_accord_civilisations.civilisationId` | traditions_olfactives | non | liaison | retirer | clé étrangère du schéma |
| `extended_supplier_materials.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `extended_supplier_materials.terroir_id` | terroirs | oui | reference-facultative | signaler | nom de la colonne |
| `field_archive_molecule_links.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `formulation_suggestions.base_molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `gene_terpene_links.molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `gene_terpene_links.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `genomic_molecule_links.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `genomic_plant_links.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `ghost_variety_molecule_links.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `ghost_variety_plant_links.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `ifra_restrictions.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `installation_recettes.recetteId` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `inventory_entries.raw_material_id` | raw_materials | non | liaison | retirer | nom de la colonne |
| `journey_items.molecule_id` | molecules | oui | liaison | retirer | nom de la colonne |
| `journey_items.plant_id` | plants | oui | liaison | retirer | nom de la colonne |
| `journey_items.terroir_id` | terroirs | oui | liaison | retirer | nom de la colonne |
| `laboratoire_molecules.moleculeId` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `laboratoire_recettes.recetteId` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `landrace_terpenes.molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `landraces.native_terroir` | terroirs | oui | reference-facultative | signaler | nom de la colonne |
| `leaf_economy_molecules.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `lieux_periodes.parent_id` | lieux_periodes | oui | travail | compter | lot N4 (décision 6) : le lieu-période qui contient celui-ci (Vuelta Abajo dans Cuba) |
| `litterature_fiches.bibliography_entry_id` | bibliography_entries | non | travail | compter | nom de la colonne |
| `litterature_liens.bibliography_entry_id` | bibliography_entries | non | travail | compter | nom de la colonne |
| `litterature_liens.molecule_id` | molecules | oui | travail | compter | nom de la colonne |
| `litterature_liens.plant_id` | plants | oui | travail | compter | nom de la colonne |
| `litterature_lotus_enonces.molecule_id` | molecules | non | travail | compter | nom de la colonne |
| `litterature_lotus_enonces.plant_id` | plants | non | travail | compter | nom de la colonne |
| `litterature_lotus_lectures.plant_id` | plants | non | travail | compter | nom de la colonne |
| `lost_varieties.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `material_sources.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `material_sources.terroir_id` | terroirs | oui | reference-facultative | signaler | nom de la colonne |
| `milestones.molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `molecular_interactions.molecule1_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `molecular_interactions.molecule2_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `molecular_interactions.molecule3_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `molecular_transformations.product_molecule_id` | molecules | oui | reference-facultative | signaler | clé étrangère du schéma |
| `molecular_transformations.source_molecule_id` | molecules | oui | reference-facultative | signaler | clé étrangère du schéma |
| `molecule_accords.moleculeId` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `molecule_analytical_methods.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `molecule_chemical_families.moleculeId` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `molecule_contributions.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `molecule_families.moleculeId` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `molecule_notes.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `molecule_origins.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `molecule_perfumes.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `molecule_plant_sources.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `molecule_plant_sources.plant_id` | plants | non | liaison | retirer | clé étrangère du schéma |
| `molecule_recettes.moleculeId` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `molecule_recettes.recetteId` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `molecule_synergies.molecule1_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `molecule_synergies.molecule2_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `molecules_recettes.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `molecules_recettes.recette_id` | recettes | non | liaison | retirer | nom de la colonne |
| `olfactive_emissions.molecule_id` | molecules | oui | liaison | retirer | nom de la colonne |
| `olfactive_emissions.plant_id` | plants | oui | liaison | retirer | nom de la colonne |
| `olfactive_emissions.tabac_id` | tabacs | oui | liaison | retirer | nom de la colonne |
| `olfactive_experiences.molecule_id` | molecules | oui | reference-facultative | signaler | clé étrangère du schéma |
| `olfactive_experiences.plant_id` | plants | oui | reference-facultative | signaler | clé étrangère du schéma |
| `olfactory_memories.molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `olfactory_memories.recette_id` | recettes | oui | reference-facultative | signaler | nom de la colonne |
| `perfumum_plant_molecules.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `perfumum_plant_molecules.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `perique_molecule_links.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `petrichor_molecules.moleculeId` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `petrichor_recettes.recetteId` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `petrichor_tabacs.tabacId` | tabacs | non | liaison | retirer | clé étrangère du schéma |
| `plant_analyses.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `plant_contributions.molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `plant_contributions.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `plant_extractions.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `plant_geographic_zones.plant_id` | plants | non | liaison | retirer | clé étrangère du schéma |
| `plant_molecules.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `plant_molecules.plant_id` | plants | non | liaison | retirer | clé étrangère du schéma |
| `plant_perfumes.plant_id` | plants | non | liaison | retirer | clé étrangère du schéma |
| `plant_samples.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `plant_samples.terroir_id` | terroirs | oui | reference-facultative | signaler | nom de la colonne |
| `plant_terroirs.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `plant_terroirs.terroir_id` | terroirs | non | liaison | retirer | nom de la colonne |
| `plant_varieties.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `plante_rattachements.espece_id` | plants | non | liaison | retirer | lot N2 : la fiche d'espèce d'une variété ou d'une matière |
| `plante_rattachements.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `plantes_masquees.plant_id` | plants | non | travail | compter | nom de la colonne |
| `prototype_molecules.moleculeId` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `publication_molecule_links.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `publication_molecules.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `pyrfume_embeddings.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `pyrfume_ifra_restrictions.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `pyrfume_molecule_mapping.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `pyrfume_olfactory_descriptors.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `pyrolysis_transformations.product_molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `pyrolysis_transformations.source_molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `rarete_molecules.aromatic_rarity_id` | aromatic_rarities | non | travail | compter | nom de la colonne |
| `rarete_molecules.molecule_id` | molecules | oui | travail | compter | nom de la colonne |
| `raretes_masquees.aromatic_rarity_id` | aromatic_rarities | non | travail | compter | nom de la colonne |
| `raw_material_molecules.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `raw_material_molecules.raw_material_id` | raw_materials | non | liaison | retirer | clé étrangère du schéma |
| `raw_material_plants.plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `raw_material_plants.raw_material_id` | raw_materials | non | liaison | retirer | nom de la colonne |
| `raw_materials.plant_id` | plants | oui | fiche | signaler | clé étrangère du schéma |
| `raw_materials.terroir_id` | terroirs | oui | fiche | signaler | clé étrangère du schéma |
| `recette_molecules.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `recette_molecules.recette_id` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `recette_raw_materials.raw_material_id` | raw_materials | non | liaison | retirer | nom de la colonne |
| `recette_raw_materials.recette_id` | recettes | non | liaison | retirer | nom de la colonne |
| `recette_tabac_associations.recette_id` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `recette_tabac_associations.tabac_id` | tabacs | non | liaison | retirer | clé étrangère du schéma |
| `recettes_formules_reference.recette_id` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `recettes.civilisationId` | traditions_olfactives | oui | fiche | signaler | clé étrangère du schéma |
| `recettes.parent_recette_id` | recettes | oui | fiche | signaler | nom de la colonne |
| `recettes.tabacId` | tabacs | oui | fiche | signaler | clé étrangère du schéma |
| `recipe_contributions.recipe_id` | recettes | non | liaison | retirer | server/routers/recipe-contributions.ts : contribution à une fiche recette |
| `recipe_versions.recette_id` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `reference_citations.cited_id` | bibliography_entries | non | liaison | retirer | clé étrangère du schéma |
| `reference_citations.citing_id` | bibliography_entries | non | liaison | retirer | clé étrangère du schéma |
| `sample_images.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `seasonal_variations.plant_id` | plants | non | liaison | retirer | clé étrangère du schéma |
| `sustainable_alternatives.alternative_plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `sustainable_alternatives.threatened_plant_id` | plants | non | liaison | retirer | nom de la colonne |
| `synergies.molecule_id` | molecules | oui | reference-facultative | signaler | clé étrangère du schéma |
| `synergies.tabac_id` | tabacs | oui | reference-facultative | signaler | clé étrangère du schéma |
| `tabac_accords.tabacId` | tabacs | non | liaison | retirer | clé étrangère du schéma |
| `tabac_civilisations.civilisationId` | traditions_olfactives | non | liaison | retirer | clé étrangère du schéma |
| `tabac_civilisations.tabacId` | tabacs | non | liaison | retirer | clé étrangère du schéma |
| `tabac_molecule_links.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `tabac_molecule_links.tabac_id` | tabacs | non | liaison | retirer | nom de la colonne |
| `tabac_molecules.moleculeId` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `tabac_molecules.tabacId` | tabacs | non | liaison | retirer | clé étrangère du schéma |
| `tabac_terroir_links.tabac_id` | tabacs | non | liaison | retirer | nom de la colonne |
| `tabac_terroir_links.terroir_id` | terroirs | non | liaison | retirer | nom de la colonne |
| `tasting_notes.recette_id` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `terp_profile_molecules.molecule_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `terp_profile_plants.plant_id` | plants | non | liaison | retirer | clé étrangère du schéma |
| `terpene_synergies.terpene1_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `terpene_synergies.terpene2_id` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `terroir_contributions.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `terroir_contributions.terroir_id` | terroirs | non | liaison | retirer | nom de la colonne |
| `terroir_specialties.plant_id` | plants | oui | reference-facultative | signaler | clé étrangère du schéma |
| `terroir_specialties.raw_material_id` | raw_materials | oui | reference-facultative | signaler | clé étrangère du schéma |
| `terroir_specialties.terroir_id` | terroirs | non | liaison | retirer | clé étrangère du schéma |
| `tobacco_cannabis_accord_recettes.recette_id` | recettes | non | liaison | retirer | nom de la colonne |
| `tobacco_compounds.related_molecule_id` | molecules | oui | reference-facultative | signaler | nom de la colonne |
| `tps_gene_molecules.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `tps_molecule_links.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `transformation_recipe_impacts.recette_id` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `user_favorites.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `varieties.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `variety_images.plant_id` | plants | oui | reference-facultative | signaler | nom de la colonne |
| `variety_images.terroir_id` | terroirs | oui | reference-facultative | signaler | nom de la colonne |
| `variety_molecules.molecule_id` | molecules | non | liaison | retirer | nom de la colonne |
| `volcanique_molecules.moleculeId` | molecules | non | liaison | retirer | clé étrangère du schéma |
| `volcanique_recettes.recetteId` | recettes | non | liaison | retirer | clé étrangère du schéma |
| `volcanique_tabacs.tabacId` | tabacs | non | liaison | retirer | clé étrangère du schéma |

### Liens à type d'entité (18)

| Colonnes (type → identifiant) | Valeurs de type lues | Valeurs hors carte | Catégorie | N1 fait | Source |
|---|---|---|---|---|---|
| `bibliography_entity_links.entity_type` → `bibliography_entity_links.entity_id` | molecule → molecules, plant → plants, terroir → terroirs, recette → recettes, raw_material → raw_materials | variety, region, accord, civilization | liaison | retirer | enum du schéma ; server/routers/bibliography.ts. « civilization » est lu avec un identifiant de plante (server/routers/bibliography-sources.ts) : à trancher, hors carte. « raw_material » : lot N3d, une fiche reportée vers les matières garde ses liens d'articles |
| `citations.entity_type` → `citations.entity_id` | molecule → molecules, recipe → recettes | prototype, accord | liaison | retirer | server/routers/citations.ts |
| `story_elements.entity_type` → `story_elements.entity_id` | plant → plants, molecule → molecules, recipe → recettes, raw_material → raw_materials, terroir → terroirs, reference → bibliography_entries | experience | liaison | retirer | server/routers/storylines.ts (CASE se.entity_type … et z.enum à l'écriture) |
| `reference_entity_links.entity_type` → `reference_entity_links.entity_id` | molecule → molecules, recette → recettes, plant → plants, tradition → traditions_olfactives, terroir → terroirs | leaf_economy, prototype, supplier | liaison | retirer | server/routers/reference-entity-links.ts |
| `data_quality_remediation_cases.entity_type` → `data_quality_remediation_cases.entity_id` | molecule → molecules, plant → plants, bibliography → bibliography_entries | plant_terroir, molecule_link, plant_link, descripteur (link_type) | reference-facultative | signaler | server/routers/data-quality-remediation.ts |
| `sparql_saved_queries.linked_entity_type` → `sparql_saved_queries.linked_entity_id` | molecule → molecules, plant → plants, recette → recettes | — | reference-facultative | signaler | server/routers/sparql-saved-queries.ts |
| `enonces.sujet_type` → `enonces.sujet_ref_id` | Taxon → plants, Molécule → molecules | Contexte, Terme, Lieu-période, Entrée | travail | compter | server/sources/rapprochements.ts (lot L2) |
| `enonces.objet_type` → `enonces.objet_ref_id` | Taxon → plants, Molécule → molecules | Contexte, Terme, Lieu-période, Entrée | travail | compter | server/sources/rapprochements.ts (lot L2) |
| `rapprochements_proposes.cible_type` → `rapprochements_proposes.cible_id` | Taxon → plants, Molécule → molecules, Article → bibliography_entries | Contexte, Terme, Lieu-période, DOI, Aucun, Axe, Thème | travail | compter | server/sources/rapprochements.ts, server/sources/doiParTitre.ts (lot L2), server/sources/liensEnonces.ts (lot S1) |
| `rapprochements_proposes.objet_table` → `rapprochements_proposes.objet_id` | bibliography_entries → bibliography_entries | enonces | travail | compter | le type est un nom de table (lot L2) |
| `litterature_liens.entite_type` → `litterature_liens.entite_id` | plante → plants, molecule → molecules, couple → plants | axe | travail | compter | server/litterature/file.ts ; « couple » (méthode A) : entite_id est la plante (lot L3) |
| `litterature_liens.entite_type` → `litterature_liens.entite_id2` | couple → molecules | plante, molecule, axe | travail | compter | « couple » (méthode A) : entite_id2 est la molécule ; 0 pour les autres types (lot L3) |
| `litterature_file.entite_type` → `litterature_file.entite_id` | plante → plants, molecule → molecules | axe | travail | compter | server/litterature/file.ts (lot L3) |
| `litterature_lots.entite_type` → `litterature_lots.entite_id` | plante → plants, molecule → molecules | axe | travail | compter | server/litterature/ (lot L3) |
| `fusions.table_nom` → `fusions.garde_id` | plants → plants, molecules → molecules, recettes → recettes, raw_materials → raw_materials, bibliography_entries → bibliography_entries | — | journal | compter | lot N2 : le type est un nom de table ; la fiche gardée d'une fusion |
| `nettoyage_cles.table_nom` → `nettoyage_cles.ligne_id` | plants → plants, molecules → molecules, recettes → recettes, raw_materials → raw_materials, bibliography_entries → bibliography_entries | — | journal | compter | lot N2 : le type est un nom de table ; la fiche créée sous une clé E01… |
| `analytics_events.entity_type` → `analytics_events.entity_id` | molecule → molecules, plant → plants, recette → recettes, recipe → recettes | — | journal | compter | journal des consultations |
| `modification_history.entity_type` → `modification_history.entity_id` | molecule → molecules, recette → recettes, tradition → traditions_olfactives, matiere → raw_materials | accord, famille, prototype, synergie | journal | compter | server/routers/history.ts |

### Identifiants rangés en texte (17)

| Colonne | Fiche visée | Type SQL |
|---|---|---|
| `bibliography_entries.linked_molecule_ids` | molecules | json |
| `bibliography_entries.linked_plant_ids` | plants | json |
| `bibliography_entries.linked_recette_ids` | recettes | json |
| `research_entries.linked_molecule_ids` | molecules | json |
| `research_entries.linked_plant_ids` | plants | json |
| `research_entries.linked_recette_ids` | recettes | json |
| `research_entries.bibliography_ids` | bibliography_entries | json |
| `olfaction_memory.related_molecule_ids` | molecules | text |
| `olfaction_memory.related_plant_ids` | plants | text |
| `olfactive_archives.molecule_ids` | molecules | json |
| `olfactive_archives.plant_ids` | plants | json |
| `heritage_chemotypes_timeline.linked_main_molecule_ids` | molecules | json |
| `heritage_chemotypes_timeline.linked_molecule_ids` | molecules | json |
| `cinema_smellscapes.linked_molecule_ids` | molecules | json |
| `cinema_smellscapes.linked_plant_ids` | plants | json |
| `cinema_smellscapes.linked_recipe_ids` | recettes | json |
| `shared_collections.molecule_ids` | molecules | text |

### Hors de la carte

| Colonne | Raison |
|---|---|
| lost_molecules.molecule_id | code interne (« mol-nicotine ») |
| lost_molecules.linked_molecule_id | code interne des molécules perdues (brief) |
| biotech_molecules.molecule_id | code interne (« BM_001 ») |
| accord_civilisations.civilisation_id | vise la table civilisations (server/db/graphs.ts), pas traditions_olfactives |
| cigarillo_recipe_ingredients.recipe_id | vise cigarillo_recipes |
| cigarillo_molecule_links.cigarillo_recipe_id | vise cigarillo_recipes |
| final_recipe_terp_profiles.final_recipe_id | vise final_recipes |
| molecule_evidence.lost_molecule_id | vise lost_molecules |
| terroirs.terroir_id | code texte du terroir lui-même (varchar) |
| final_recipes.recipe_id | code texte de la recette finale (varchar) |
| molecule_evidence.entity_id | varchar(100) ; types plant, animal, material, reference : identifiants externes, pas ceux du site |
| notifications.entity_id | type libre (varchar), aucune valeur écrite par le code de main |
| user_notes.entity_id | type libre (varchar), aucune valeur lue par le code de main |
| olfactory_term_pilot_proposals.candidate_entity_id | propositions du pilote Zenodo, type libre |
| research_edges.from_id | graphe sans valeur de type fixée dans le code |
| research_edges.to_id | graphe sans valeur de type fixée dans le code |
| descriptor_link_audit_log.target_entity_id | journal d'audit |
| descriptor_link_audit_log.archived_target_id | journal d'audit |
| fusions.absorbe_id | lot N2 : la fiche absorbée, retirée par la fusion ; elle manque par définition |
| research_entries.linked_prototype_ids | vise des prototypes |
| olfaction_memory.related_archive_ids | vise olfactive_archives |
| civilizational_timeline.related_event_ids | vise civilizational_timeline |
| civilizational_timeline.trade_route_ids | vise historical_trade_routes |
| final_recipes.terp_profile_ids | vise terp_profiles |
| technical_protocols.related_protocol_ids | vise technical_protocols |
| storylines.cross_storyline_ids | vise storylines |

### Doublons exacts : tables et clés

| Table | Clé | Ordre indifférent | Clé unique déjà en base | Raison |
|---|---|---|---|---|
| citations | entity_type, entity_id, format, citation_text | non | non | même texte de citation pour la même fiche |
| olfactive_emissions | plant_id, molecule_id, tabac_id, plant_part, extraction_method, analysis_method, source_table, source_id | non | non | même émission, même partie, même méthode, même source |
| descriptor_molecule_links | descriptor_id, molecule_id, source | non | non | même descripteur, même molécule, même source |
| descriptor_plant_links | descriptor_id, plant_id, source | non | non | même descripteur, même plante, même source |
| molecule_plant_sources | molecule_id, plant_id, plant_part | non | non | même molécule, même plante, même partie |
| raw_material_molecules | raw_material_id, molecule_id | non | non | même matière, même molécule |
| molecule_synergies | molecule1_id, molecule2_id | oui | oui | une paire, quel que soit l'ordre (brief) |
| journey_items | molecule_id, plant_id, terroir_id | non | non | table de liens de la carte : mêmes références |
| molecules_recettes | molecule_id, recette_id | non | oui | table de liens de la carte : mêmes références |
| perfumum_plant_molecules | molecule_id, plant_id | non | non | table de liens de la carte : mêmes références |
| plant_terroirs | plant_id, terroir_id | non | oui | table de liens de la carte : mêmes références |
| plante_rattachements | espece_id, plant_id | non | non | table de liens de la carte : mêmes références |
| raw_material_plants | plant_id, raw_material_id | non | oui | table de liens de la carte : mêmes références |
| recette_molecules | molecule_id, recette_id | non | oui | table de liens de la carte : mêmes références |
| recette_raw_materials | raw_material_id, recette_id | non | oui | table de liens de la carte : mêmes références |
| recette_tabac_associations | recette_id, tabac_id | non | oui | table de liens de la carte : mêmes références |
| reference_citations | cited_id, citing_id | non | oui | table de liens de la carte : mêmes références |
| tabac_molecule_links | molecule_id, tabac_id | non | oui | table de liens de la carte : mêmes références |
| tabac_terroir_links | tabac_id, terroir_id | non | oui | table de liens de la carte : mêmes références |
| terpene_synergies | terpene1_id, terpene2_id | non | oui | table de liens de la carte : mêmes références |

## Tables lues par main

`docs/donnees/tables-lues-par-main.tsv` donne, pour chacune des 318 tables du
schéma du dépôt (293 du schéma du 14.11, 25 des migrations des lots L2, L3 et N2),
les fichiers de `server/`, `shared/`, `deploy/` et `tools/` qui la lisent, qui
l'écrivent, ou qui ne font que la nommer (liste de tables, nom passé à une
fonction : un nom calculé n'est vu que là). Les tests ne comptent pas.

| Sur main (15.12) | Tables |
|---|---|
| lues (SQL `FROM`/`JOIN`, ou Drizzle `.from()`, `…Join()`, `db.query`) | 186 |
| seulement nommées | 34 |
| jamais lues ni nommées | 98 |

Cowork avait trouvé, dans le code du 24.10, 91 tables jamais lues (39 vides,
52 remplies). Sur main, 98 tables ne sont ni lues ni nommées, et 31 ne sont
que nommées. Le dépôt ne sait pas lesquelles sont vides : le nombre de lignes
se lit sur la base (le contrôle d'intégrité ne le donne pas). Aucune table
n'est supprimée.
