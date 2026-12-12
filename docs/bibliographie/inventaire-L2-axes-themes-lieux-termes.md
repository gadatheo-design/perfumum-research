# Inventaire : axes, thèmes, lieux et termes (lot L2, étape 0)

Lot L2, étape 0. Rien n'est changé : ce document dit ce qui existe pour accueillir les types d'objets du paquet de Ted (Contexte, Terme, Lieu-période). Il complète l'inventaire des tables bibliographiques de la session L1 (`docs/bibliographie/inventaire.md`, pull request « Lot L — littérature reliée », pas encore dans `main` le 11.12), qui couvre les articles, les liens article ↔ entité et les énoncés ; il n'y est pas repris.

## Sources et limites

- Schéma : `deploy/schema/schema-2026-11-14.sql` (structure de la vraie base au 14.11.2026).
- Lignes : estimations d'`information_schema` sur la vraie base au 23.10.2026 (`recovery-preparation/2026-10-23-phase-1b/inventory/table-recovery-matrix.csv`). Ordres de grandeur, non vérifiés ici ; les requêtes de la fin les donnent exactement.
- Lecteurs : lecture du code de `server/` (exports Drizzle et SQL brut). Pas d'outil de rapprochement complet ici, contrairement à L1.

## Axes et thèmes

| Table | Lignes au 23.10 | Ce qu'elle porte | Clé lisible | Qui la lit |
|---|---:|---|---|---|
| `research_axes` | 11 | Les axes de recherche AX1… (nom, sous-titre, emoji, couleur, statut, `parent_axis_id`) | `code` (unique) et `axis_code` (non unique dans la base) | `researchAxes.*`, `bibliography.getByResearchAxis`, pages `/axes-recherche/:code`, `/reseau-axes`, `/references-par-axe` |
| `thematic_axes` | 27 | Les 27 thèmes du pack v3 : `axis_code` A1, B1, B2, C1…, `meta_axis` (`meta_a`, `meta_b`, `meta_c`, `other`) | `axis_code` (unique) | `thematicAxes.*`, `v3References.*`, `forceGraph.*` ; `v3_references.axis_primary_id` y mène |
| `bibliography_axis_links` | 129 | Fiche ↔ axe de `research_axes` (pertinence primaire, secondaire, contextuelle) | `(bibliography_id, axis_id)` | voir L1 |
| `research_entry_axes` | 0 | Entrée de recherche ↔ axe | `(entry_id, axis_id)` | aucun lecteur relevé |
| `axis_connections` | 48 | Axe ↔ axe (force, type) | `(source_axis_id, target_axis_id)` | graphe des axes |
| `perfumum_research_axes` | 6 | Autre jeu d'axes (`axis_id`, `slug`, titres FR/EN, modules d'interface) | `axis_id`, `slug` | aucun lecteur relevé |
| `research_axes_innovants` | 6 | Axes « innovants » (méthodologies, espèces cibles) | `axis_code` | aucun lecteur relevé |
| `research_axis_nez` | 10 | Axes de la revue Nez | `axis_id`, `slug` | aucun lecteur relevé |

Constats :

1. **Aucune colonne ne range un thème sous un axe.** `thematic_axes` n'a que `meta_axis`, une catégorie à quatre valeurs qui ne correspond pas aux axes AX1… de `research_axes`. Le brief demande de ranger chaque thème sous son axe : il faut une table de plus (étape 1, `theme_axe`), plutôt qu'une colonne ajoutée à `thematic_axes`, pour ne toucher à aucune table existante.
2. **Le double AX1.** Dans la base, `research_axes.code` est unique mais `axis_code` ne l'est pas. Les 11 lignes estimées correspondent à AX1 à AX10 plus un second AX1 (« Variétés fantômes ») : il partage `axis_code = 'AX1'` avec le premier et a forcément un autre `code`. Le schéma Drizzle (`drizzle/schema-modules/research-axes.ts`) déclare au contraire `axis_code` unique et ne connaît pas `code` : il ne décrit pas la base. À vérifier sur la copie (requête 1 ci-dessous) avant d'appliquer le script des axes.
3. **AX11 n'existe pas.** « Art olfactif et installations » est à créer. Les pages qui affichent les axes ont leur propre table de couleurs écrite en dur (`client/src/pages/BibliographiePage.tsx`, `ReseauAxes.tsx`) limitée à AX1–AX6 : un AX11 ou un AX12 y prendra la couleur par défaut. Relevé, pas corrigé (hors périmètre).

