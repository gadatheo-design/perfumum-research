# Rapport du lot X1 — l'explorateur relationnel (25.12)

Branche `claude/lot-x1-explorateur`, partie de `main` (`2f8f3b8`, lots R1, R4 et S1 fusionnés). Pull request **en brouillon**, « Lot X1 — l'explorateur relationnel ». **Elle ne se fusionne pas avant la relecture de Ted sur un site d'essai** (dernière section).

Aucune migration, aucune écriture dans la base : le lot ne fait que lire. Rien n'a été lancé sur la vraie base. Les tests utilisent des données synthétiques aux noms inventés ; rien des notes de Ted n'entre dans le dépôt, le rapport ou les tests. Les chiffres « attendus » sont ceux du brief (copie du 20.12) : ils ne sont **pas recomptés ici**, les requêtes pour le faire sont plus bas.

## Ce que voit la personne qui ouvre une fiche

- **Une section de plus, « Explorer les relations »**, sur les fiches plante (après le portrait), molécule, article et énoncé (après la carte). Les sections existantes sont inchangées.
- **Des pastilles par catégorie**, avec leur compte. Une catégorie vide reste visible, hachurée, et dit sa lacune (« aucun terroir · 0 »). Les couches calculées sont en pointillés, éteintes à l'ouverture.
- **Les sigles, la date « depuis le », un ou deux sauts, la forme de la vue** : liste, graphe, frise, et portrait sur une plante.
- **L'adresse garde tout.** La recharger ou l'envoyer rend la même vue. Changer de forme ajoute un pas au bouton « retour » ; un réglage n'en ajoute pas.
- **« Ouvrir »** un objet garde les sigles, la profondeur et les catégories qui existent pour lui, et laisse une étape dans le **fil d'enquête**. « Épingler » garde un objet de côté.
- **`/explorer?centre=plante:…`** : la même section en plein écran.

## Commit par commit

| Commit | Ce qui est fait |
|---|---|
| `89f9049` | `shared/objets.ts` (les types d'objet, une seule déclaration), `shared/exploration.ts` (sélection et codec de l'adresse), `shared/categories.ts` (les catégories par type de centre) |
| `0898874` | `shared/dessin/relations.ts` (assembler, second saut, pages suivantes, portrait tiré de la même spécification), `graphe.ts`, `etat.ts` étendu ; tests unitaires |
| `88ccabd` | `relations.sousGraphe` (`server/db/sousGraphe.ts`) ; tests sur base |
| `c09d6d7` | `Explorateur.tsx`, `FilDEnquete.tsx`, `/explorer`, plan du site (496 lignes), fil d'Ariane. Les outils de dessin et la liste des témoins du portrait passent dans deux fichiers partagés, sans changement |
| `3589286` | Les noms du graphe en rayons, ou en pied : un seul des douze restait lisible |
| `5dd345b` | `SITE_LECTURE_SEULE=1` |
| `d7fa79c` | Tests Chromium du lot |
| derniers commits | tables et inventaires refaits, documentation, `CLAUDE.md`, ce rapport |

Écart à la règle 9 : c'est un ajout, pas un correctif ; les tests sont poussés avec le code, pas avant lui.

## La procédure `relations.sousGraphe`

Publique, bornée : 100 marques par catégorie (400 au plus), 40 marques développées et 400 objets au second saut, avec les totaux exacts. Un visiteur ne reçoit ni P, ni énoncé non public, ni document, ni plante ou fiche masquée ; un sigle P ou N demandé dans l'adresse est ignoré. Elle réutilise `figures.portrait`, les règles de `relations.voisins` et `enoncesPublics.ts`.

**Le second saut est un compte par objet atteint**, jamais des nœuds reliés deux à deux. Il est compté dans la base : exclure un témoin dans la page n'y change rien, et la page l'écrit.

**« Depuis »** filtre par la date de chaque ligne. Les tables sans date sont gardées entières et nommées sous la figure.

## Vérifications

