# Lot X1, suite — équivalences, axes par voie, comparer quatre types

Demande de Ted du 28.12 : reporter dans le `main` d'après la pull request #44 les trois parties du brief v2 (25.12) que seule la #43, fermée sans fusion, contenait. Branche `claude/magical-lamport-0fahwa`, partie de `main` (`28ed092`). Pull request en brouillon. **À ne pas fusionner avant l'essai de Ted.**

Ni migration, ni import, ni écriture : le lot ne fait que lire. Rien n'a été lancé sur la vraie base. Les tests utilisent un jeu inventé (`server/test-support/x1-suite.ts`) ; rien des notes de Ted n'est dans le dépôt ou dans ce rapport.

## Le chemin à essayer

Remplacer `<site>` par l'adresse du site d'essai (`docs/DEPLOIEMENT.md`, « Un site d'essai en lecture seule »). Les chiffres attendus viennent du brief (copie du 20.12) : à relire.

| Étape | Adresse | Ce qu'on doit lire |
|---|---|---|
| 1. Équivalences | `<site>/plantes/3030020?rendu=dossier`, puis la pastille « Fiches peut-être équivalentes » | éteinte à l'ouverture. Allumée : 2010373 et 3030015, chacune avec la synonymie déclarée, les QID, les molécules communes par source, les témoins communs et « ce qui manque » |
| 2. Axes d'un article | `<site>/articles/240061` | en haut, l'axe du lien direct. Dans l'explorateur, « Axes de recherche » : AX5 par voie directe ; AX11 une fois, avec deux chemins ; AX10 une fois |
| 3. Ouvrir un axe | « ouvrir » sur un de ces axes, puis « Fil d'enquête » et « revenir » | la page de l'axe, puis la vue de départ avec la question |
| 4. Comparer deux épingles | épingler deux fiches (plante, molécule, article ou énoncé), « Fil d'enquête », les cocher, « comparer » | communs, union, unité, périmètre. Seules les relations que les deux fiches ont en commun sont proposées |
| 5. Comparer deux plantes | `<site>/plantes/3030020?cmp=plante:3030020\|plante:2010373&rel=molécule` | 99 molécules communes attendues ; avec `rel=article`, le détail par voie |

## Ce qui est construit

- **Fiches peut-être équivalentes** (`server/db/fichesEquivalentes.ts`). Couche calculée (D), éteinte à l'ouverture. Une fiche y entre par un nom latin égal, un synonyme déclaré dans un sens ou dans l'autre, ou le même QID. Les noms se comparent sans leur auteur. Les synonymes déclarés par une fiche rattachée comptent aussi, et la fiche qui les déclare est nommée. Ni score, ni fusion, ni redirection. Une fiche masquée n'y paraît pas pour un visiteur, et ses lignes proposées (P) ou notées (N) ne lui sont pas comptées.
- **Axes par voie nommée** (`server/db/axesDUnArticle.ts`). Un axe compte une fois, avec sa voie la plus directe et tous ses chemins. Pour un article : lien direct, ou thème de sa référence au même DOI. Pour un énoncé : pont vers l'axe, ou pont vers un thème de cet axe. Les thèmes d'un article ont leur propre groupe.
- **Comparer** une plante, une molécule, un article et un énoncé, de même type ou non, depuis l'explorateur ou depuis deux épingles du fil. Les totaux sont pris avant tout plafond ; « Calcul incomplet » s'affiche si une lecture a été tronquée.

## La page d'un article : un changement visible

Elle cherchait le nom de ses axes parmi les thèmes (`thematic_axes`). Le schéma et l'inventaire du lot L disent que `bibliography_axis_links.axis_id` désigne `research_axes` : elle y lit maintenant ses noms, comme l'explorateur. **Des noms d'axes affichés sur ces pages vont donc changer.**

Pour que rien ne disparaisse, un identifiant absent de `research_axes` mais présent dans `thematic_axes` garde son nom de thème. Une limite reste : un identifiant présent dans les deux tables est lu comme un axe. L'ancien test `server/heritage-conservation.test.ts` joint cette colonne à `thematic_axes` : certaines lignes de la vraie base ont peut-être été écrites ainsi. La requête 1 le montre.

## Requêtes à rejouer sur une copie de la vraie base

```sql
-- 1. Chaque axis_id, lu dans les deux tables. À relire si les deux noms existent et diffèrent.
SELECT l.axis_id, COUNT(*) AS liens, MAX(r.name) AS dans_research_axes, MAX(t.name) AS dans_thematic_axes
  FROM bibliography_axis_links l LEFT JOIN research_axes r ON r.id = l.axis_id LEFT JOIN thematic_axes t ON t.id = l.axis_id
 GROUP BY l.axis_id ORDER BY 1;

-- 2. Fiches peut-être équivalentes à 3030020 (attendu : 2010373, 99 et 16 ; 3030015, 0 et 0).
SELECT p.id, p.latin_name, p.wikidata_qid,
       (SELECT COUNT(DISTINCT x.molecule_id) FROM plant_molecules x JOIN plant_molecules y ON y.molecule_id = x.molecule_id
         WHERE x.plant_id = 3030020 AND y.plant_id = p.id) AS molecules_communes,
       (SELECT COUNT(DISTINCT x.bibliography_entry_id) FROM litterature_liens x JOIN litterature_liens y ON y.bibliography_entry_id = x.bibliography_entry_id
         WHERE x.entite_type = 'couple' AND y.entite_type = 'couple' AND x.entite_id = 3030020 AND y.entite_id = p.id
           AND x.statut IN ('automatique', 'validé') AND y.statut IN ('automatique', 'validé')) AS temoins_communs
  FROM plants p WHERE p.id IN (2010373, 3030015);
```

## Vérifications

| Vérification | Résultat |
|---|---|
| Types (`pnpm check`), construction autonome | sans erreur |
| `pnpm test` | 2 711 sur 2 711, 1 ignoré |
| Lots X1 (quatre fichiers) et R1 sur base, MySQL 8 | verts |
| Les mêmes sur TiDB v8.5.0 | 86 sur 86 |
| `pnpm test:smoke`, champs sensibles compris | 153 sur 153 |
| `pnpm test:standalone` (Chromium) | 207 sur 207, dont 3 nouveaux |
| `pnpm test:poids`, base à l'échelle | 66 sur 66, 1 ignoré |
| Carte des références, tables lues | à jour |

**Le 29.12, `main` fusionné** (`6ac9b41`, lot I1, #45) ; tête du code : `aba69556612bf871e540186f4c9269acf6e998eb`. Rejoué : `pnpm check` et la construction sans erreur ; `pnpm test`, 2 734 sur 2 734, 1 ignoré ; lots X1, R1, I1 et S1 sur base, 123 sur 123 (MySQL 8 et TiDB v8.5.0) ; `pnpm test:smoke`, 154 sur 154, test des colonnes publiques d'un énoncé compris ; Chromium, explorateur et lot I1, 25 sur 25. La carte publique d'un énoncé rend la nature du lien, la portée et la référence vérifiée. Le garde-fou complet et le poids n'ont pas été rejoués ici : la CI les joue.

Non vérifié : les chiffres du brief sur une copie de la vraie base ; la durée de la recherche des équivalences sur TiDB Cloud (elle balaie `plants.synonyms`, à chaque lecture d'une fiche plante).

## Relevé, sans corriger

- D'autres points du brief v2 ne sont pas dans `main` et n'étaient pas demandés ici : les plantes d'une molécule séparées par nature, la couche « préparations qui la nomment comme ingrédient », les détails propres du centre (origine, partie, CAS…), l'export marqué « essai privé ».
- `ReseauAxes.tsx` et `BibliographiePage.tsx` affichent des libellés d'axes écrits dans le code.
- `server/lot-r1-base.test.ts` échouait déjà sur `main` : l'attendu de la carte d'un énoncé ne disait pas le champ `fiche` ajouté au parcours 1. Corrigé ici, avec le test des axes du même fichier.

## Commits

| Commit | Objet |
|---|---|
| `85d262e`, `aae6dfd` | Test d'abord : les axes de la page d'un article. Le premier échouait faute de colonnes obligatoires ; le second échoue pour la bonne raison |
| `8d01483` | Serveur et partagé : équivalences, axes par voie, comparaison |
| `578f475` | L'explorateur, le dossier, le fil |
| `c0d190c` | Tests unitaires, sur base et dans Chromium |
| ce commit | Rapport et consignes |