## Lieux et périodes

| Table | Lignes au 23.10 | Ce qu'elle porte |
|---|---:|---|
| `terroirs` | 93 | Terroirs de culture : pays, région, coordonnées, climat, sol |
| `plant_terroirs` | 1 789 | Plante ↔ terroir |
| `regions` | 8 | Régions (code, pays, continent, coordonnées) |
| `geographic_zones` | 15 | Zones de conservation : contour (`coordinates` JSON), menace |
| `geographic_origins` | 20 | Origines géographiques des matières |
| `civilizational_markers` | 15 | Plante ↔ civilisation, période en texte, années de début et de fin |
| `civilizational_timeline` | 0 | Frise des civilisations (ère, précision, région, coordonnées) |
| `historical_trade_routes` | 0 | Routes commerciales (période active) |
| `research_timeline` | 30 | Calendrier du projet (trimestres) : pas une période historique |

Constats :

1. **Aucune table ne porte un lieu-période au sens de Ted** : un nom, un type, des coordonnées, un début, une fin, une échelle et des étiquettes. `civilizational_timeline` s'en approche (dates, région, coordonnées) mais elle est vide, sans lecteur, et son `era` est une liste fermée de six valeurs. `terroirs` et `regions` sont des lieux sans période. Une table de plus (`lieux_periodes`) évite de forcer les 44 lieux-périodes du paquet dans l'une d'elles.
2. Les trois cartes qui placent leurs marqueurs d'après un nom de lieu (`client/src/lib/placeCoordinates.ts`) ne sont pas concernées : les lieux-périodes n'apparaissent sur aucune page publique dans ce lot.

## Termes

| Table | Lignes au 23.10 | Ce qu'elle porte |
|---|---:|---|
| `glossary` | 108 | Glossaire technique : terme (unique), définition, catégorie fermée (15 valeurs), contexte, exemples |
| `glossary_terms` | 68 | Glossaire olfactif : terme (unique), définition, catégorie libre, lettre, source |
| `perfumum_glossary` | 7 | Glossaire du projet : `term_id`, définitions FR/EN, termes et axes liés (JSON) |
| `olfactory_term_pilot_proposals` | 50 | Propositions du pilote des termes olfactifs (lot antérieur) |

Constats :

1. **Trois glossaires, aucun ne convient tel quel** aux termes de Ted (titre, type, statut, axes, contextes, molécules, résumé). `perfumum_glossary` est le plus proche (axes liés) mais n'a ni statut ni molécules, et n'a aucun lecteur.
2. Les 7 termes du paquet vont dans une table de plus (`termes`). Les rapprochements de l'étape 4 cherchent aussi un terme dans `glossary` et `glossary_terms`, sans les écrire.

## Ce que le lot L2 ajoute, en conséquence

Aucune table existante n'est modifiée. La migration de l'étape 1 crée : `documents_travail`, `document_entree_liens`, `enonces`, `enonce_document_liens`, `enonce_entree_liens`, `termes`, `lieux_periodes`, `entrees_notion` (ce que le paquet dit de chaque fiche de `bibliography_entries` qu'il touche, et si l'import l'a créée), `theme_axe`, `rapprochements_proposes`, `sources_imports` (journal) et `archive_valeurs` (valeurs remplacées).

## Requêtes à rejouer sur une copie de la vraie base

Toutes sont des `SELECT`.

```sql
-- 1. Les axes, avec le double AX1
SELECT id, code, axis_code, name, short_name, parent_axis_id, is_active
  FROM research_axes ORDER BY axis_code, id;

-- 2. Les 27 thèmes
SELECT id, axis_code, name, meta_axis, display_order FROM thematic_axes ORDER BY display_order, axis_code;

-- 3. Un code d'axe porté deux fois
SELECT axis_code, COUNT(*) AS n FROM research_axes GROUP BY axis_code HAVING n > 1;

-- 4. Glossaires : tailles
SELECT 'glossary' t, COUNT(*) n FROM glossary
UNION ALL SELECT 'glossary_terms', COUNT(*) FROM glossary_terms
UNION ALL SELECT 'perfumum_glossary', COUNT(*) FROM perfumum_glossary;

-- 5. Lieux : tailles
SELECT 'terroirs' t, COUNT(*) n FROM terroirs
UNION ALL SELECT 'regions', COUNT(*) FROM regions
UNION ALL SELECT 'civilizational_timeline', COUNT(*) FROM civilizational_timeline;
```