| Vérification | Résultat |
|---|---|
| `pnpm test` | 213 fichiers, 2 649 réussis, 1 ignoré, 1 échec : `tables-lues-par-main.tsv` à refaire. Refait ; ce test rejoué seul est vert |
| `pnpm check` | 0 erreur |
| `pnpm build:standalone` | construit |
| `server/lot-x1-base.test.ts` | 16 sur 16 sur MySQL 8, 16 sur 16 sur TiDB v8.5.0 : groupes et comptes pour chaque centre, visiteur puis administrateur ; second saut ; « depuis » ; masqués ; 900 marques et 420 plantes atteintes sous 2 Mo ; même empreinte que le portrait du lot R4, avant et après un retrait |
| Suites des lots R1, R4, S1 et `relations-voisins` | 84 sur 84 |
| `pnpm test:smoke` (champs sensibles, fiches et plantes masquées) | 153 sur 153 |
| `pnpm test:poids`, base à l'échelle | 66 réussis, 1 ignoré |
| Chromium : `explorateur-garde-fou` et `garde-admin` | 20 sur 20 |
| Chromium : `standalone-garde-fou` (toutes les pages) | 175 sur 175. Trois passages avant celui-là en donnaient 174 : le limiteur de débit (300 appels par quart d'heure et par adresse) répondait 429 à la fin de la suite, l'explorateur ajoutant 8 appels à une adresse presque épuisée. Le bloc R4 a maintenant son adresse, comme le bloc S1 ; ce qu'il vérifie n'a pas changé |
| Site construit avec un compte MySQL qui n'a que `SELECT` | démarre, connexion administrateur acceptée, lectures servies, mutation refusée |
| Lecture à l'œil, 1 280 et 390 px | aucun défilement de côté |

**Pas rejoués** : `test:sources`, `test:litterature`, `test:nettoyage` et la suite d'intégration entière ; le lot ne touche pas à leurs scripts.

**Pas vérifié** : les deux cas (oliban, myrrhe) et les fiches 330002 et 30007, qui demandent la vraie base ; le temps de réponse sur TiDB Cloud ; le compte en lecture seule sur TiDB Cloud lui-même. La base à l'échelle répartit les liens également (12 par plante au plus) : son poids ne dit rien des fiches très reliées, c'est le test à 900 marques qui le fait.

### Les index du second saut

`EXPLAIN`, le même constat sur MySQL 8 et TiDB v8.5.0, d'une molécule vers ses plantes :

- `plant_molecules` : l'index sur `molecule_id` sert ;
- `litterature_liens` : l'index unique sert, mais **sur `entite_type` seul** : tous les couples sont parcourus. **Il manque un index `(entite_type, entite_id2)`.** Aucune migration dans ce lot ; à ajouter si le second saut est lent sur le site d'essai.

## Écarts et choix, à relire

1. **Un énoncé porte le sigle de son pont** (V accepté, P proposé), pas N comme dans le portrait : ici, la marque dit le lien. L'empreinte reste la même.
2. **L'appui d'un énoncé public sur un article** (`s_appuie_sur`, sigle N) se montre au visiteur, comme au lot S1 : il suit sa pastille, pas les cases des sigles.
3. **Le nom des marques** : un anneau de moins de 24 px ne peut pas porter douze noms ; ils sont écrits en pied, sous sa ligne.
4. **« Ouvrir » n'apparaît pas** sur un objet sans page (lieu-période, chimiotype, descripteur…).
5. **« Ouvrir » en plein écran reste en plein écran** pour les quatre types de centre ; ailleurs, il mène à la page de l'objet.
6. **Le bouton « Réafficher »** ne remonte que les gestes faits depuis le chargement : l'adresse garde l'état, pas son historique. « Tout réafficher » marche toujours.
7. **Les témoins et les sigles exclus s'ajoutent à l'adresse** : une longue suite d'exclusions fait une longue adresse.
8. **Les lignes en prose du portrait** (profil écrit) ne sont pas dans l'explorateur ; le rendu « portrait » les laisse à la section du dessus.
9. **« Comparer » et « comment rejoindre ? »** : aucun bouton, une phrase dans le tiroir dit que cela n'existe pas encore.
10. **Une épingle reçue par une adresse** n'a que son type et son numéro : le tiroir l'affiche ainsi tant que l'objet n'est pas ouvert.
11. **La lecture seule refuse toutes les mutations**, se déconnecter compris. La session de l'administrateur est lue avant le refus : c'est une lecture.

## Hors périmètre, relevé sans corriger

- R5 (synopse depuis les épingles), R3 (rubans d'un article), R2 (partition), « comment rejoindre ? », une table de parcours.
- Les pages des termes, des thèmes, des lieux-périodes, des descripteurs, des transformations.
- Les doublons que l'explorateur rend visibles (N5) : 2010373 et 3030015, les quatre fiches d'incensole, les deux matières d'oliban.
- L'index manquant de `litterature_liens`, ci-dessus.

## Les requêtes à rejouer sur une copie de la vraie base

Elles ne font que lire. Elles passent sans erreur sur la base de test (MySQL 8).

```sql
-- 1. Une plante, par catégorie de la vue et par sigle (3030020, 150008, 30014, 150011, 3000014, 1890009).
--    « objets » : les marques ; « lignes » : les lignes de la base ; « temoins » : les articles.
SELECT a_id AS plante, 'sortant' AS sens, relation, b_type AS type, provenance, COUNT(DISTINCT b_id) AS objets, COUNT(*) AS lignes,
       COUNT(DISTINCT CASE WHEN preuve_type = 'article' COLLATE utf8mb4_bin THEN preuve_id END) AS temoins
  FROM relations WHERE a_type = 'plante' COLLATE utf8mb4_bin AND a_id IN (3030020, 150008, 30014, 150011, 3000014, 1890009)
 GROUP BY a_id, relation, b_type, provenance
UNION ALL
SELECT b_id, 'entrant', relation, a_type, provenance, COUNT(DISTINCT a_id), COUNT(*),
       COUNT(DISTINCT CASE WHEN preuve_type = 'article' COLLATE utf8mb4_bin THEN preuve_id END)
  FROM relations WHERE b_type = 'plante' COLLATE utf8mb4_bin AND b_id IN (3030020, 150008, 30014, 150011, 3000014, 1890009)
 GROUP BY b_id, relation, a_type, provenance
 ORDER BY 1, 2, 3, 4, 5;

-- 2. Les lignes de 150008 venues de LOTUS (attendu : 127).
SELECT source, COUNT(*) AS n FROM plant_molecules WHERE plant_id = 150008 GROUP BY source ORDER BY n DESC;

-- 3. Le second saut d'une plante par ses molécules (attendu : 597 ; en tête de 150008 : 3030020 126, 2010373 98, 630017 33, 4 32).
--    Remplacer 150008 par 3030020 pour l'espèce. Les plantes masquées sont retirées, comme pour un visiteur.
SELECT v.a_id AS plante, COUNT(DISTINCT v.b_id) AS communes
  FROM relations v
 WHERE v.a_type = 'plante' COLLATE utf8mb4_bin AND v.b_type = 'molécule' COLLATE utf8mb4_bin AND v.relation = 'contient' COLLATE utf8mb4_bin
   AND v.provenance IN ('V' COLLATE utf8mb4_bin, 'L' COLLATE utf8mb4_bin, 'B' COLLATE utf8mb4_bin, 'H' COLLATE utf8mb4_bin)
   AND v.a_id <> 150008 AND v.a_id NOT IN (SELECT plant_id FROM plantes_masquees)
   AND v.b_id IN (SELECT m.b_id FROM relations m WHERE m.a_type = 'plante' COLLATE utf8mb4_bin AND m.a_id = 150008
                    AND m.relation = 'contient' COLLATE utf8mb4_bin AND m.b_type = 'molécule' COLLATE utf8mb4_bin
                    AND m.provenance IN ('V' COLLATE utf8mb4_bin, 'L' COLLATE utf8mb4_bin, 'B' COLLATE utf8mb4_bin, 'H' COLLATE utf8mb4_bin))
 GROUP BY v.a_id ORDER BY communes DESC, v.a_id;

-- 4. Les molécules 840013 et 120015 : leurs plantes, par sigle, avec les témoins.
SELECT b_id AS molecule, a_id AS plante, provenance, COUNT(*) AS lignes, GROUP_CONCAT(DISTINCT preuve_id ORDER BY preuve_id) AS temoins
  FROM relations WHERE relation = 'contient' COLLATE utf8mb4_bin AND a_type = 'plante' COLLATE utf8mb4_bin
   AND b_type = 'molécule' COLLATE utf8mb4_bin AND b_id IN (840013, 120015)
 GROUP BY b_id, a_id, provenance ORDER BY 1, 2, 3;

-- 5. Les articles 1112686 et 630001 : les couples rapportés (attendu : 34 et 34 ; 0) et ce dont ils traitent.
SELECT bibliography_entry_id AS article, entite_id AS plante, COUNT(DISTINCT entite_id2) AS couples
  FROM litterature_liens
 WHERE bibliography_entry_id IN (1112686, 630001) AND entite_type = 'couple' AND statut IN ('automatique', 'validé')
 GROUP BY bibliography_entry_id, entite_id;
SELECT a_id AS article, b_type AS type, b_id AS objet, provenance FROM relations
 WHERE relation = 'traite_de' COLLATE utf8mb4_bin AND a_type = 'article' COLLATE utf8mb4_bin AND a_id IN (1112686, 630001) ORDER BY 1, 2, 3;

-- 6. Les autres articles qui rapportent les mêmes couples que 1112686 (attendu : 3).
SELECT COUNT(DISTINCT l2.bibliography_entry_id) AS autres
  FROM litterature_liens l1 JOIN litterature_liens l2
    ON l2.entite_type = 'couple' AND l2.entite_id = l1.entite_id AND l2.entite_id2 = l1.entite_id2 AND l2.bibliography_entry_id <> l1.bibliography_entry_id
 WHERE l1.bibliography_entry_id = 1112686 AND l1.entite_type = 'couple'
   AND l1.statut IN ('automatique', 'validé') AND l2.statut IN ('automatique', 'validé');

-- 7. Les énoncés publics d'une fiche par pont accepté (attendu : 150008 3 ; 1890009 1 ; 150011 0 ; molécule 840013 1).
SELECT r.cible_type, r.cible_id, COUNT(DISTINCT e.id) AS enonces
  FROM rapprochements_proposes r JOIN enonces e ON e.id = r.objet_id AND e.publique = 1
 WHERE r.objet_table = 'enonces' AND r.statut = 'Acceptée' AND r.cible_id IN (3030020, 150008, 150011, 3000014, 1890009, 840013)
 GROUP BY r.cible_type, r.cible_id;

-- 8. L'énoncé 1 : ses ponts acceptés et ses notices.
SELECT champ, cible_type, cible_id, statut FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id = 1;
SELECT bibliography_entry_id FROM enonce_entree_liens WHERE enonce_id = 1;

-- 9. Les plafonds : les fiches les plus reliées.
SELECT plant_id, COUNT(DISTINCT molecule_id) AS molecules FROM plant_molecules WHERE plant_id = 330002 GROUP BY plant_id;
SELECT molecule_id, COUNT(DISTINCT plant_id) AS plantes FROM plant_molecules WHERE molecule_id = 30007 GROUP BY molecule_id;

-- 10. Hors de la vue : terroirs, zones, marqueurs datés, éléments de fil narratif, parcours, expériences.
SELECT 'terroirs' AS quoi, plant_id, COUNT(*) AS n FROM plant_terroirs WHERE plant_id IN (3030020, 150008, 30014, 150011, 3000014, 1890009) GROUP BY plant_id
UNION ALL SELECT 'zones', plant_id, COUNT(*) FROM plant_geographic_zones WHERE plant_id IN (3030020, 150008, 30014, 150011, 3000014, 1890009) GROUP BY plant_id
UNION ALL SELECT 'marqueurs', plant_id, COUNT(*) FROM civilizational_markers WHERE plant_id IN (3030020, 150008, 30014, 150011, 3000014, 1890009) GROUP BY plant_id
UNION ALL SELECT 'éléments de fil', entity_id, COUNT(*) FROM story_elements WHERE entity_type = 'plant' AND entity_id IN (3030020, 150008, 30014, 150011, 3000014, 1890009) GROUP BY entity_id
UNION ALL SELECT 'parcours', plant_id, COUNT(*) FROM journey_items WHERE plant_id IN (3030020, 150008, 30014, 150011, 3000014, 1890009) GROUP BY plant_id
UNION ALL SELECT 'expériences', plant_id, COUNT(*) FROM olfactive_experiences WHERE plant_id IN (3030020, 150008, 30014, 150011, 3000014, 1890009) GROUP BY plant_id;
SELECT civilization, start_year, end_year, usage_type FROM civilizational_markers WHERE plant_id = 150011 ORDER BY start_year;
SELECT entity_type, entity_id, role_in_story FROM story_elements WHERE storyline_id = 1 ORDER BY entity_type, entity_id;

-- 11. Les molécules à l'odeur décrite (150008, attendu : 38) et les recettes par ses matières (attendu : 4 ; 150011 : 0).
SELECT COUNT(DISTINCT d.molecule_id) AS odeur_decrite FROM pyrfume_olfactory_descriptors d JOIN plant_molecules pm ON pm.molecule_id = d.molecule_id WHERE pm.plant_id = 150008;
SELECT rm.plant_id, COUNT(DISTINCT rrm.recette_id) AS recettes FROM recette_raw_materials rrm JOIN raw_materials rm ON rm.id = rrm.raw_material_id WHERE rm.plant_id IN (150008, 150011) GROUP BY rm.plant_id;
```

À comparer avec le brief :

| Objet | Attendu (copie du 20.12) |
|---|---|
| Plante 3030020 | 128 molécules B ; 156 lignes L, 22 témoins ; 1 matière rattachée (150008) ; 0 article ; 0 énoncé ; second saut 597, en tête 150008 puis 2010373 |
| Plante 150008 | 141 B (127 lignes LOTUS) ; 10 matières premières ; 1 espèce ; 3 articles ; 3 énoncés publics ; 2 terroirs, 5 marqueurs, 1 fil, 1 parcours, 4 recettes, 38 odeurs décrites |
| Plante 30014 | 10 B ; 3 matières premières ; rattachée à 3030015 ; 4 articles ; 3 expériences ; 3 terroirs ; 1 zone ; 1 marqueur ; 2 éléments du fil 1 |
| Plante 150011 | 66 B ; 5 matières premières ; espèce 3000014 ; 3 articles ; 3 terroirs ; 5 marqueurs datés ; 1 fil ; 1 expérience ; 0 recette ; 0 énoncé public |
| Plantes 3000014, 1890009 | 50 B, 15 témoins L, 2 matières rattachées ; 60 B, 2 terroirs, 1 énoncé public |
| Molécules 840013, 120015 | 2 plantes B, 1 énoncé public ; 3 plantes B, témoins 1112686 et 1140129 sur 3030020, 1 sur 2010373 |
| Articles 1112686, 630001 | 34 et 34 couples, 3 autres articles, 0 énoncé ; 3 objets traités, 0 couple, 1 énoncé public |
| Énoncé 1 | plante 150008, molécule 840013, notice 630001, 0 axe |
| Plafonds | 330002 : 919 molécules ; 30007 : 386 plantes |

## Le site d'essai, au choix

Le détail pas à pas de la première voie est dans `docs/DEPLOIEMENT.md`, « Un site d'essai en lecture seule ».

### 1. Un second service Render (recommandé)

1. Dans la console TiDB Cloud, créer un compte qui n'a que `SELECT` sur `perfumum.*`.
2. Sur Render, créer un second service web depuis l'image de la branche, étiquette `claude-lot-x1-explorateur` (publiée par le workflow « Image Docker » à chaque poussée). À défaut, construire depuis le `Dockerfile` de la branche.
3. Copier les variables du site, à trois différences près :

| Variable | Sur le site d'essai |
|---|---|
| `DATABASE_URL` | la même adresse, avec le **compte en lecture seule** |
| `SITE_LECTURE_SEULE` | `1` |
| `PUBLIC_BASE_URL` | l'adresse du second service |
| `PERFUMUM_PLATFORM`, `STORAGE_PROVIDER`, `STORAGE_LOCAL_DIR`, `LLM_PROVIDER`, `NOTIFICATION_PROVIDER`, `TRUST_PROXY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `SITE_ACCESS_PASSWORD` | comme le site |
| `JWT_SECRET` | une valeur nouvelle, propre au site d'essai |
| `LITTERATURE_FILE_AUTO`, `OPENALEX_API_KEY` | à ne pas copier |

Sans le disque du site, les images envoyées ne s'affichent pas : c'est attendu. La connexion administrateur marche si le compte s'est déjà connecté une fois au vrai site.

### 2. En local, sur le Mac

Une copie de la base (procédure du kit), sur laquelle rejouer d'abord `2026-12-21-lot-n4d-raretes.sql` et `2026-12-24-lot-s1-enonces.sql`, puis la branche, avec ou sans `SITE_LECTURE_SEULE=1`.

## Les gestes à faire sur le site d'essai

1. **Le bandeau** : « Site d'essai — données réelles en lecture seule — branche X1 » en haut de chaque page. Connecté en administrateur, enregistrer une fiche : le site répond « Site d'essai en lecture seule ».
2. **L'oliban** : `/plantes/150008`, section « Explorer les relations ». Comparer les comptes des pastilles au tableau ci-dessus.
3. **Changer de forme** : liste, graphe, frise, portrait, puis « retour » trois fois.
4. **Décocher une catégorie, exclure un témoin**, recharger la page : la même vue. « Réafficher » : « empreinte identique ».
5. **Le second saut** : « deux », puis « Molécules qu'elle contient › Plantes… ». 597 plantes attendues, 3030020 en tête avec 126.
6. **Ouvrir une molécule** depuis la liste, puis « retour » : la vue de départ.
7. **Le fil d'enquête** : deux étapes ; « revenir à cette étape », « repartir d'ici », épingler, exporter en Markdown et en JSON, effacer, importer le JSON.
8. **Un export** de la figure, SVG et JSON.
9. **La myrrhe** : `/explorer?centre=plante:150011&rendu=graphe`, puis 3000014 et 1890009 par « ouvrir ».
10. **Les fiches très reliées** : `/explorer?centre=plante:330002&rendu=graphe` et `/explorer?centre=molécule:30007&rendu=graphe`. Noter si le graphe se lit et si la page est lente.
11. **Un article et un énoncé** : `/articles/1112686`, `/enonces/1`.
12. **En visiteur** (fenêtre privée) : ni P, ni N dans les cases des sigles.
