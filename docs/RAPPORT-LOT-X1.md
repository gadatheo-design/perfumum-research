# Rapport du lot X1 — l'explorateur relationnel

**À lire d'abord : la troisième partie, en fin de document (27 et 28.12), qui construit le reste du brief v2.** Les deux premières décrivent ce que la pull request #41 a fusionné dans `main` le 26.12 ; elles sont gardées telles quelles.

Branche `claude/lot-x1-explorateur`, partie de `main` (`2f8f3b8`, lots R1, R4 et S1 fusionnés). Pull request #41, **en brouillon**, « Lot X1 — l'explorateur relationnel, parcours 1 ». **Elle ne se fusionne pas avant la relecture de Ted sur un site d'essai.**

Ni migration, ni import, ni publication, ni écriture : le lot ne fait que lire. Rien n'a été lancé sur la vraie base. Les tests et les captures utilisent un jeu inventé (`server/test-support/x1-parcours.ts`) ; rien des notes de Ted n'entre dans le dépôt, le rapport ou les tests. Aucun chiffre attendu n'est écrit dans le code.

La première partie répond à la consigne du parcours 1 (25.12, 18 h 03) ; la seconde est le rapport du premier brief, tenu à jour. Le brief v2 (25.12, 18 h 11) sert de référence d'architecture.

# Première partie — le parcours 1

## Le chemin exact à essayer

Remplacer `<site>` par l'adresse du site d'essai. Chaque adresse rend la vue telle quelle. Faire le tour une fois en visiteur (fenêtre privée), une fois en administrateur.

| Étape | Adresse | Ce qu'on doit lire |
|---|---|---|
| 1. La plante | `<site>/plantes/150008` | une phrase sous chaque lien ; « Graphe » puis « Liste » : la même vue, la même adresse |
| 2. Comparer | `<site>/plantes/150008?cmp=plante:150008\|plante:150011&rel=molécule&suivi=molécule:30006` | le rapport, puis « Remplacer b » : chercher la fiche 1890009. La molécule suivie reste, avec son état de chaque côté ; « Ce qui a changé » dit pourquoi |
| 2 bis. La paire remplacée | `<site>/plantes/150008?cmp=plante:150008\|plante:1890009&rel=molécule&suivi=molécule:30006` | la même vue, sans « Ce qui a changé » : l'adresse porte la vue, pas les pas qui y mènent |
| 3. Le détour | sur 150008, cliquer l'énoncé 14, puis sa branche lieu-période : `<site>/explorer?centre=lieu-période:6` | les énoncés du lieu-période ; ouvrir l'énoncé 11 : le pont vers la matière de type « oleoresine » ; en administrateur, le pont proposé en plus. Rien n'y nomme la molécule suivie |
| 4. La molécule | `<site>/molecules/30006?cmp=plante:150008\|plante:1890009&rel=molécule&suivi=molécule:30006&fiche=plante:150008` | « aucune ligne pour ce couple dans les tables lues » pour (150008, 30006) ; plus bas, la notice reliée au couple de l'espèce, avec le changement de niveau |

Puis le bouton « retour », ou « Fil d'enquête › revenir à cette étape » : la paire, la relation, la molécule suivie, les filtres et le rendu reviennent. Recommencer avec d'autres fiches. Dans ce tableau, `\|` se lit « | ».

## Ce qui est construit

- **La phrase de lecture.** Chaque marque dit « *sujet* — *relation* — *objet*, d'après *source* » ou « calculé par la règle « … » ». Sans source ni règle, il n'y a pas de phrase. Une catégorie sans verbe fait échouer un test.
- **Comparer** (`exploration.comparer`). Depuis une fiche plante, on cherche `b` par son nom (vingt propositions, jamais une fiche masquée). Molécules, notices ou énoncés. Tout est compté par le serveur, sans plafond : chaque côté par sigle et par source, l'intersection avec ses sources, l'union, « *i* sur *u* distincts (*a* + *b* − *i*) », l'unité et le périmètre.
- **L'objet suivi** reste affiché avec son état de chaque côté, même quand il sort de l'intersection ou que la relation change.
- **Les notices d'une molécule** se rangent en deux groupes : celles du couple dont on vient, celles d'un autre couple. Le niveau de l'autre fiche se lit avant d'ouvrir.
- **Le lieu-période**, centre sans page : son nom et les énoncés reliés par un pont.
- **La carte d'un énoncé** montre à part le texte écrit, ce qu'est la fiche visée, la décision sur le pont et le statut de l'énoncé. Chaque pont est une branche.
- **Le fil d'enquête** s'ouvre depuis toute page dès qu'il n'est pas vide. Il dit quand les données d'une vue ont changé depuis la visite. Un export public ne porte ni étape ni épingle privée, et ses adresses sont celles d'un visiteur ; l'export complet, réservé à l'administration, porte sa mention.

## Ce qui est lu, ce qui est calculé

| Lu | Colonnes |
|---|---|
| la vue `relations` | tous ses liens, avec sigle et preuve |
| `plant_molecules` | `source`, `role`, `percentage_typical`, `percentage` |
| `litterature_liens` | le couple, la notice, `source`, `statut` |
| `plants` | `name`, `nature`, `material_type` |
| `plante_rattachements` | la fiche et son espèce |
| `rapprochements_proposes` | champ, cible, statut, méthode (visiteur : acceptés seulement) |
| `enonces` | la carte du lot S1 |
| `lieux_periodes` | `nom` seul |

| Calculé, jamais enregistré | Règle |
|---|---|
| intersection, union, entrés, sortis | identifiants distincts des deux côtés, après les règles de visibilité, sans les couches calculées |
| groupe d'une notice | la plante du couple est, ou n'est pas, la fiche d'où l'on vient |
| changement de niveau | l'autre fiche est rattachée à celle d'où l'on vient, dans un sens ou dans l'autre |
| empreinte d'une vue | condensé des lignes servies |

**Venant d'un exemple local : rien.**

## Les chiffres de contrôle

**Ils ne sont pas recalculés ici** : cette session n'a pas accès à la base, et n'a pas à l'avoir. Les requêtes 12 à 17, plus bas, les refont. Elles passent sans erreur sur la base de test.

| Objet | Attendu (copie du 20.12) | Requête |
|---|---|---|
| 150008 (141) et 150011 (66) | 3 sur 204 : 30006, 30005, 2053999 | 12 |
| 150008 et 1890009 (60) | 2 sur 199 : 30005, 2053999 | 12 |
| 3030020 (128) et 3000014 (50) | 2 sur 176 | 12 |
| 30006 | « LOTUS » sur 150008 ; « GC-MS Commiphora myrrha - literature », 3,2 %, sur 150011 | 13 |
| Notices du couple (3030020, 30006) | 1112686, automatique ; aucune pour les quatre autres fiches | 14 |
| Énoncés 14 et 11 | à vérifier, tertiaire, confiance moyenne ; candidat, un pont proposé vers 150011 | 15 |
| Lieu-période 6 | énoncés 11 et 14 | 16 |

Les trois rapports sont cohérents entre eux : 141 + 66 − 3 = 204, 141 + 60 − 2 = 199, 128 + 50 − 2 = 176. Le brief v2 donne « 60 sur 66 » pour 150011 et 1890009 : c'est une autre paire, sans contradiction, si les 60 molécules de 1890009 sont toutes dans 150011.

Trois raisons possibles d'un écart, à lire dans cet ordre :
1. les données ont changé depuis le 20.12 ;
2. le site compte aussi un couple présent dans `litterature_liens` et absent de `plant_molecules`, ce que fait la requête 12 ;
3. la vue est lue en administrateur avec P ou N cochés : ces lignes comptent alors, et le périmètre l'écrit.

## Vérifications du parcours 1

| Vérification | Résultat |
|---|---|
| `pnpm test` | 214 fichiers, 2 665 réussis, 1 ignoré |
| `pnpm check` | 0 erreur |
| `pnpm build:standalone` | construit |
| `lot-x1-base` et `lot-x1-parcours`, base de test | 30 sur 30 sur MySQL 8. Sur TiDB v8.5.0 : 29 sur 29, avant l'ajout du test sur la fumée |
| `pnpm test:smoke` (champs sensibles, fiches et plantes masquées) | 153 sur 153 |
| `pnpm test:poids`, base à l'échelle | 66 réussis, 1 ignoré |
| `pnpm test:standalone` (Chromium, toutes les pages) | 199 sur 199, dont les quatre étapes en visiteur et en administrateur, l'adresse identique après « retour », l'export du fil, l'étape privée, la donnée changée et le bandeau |
| Aucune valeur attendue dans le code | cherché dans les fichiers du lot : aucune |

**Commits**, dans l'ordre : données partagées ; `relations.sousGraphe` (sources, notices du couple, lieu-période) ; `exploration.comparer` ; fil d'enquête ; panneau et branches ; inventaires ; test puis correctif du couple relevé dans la fumée ; ce rapport. Les tests des cinq premiers sont poussés avec le code, pas avant lui : ce sont des ajouts. Le dernier correctif suit la règle 9.

**Un défaut trouvé en relisant** : un couple au rôle « fumée » se lisait « contient » comme pour la plante. Sa phrase ajoute maintenant « relevé dans sa fumée, pas dans la plante », dans la comparaison aussi.

**Pas vérifié** : les chiffres de contrôle, le temps de réponse sur TiDB Cloud, les adresses du chemin sur le vrai jeu.

## Captures

Jeu inventé, 1 280 px. Le dossier : `docs/captures/lot-x1/`.

| Étape | Visiteur | Administrateur |
|---|---|---|
| 1. La liste et ses phrases | ![visiteur](captures/lot-x1/parcours1-1-liste-visiteur.png) | ![administrateur](captures/lot-x1/parcours1-1-liste-administrateur.png) |
| 1. Le même contenu en graphe | ![visiteur](captures/lot-x1/parcours1-1-graphe-visiteur.png) | ![administrateur](captures/lot-x1/parcours1-1-graphe-administrateur.png) |
| 2. `b` remplacée, la molécule suivie reste | ![visiteur](captures/lot-x1/parcours1-2-comparer-visiteur.png) | ![administrateur](captures/lot-x1/parcours1-2-comparer-administrateur.png) |
| 3. L'énoncé à vérifier | ![visiteur](captures/lot-x1/parcours1-3-carte-visiteur.png) | ![administrateur](captures/lot-x1/parcours1-3-carte-administrateur.png) |
| 3. Le lieu-période | ![visiteur](captures/lot-x1/parcours1-3-lieu-periode-visiteur.png) | ![administrateur](captures/lot-x1/parcours1-3-lieu-periode-administrateur.png) |
| 3. L'énoncé candidat, pont proposé en administrateur | ![visiteur](captures/lot-x1/parcours1-3-candidat-visiteur.png) | ![administrateur](captures/lot-x1/parcours1-3-candidat-administrateur.png) |
| 4. La molécule, le changement de niveau | ![visiteur](captures/lot-x1/parcours1-4-molecule-visiteur.png) | ![administrateur](captures/lot-x1/parcours1-4-molecule-administrateur.png) |
| 4. Le fil d'enquête | ![visiteur](captures/lot-x1/parcours1-4-fil-visiteur.png) | ![administrateur](captures/lot-x1/parcours1-4-fil-administrateur.png) |

Le bandeau du site d'essai : ![bandeau](captures/lot-x1/bandeau.png)

## Écarts et choix, à relire

1. **La comparaison ne suit pas vers un énoncé ni un lieu-période**, sauf si l'on compare des énoncés. C'est ce qui garantit que rien ne relie ce détour à la molécule suivie. « Retour » et le fil la rendent.
2. **P n'est pas coché d'office pour l'administration**, comme au premier brief. Dans la carte, un pont proposé se voit toujours ; dans une liste, il faut cocher P.
3. **Un objet non public ne se suit pas et ne s'écrit dans aucune adresse**, même pour l'administration. Le fil le garde, marqué « non public ».
4. **Un visiteur reçoit le numéro d'un lieu-période** visé par un énoncé public : l'adresse demandée le porte. Ni ses dates, ni sa clé, ni son résumé ne sortent. Un lieu-période qu'aucun énoncé public ne vise répond « introuvable ».
5. **`fiche=plante:…`** s'ajoute à l'adresse d'une molécule : sans elle, « ce couple » n'a pas de sens après un rechargement.
6. **Une ligne de `raw_materials` se nomme « préparation »** dans l'explorateur (brief v2) ; ailleurs sur le site, rien ne change.
7. **Cliquer un énoncé ouvre sa carte** ; « d'où vient-il ? » garde le volet du lot R1.
8. **La date « depuis »** ne s'applique pas à la comparaison ; le panneau l'écrit quand une date est choisie.
9. **L'empreinte** dit que les données ont changé, pas lesquelles.

**Au-delà de la consigne, laissé en place sans extension** (accord de Ted, 25.12) : portrait, second saut, date « depuis », épingles, import du fil, exports SVG et JSON.

**Prévu par la v2 et non construit** : dossier de matière, groupe « noms », recherche par graphie, jeu local privé, pages d'axe. *(28.12 : construit, troisième partie ; la page d'un axe reste celle du site.)*

# Seconde partie — le premier brief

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
| `pnpm test` (avant le parcours 1) | 213 fichiers, 2 649 réussis, 1 ignoré, 1 échec : `tables-lues-par-main.tsv` à refaire. Refait ; ce test rejoué seul est vert |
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

## Écarts et choix du premier brief

1. **Un énoncé porte le sigle de son pont** (V accepté, P proposé), pas N comme dans le portrait : ici, la marque dit le lien. L'empreinte reste la même.
2. **L'appui d'un énoncé public sur un article** (`s_appuie_sur`, sigle N) se montre au visiteur, comme au lot S1 : il suit sa pastille, pas les cases des sigles.
3. **Le nom des marques** : un anneau de moins de 24 px ne peut pas porter douze noms ; ils sont écrits en pied, sous sa ligne.
4. **« Ouvrir » n'apparaît pas** sur un objet sans page (chimiotype, descripteur…) ; un lieu-période s'ouvre dans l'explorateur depuis le parcours 1.
5. **« Ouvrir » en plein écran reste en plein écran** pour les quatre types de centre ; ailleurs, il mène à la page de l'objet.
6. **Le bouton « Réafficher »** ne remonte que les gestes faits depuis le chargement : l'adresse garde l'état, pas son historique. « Tout réafficher » marche toujours.
7. **Les témoins et les sigles exclus s'ajoutent à l'adresse** : une longue suite d'exclusions fait une longue adresse.
8. **Les lignes en prose du portrait** (profil écrit) ne sont pas dans l'explorateur ; le rendu « portrait » les laisse à la section du dessus.
9. **« Comment rejoindre ? »** n'existe pas. « Comparer » est venu avec le parcours 1.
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

-- 12. Les comparaisons du parcours 1 : chaque côté, l'intersection, l'union (molécules, lignes V, L, B, H).
WITH m AS (
  SELECT DISTINCT a_id AS plante, b_id AS molecule FROM relations
   WHERE relation = 'contient' COLLATE utf8mb4_bin AND a_type = 'plante' COLLATE utf8mb4_bin AND b_type = 'molécule' COLLATE utf8mb4_bin
     AND provenance IN ('V' COLLATE utf8mb4_bin, 'L' COLLATE utf8mb4_bin, 'B' COLLATE utf8mb4_bin, 'H' COLLATE utf8mb4_bin)
     AND a_id IN (150008, 150011, 1890009, 3030020, 3000014)
), n AS (SELECT plante, COUNT(*) AS total FROM m GROUP BY plante)
SELECT x.plante AS a, y.plante AS b, x.total AS dans_a, y.total AS dans_b, COUNT(c.molecule) AS communes,
       x.total + y.total - COUNT(c.molecule) AS union_distincte, GROUP_CONCAT(c.molecule ORDER BY c.molecule) AS lesquelles
  FROM n x JOIN n y ON (x.plante, y.plante) IN ((150008, 150011), (150008, 1890009), (3030020, 3000014), (150011, 1890009))
  LEFT JOIN (SELECT p.plante AS pa, q.plante AS pb, p.molecule FROM m p JOIN m q ON q.molecule = p.molecule) c ON c.pa = x.plante AND c.pb = y.plante
 GROUP BY x.plante, y.plante, x.total, y.total;

-- 13. La molécule 30006 de chaque côté, avec la source et la part écrites.
SELECT plant_id, molecule_id, source, percentage_typical, percentage, provenance FROM plant_molecules
 WHERE molecule_id = 30006 AND plant_id IN (150008, 150011, 1890009, 3030020, 3000014);

-- 14. Les notices reliées à un couple dont 30006 est la molécule.
SELECT entite_id AS plante, entite_id2 AS molecule, bibliography_entry_id AS notice, statut, methode, source FROM litterature_liens
 WHERE entite_type = 'couple' AND entite_id2 = 30006 AND entite_id IN (150008, 150011, 1890009, 3030020, 3000014) ORDER BY 1, 3;

-- 15. Les énoncés 11 et 14 : statut, preuve, confiance, visibilité ; leurs ponts, et ce qu'est la fiche visée.
SELECT id, statut, niveau_preuve, confiance, publique FROM enonces WHERE id IN (11, 14);
SELECT r.objet_id AS enonce, r.champ, r.cible_type, r.cible_id, r.statut, p.nature, p.material_type
  FROM rapprochements_proposes r LEFT JOIN plants p ON p.id = r.cible_id AND r.cible_type = 'Taxon'
 WHERE r.objet_table = 'enonces' AND r.objet_id IN (11, 14) ORDER BY 1, 2;

-- 16. Les énoncés dont un pont vise le lieu-période 6.
SELECT DISTINCT e.id, e.statut, e.publique, r.champ, r.statut AS pont FROM rapprochements_proposes r JOIN enonces e ON e.id = r.objet_id
 WHERE r.objet_table = 'enonces' AND r.cible_type = 'Lieu-période' AND r.cible_id = 6 ORDER BY e.id;

-- 17. La nature des cinq fiches, et leurs rattachements.
SELECT id, nature, material_type FROM plants WHERE id IN (150008, 150011, 1890009, 3030020, 3000014);
SELECT plant_id, espece_id, type FROM plante_rattachements WHERE plant_id IN (150008, 150011, 1890009) OR espece_id IN (3030020, 3000014);
```

À comparer avec le premier brief :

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
2. **L'oliban** : `/plantes/150008`, section « Explorer les relations ». Mettre en regard les comptes des pastilles au tableau ci-dessus.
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

# Troisième partie — la suite du brief v2 (27 et 28.12)

Les deux premières parties sont dans `main` depuis le 26.12 (pull request #41). Celle-ci construit ce qu'elles laissaient : dossier de matière, noms, recherche par graphie, jeu local privé, axes par voie nommée, question du lecteur, comparaison de tous les types. Même branche, `claude/lot-x1-explorateur`, repartie de `main` (`b78ac00`) ; **nouvelle pull request, en brouillon : elle ne se fusionne pas avant la relecture de Ted sur un site d'essai.** Ni migration, ni import, ni écriture.

## Commit par commit

1. **Serveur et partagé** : noms et écritures (`shared/formes.ts`, `server/db/formes.ts`), fiches peut-être équivalentes, source de chaque ligne et trace du taxon, plantes d'une molécule par nature, axes d'un article par voie, `exploration.chercher`, `exploration.comparer` pour quatre types, jeu local privé.
2. **Interface** : rendu « dossier », champ « Ma question », groupe des noms, `/explorer` par une graphie, comparaison depuis deux épingles, voie d'un axe et point du taxon dans le graphe, export « essai privé ».
3. **Rapport et consignes.**

## Ce que voit la personne

- **Le dossier**, cinquième forme sur une fiche plante : la fiche et sa nature ; le taxon ou les matières ; les préparations par catégorie ; les molécules par source de ligne, avec « aussi sur le taxon » ; les articles ; les énoncés ; les noms ; les fiches peut-être équivalentes si on les allume. Mêmes marques et mêmes comptes que la liste et le graphe ; rien ne s'additionne d'une fiche à l'autre.
- **Les noms** : chaque graphie avec la colonne où elle se lit. L'écriture est détectée, et le mot le dit ; la langue est « non renseignée » sauf pour un nom latin (« latin scientifique ») et `name_en` (anglais).
- **Entrer par un nom** : `/explorer`, puis `/explorer?graphie=…`. La chaîne est cherchée telle quelle ; « aucune fiche ne porte cette graphie » est une réponse.
- **Ma question** : 200 caractères, dans l'adresse (`q`). Elle suit « ouvrir », « retour », le fil et ses exports.
- **Un axe** dit sa voie, `direct` ou `thème`, et ses chemins ; il est compté une fois. L'ouvrir mène à `/axes-recherche/<code>`, page inchangée ; le fil y est, et rend la vue de départ.
- **Comparer deux épingles** depuis le fil : plante, molécule, article, énoncé, de même type ou non, par ce qu'ils ont en commun.

| Le dossier | L'entrée par une graphie | Le jeu local privé |
|---|---|---|
| ![dossier](captures/lot-x1/dossier.png) | ![graphie](captures/lot-x1/graphie.png) | ![jeu privé](captures/lot-x1/jeu-prive.png) |

Données inventées (`server/test-support/x1-noms.ts`).

## Vérifications de la suite

| Vérification | Résultat |
|---|---|
| `pnpm check` | aucune erreur |
| `pnpm test` | 2 682 réussis, 1 ignoré ; 2 691 après la fusion de `main` (lot N4f) dans la branche, avec types, construction, suites X1 et explorateur dans Chromium rejoués |
| `pnpm build:standalone` | réussie |
| Suites X1 et `relations-voisins`, MySQL 8 | 52 réussis |
| Suites X1, TiDB 8.5.0 en conteneur | 45 réussis ; les requêtes 18 à 24 passent aussi |
| `pnpm test:smoke` | 152 sur 153 au premier passage : « aucune procédure publique ne lit une table réservée » avait échoué parce que d'autres suites tournaient en même temps sur le même serveur, dont il lit le journal global. Relancé seul : réussi |
| `pnpm test:poids`, base à l'échelle | 66 réussis, 1 ignoré : rien au-dessus de 2 Mo |
| `pnpm test:standalone`, Chromium | 205 réussis (site 175, administration 9, explorateur 21) |
| Tables générées (`--verifier`), inventaire des procédures | à jour ; une procédure publique de plus, `exploration.chercher` |

**Pas vérifié** : aucun chiffre attendu du brief (cette session n'a pas accès à la base) ; le temps de réponse sur TiDB Cloud ; l'image Docker, construite par le workflow à la poussée ; un vrai fichier de jeu privé.

### Les index

- **Second saut** : inchangé, voir la seconde partie (l'index manquant de `litterature_liens` y est dit).
- **`exploration.chercher`** : aucun index ne peut servir, le plan est un balayage complet de `plants`, `raw_materials` et `molecules`. C'est le prix d'une chaîne cherchée n'importe où, `synonyms` et `pubchem_synonyms` compris. Mesuré sur la base à l'échelle (7 473 molécules, 3 782 plantes, MySQL local) : 30 à 70 ms, réponse de 15 Ko au plus. Les synonymes y sont synthétiques : à remesurer sur le site d'essai. La recherche ne part qu'à la validation du formulaire.

## Écarts et choix, à relire

1. **Une nouvelle pull request**, la #41 étant fusionnée. Le titre et la branche sont ceux du brief.
2. **Les axes d'un article** sont lus dans `research_axes`, comme le brief le demande. La page d'un article (`server/db/pageArticle.ts`, lot R1) lit les mêmes `axis_id` dans `thematic_axes` : la page et l'explorateur peuvent donc nommer deux axes différents pour le même lien. Non corrigé ; la requête 23 montre l'écart. À trancher.
3. **Le jeu local privé n'est lu qu'avec `SITE_LECTURE_SEULE=1`** : posée par erreur sur le site public, la variable seule ne montre rien. Le fichier garde les champs du brief ; un fichier mal formé est refusé en entier, avec le rang et le champ, jamais la valeur. Sur le site d'essai, **tout visiteur qui passe la porte d'accès voit ce jeu**.
4. **Une graphie s'écrit `graphie=` dans l'adresse** : `q` porte déjà la question.
5. **« Au moins N »** ne s'affiche que si la lecture elle-même a été tronquée. Une catégorie simplement affichée par pages garde son total exact.
6. **Fiches peut-être équivalentes** : les noms latins se comparent sans leur auteur (« Boswellia carteri Birdw. » et « Boswellia carteri »). Sans cela, la synonymie attendue ne se voit pas.
7. **L'écriture d'un nom mêlé** (« Résine … » suivi d'un mot arabe) est celle qui y domine.
8. **Les plantes d'une molécule** sont en quatre groupes (espèces, matières, variétés, nature non précisée) ; le second saut les suit ensemble.
9. **Une épingle d'axe** reprise d'une adresse partagée n'entre pas dans le tiroir : l'adresse ne porte que son numéro, et la page d'un axe s'ouvre par son code. Épinglée dans la session, elle y est.

## Relevé sans corriger

- **Libellés d'axes figés** : les `axisConfig` de `ReseauAxes.tsx` et de `BibliographiePage.tsx`.
- **Non lus par ce lot** : `text_fragments`, `perfumum_manuscripts`, `olfactory_term_pilot_proposals`, les glossaires. L'explorateur ne montre donc comme passage que la carte d'un énoncé public ou la fiche source.
- **Recherche globale** (`search.global`, `advancedSearch.crossSearch`) : inchangée, lot S2.
- **Nettoyage (N5)**, d'après le brief : 2010373 et 3030015 ; les quatre fiches d'incensole ; les deux matières d'oliban ; une préparation d'une autre espèce sur 150008 ; une préparation de bouleau sur 210038 ; le pont de l'énoncé 11 sur l'huile ; les 7 entrées de recherche d'un axe inexistant.
- « Comment rejoindre ? », la synopse (R5), les rubans (R3), la partition (R2) : non construits, et aucun bouton ne les annonce.

## Réel, simulé, à construire dans le modèle

| | Réel | Simulé (site d'essai) | Évolution du modèle |
|---|---|---|---|
| Relations, provenance, exports, dossier | oui | — | tables `preparations` et `lots` |
| Fiches peut-être équivalentes | couche calculée, quatre critères | — | la décision, la fiche de référence |
| Axes par voie | oui | — | un répertoire unique d'axes, `objet_axe` |
| Noms relevés | oui ; langue « non renseignée » | — | table `formes` : langue, traduction, source, statut |
| Entrée par une graphie | oui | les formes du jeu privé (P, bloc à part) | recherche globale (S2) |
| Passage source | énoncés publics | — | fragments et manuscrits, après tri (N5) |
| Comparer | des comptes, avec unité et périmètre | — | la synopse (R5) |

## Les requêtes à rejouer, suite

Lecture seule ; elles passent sans erreur sur la base de test. La numérotation suit celle de la seconde partie, dont les requêtes 1 à 17 valent toujours. La comparaison 150008 / 30014 (attendu : 9 communes sur 142) et 3030020 / 2010373 (99) : requête 12, en y ajoutant ces fiches et ces paires.

```sql
-- 18. Les molécules d'une matière qui sont aussi sur son taxon (attendu : 150008 126 sur 141 ; 210038, 150011 à lire).
SELECT r.plant_id AS matiere, r.espece_id AS taxon, COUNT(DISTINCT m.molecule_id) AS molecules, COUNT(DISTINCT e.molecule_id) AS aussi_sur_le_taxon
  FROM plante_rattachements r JOIN plant_molecules m ON m.plant_id = r.plant_id
  LEFT JOIN plant_molecules e ON e.plant_id = r.espece_id AND e.molecule_id = m.molecule_id
 WHERE r.plant_id IN (150008, 30014, 150011, 1890009, 210038, 240002, 600002, 1950002) GROUP BY r.plant_id, r.espece_id;

-- 19. Les préparations par catégorie (attendu : 150008 10 ; 30014 3 ; 150011 5 ; 210038 7).
SELECT plant_id, category, COUNT(*) AS n, GROUP_CONCAT(id ORDER BY id) AS lesquelles FROM raw_materials
 WHERE plant_id IN (150008, 30014, 150011, 210038) GROUP BY plant_id, category ORDER BY 1, 2;

-- 20. Les graphies cherchées. Attendu : 0 partout pour les quatre premières.
SELECT g.graphie,
       (SELECT COUNT(*) FROM plants WHERE INSTR(name, g.graphie) OR INSTR(latin_name, g.graphie) OR INSTR(CAST(synonyms AS CHAR), g.graphie)) AS plantes,
       (SELECT COUNT(*) FROM raw_materials WHERE INSTR(name, g.graphie)) AS preparations,
       (SELECT COUNT(*) FROM molecules WHERE INSTR(name, g.graphie) OR INSTR(name_en, g.graphie) OR INSTR(CAST(pubchem_synonyms AS CHAR), g.graphie)) AS molecules,
       (SELECT COUNT(*) FROM enonces WHERE publique = 1 AND (INSTR(sujet, g.graphie) OR INSTR(objet, g.graphie) OR INSTR(assertion, g.graphie))) AS enonces_publics
  FROM (SELECT '沉香' AS graphie UNION ALL SELECT '沈香' UNION ALL SELECT '香' UNION ALL SELECT 'عود' UNION ALL SELECT 'Aquilaria') g;

-- 21. Les fiches Aquilaria, visibles ou masquées (attendu : 47, dont 37 masquées).
SELECT COUNT(*) AS fiches, COUNT(m.plant_id) AS masquees FROM plants p LEFT JOIN plantes_masquees m ON m.plant_id = p.id WHERE p.latin_name LIKE 'Aquilaria%';

-- 22. Les axes de l'article 240061 : la voie directe (attendu : AX5), puis la référence au même DOI et ses thèmes
--     (attendu : AX11 par J2 et B2, AX10 par D1).
SELECT l.axis_id, a.axis_code, a.name FROM bibliography_axis_links l LEFT JOIN research_axes a ON a.id = l.axis_id WHERE l.bibliography_id = 240061;
SELECT v.id, v.axis_primary_code, v.axes_secondary FROM v3_references v JOIN bibliography_entries b ON b.id = 240061
 WHERE LOWER(REPLACE(v.doi, 'https://doi.org/', '')) = LOWER(REPLACE(b.doi, 'https://doi.org/', ''));
SELECT t.axis_code AS theme, a.axis_code AS axe FROM theme_axe x JOIN thematic_axes t ON t.id = x.thematic_axis_id JOIN research_axes a ON a.id = x.research_axis_id ORDER BY 2, 1;

-- 23. Le désaccord signalé : un axis_id de bibliography_axis_links, lu dans research_axes puis dans thematic_axes.
SELECT l.axis_id, COUNT(*) AS liens, MAX(r.name) AS dans_research_axes, MAX(t.name) AS dans_thematic_axes
  FROM bibliography_axis_links l LEFT JOIN research_axes r ON r.id = l.axis_id LEFT JOIN thematic_axes t ON t.id = l.axis_id GROUP BY l.axis_id ORDER BY 1;

-- 24. Fiches peut-être équivalentes : QID, molécules et témoins communs (attendu : 2010373 99 et 16 ; 3030015 0 et 0).
SELECT p.id, p.latin_name, p.wikidata_qid,
       (SELECT COUNT(DISTINCT x.molecule_id) FROM plant_molecules x JOIN plant_molecules y ON y.molecule_id = x.molecule_id WHERE x.plant_id = 3030020 AND y.plant_id = p.id) AS molecules_communes,
       (SELECT COUNT(DISTINCT x.bibliography_entry_id) FROM litterature_liens x JOIN litterature_liens y ON y.bibliography_entry_id = x.bibliography_entry_id
         WHERE x.entite_type = 'couple' AND y.entite_type = 'couple' AND x.entite_id = 3030020 AND y.entite_id = p.id
           AND x.statut IN ('automatique', 'validé') AND y.statut IN ('automatique', 'validé')) AS temoins_communs
  FROM plants p WHERE p.id IN (2010373, 3030015);
```

## Les gestes à ajouter sur le site d'essai

Les deux voies (second service Render, ou site en local) sont décrites plus haut. En plus, facultatif : `JEU_LOCAL_PRIVE`, le chemin d'un fichier déposé en « Secret File » Render ou gardé en local, **jamais dans le dépôt** (`docs/DEPLOIEMENT.md`).

1. **Trajet A, l'oliban.** `/plantes/150008`, écrire une question, puis « Dossier » : nature, taxon et raison, 10 préparations, molécules par source, noms. « Graphe » : la sélection reste. Exclure les lignes B et lire « Après retrait ». Ouvrir le taxon 3030020, « deux » sauts, allumer « Fiches peut-être équivalentes ». Ouvrir un énoncé ; s'il a un axe, l'ouvrir. Revenir par le fil : la vue et la question reviennent. Puis de l'autre bout : `/molecules/840013`. Enfin la myrrhe : épingler 150011 et 1890009, « comparer ces deux fiches ».
2. **Trajet B, le bois d'agar.** `/explorer`, chercher « Aquilaria », puis « 沉香 », « 沈香 », « 香 », « عود » : la graphie intacte, et « aucune fiche ne porte cette graphie ». Avec le jeu privé : le bloc « jeu local privé (non publié) », à part. Puis « Dhūpana », « fumigation » : des énoncés publics, ouvrables. « Boisé », « amaderado » ne doivent mener à aucune matière.
3. **Trajet C, comparer.** 3030020 et 2010373 ; 150008 et 30014. Lire l'unité, le périmètre et la phrase en tête.
4. **Retour** par le navigateur et par le fil, depuis une page d'axe comprise : la question est toujours là.
5. **Un export de chaque** : SVG, JSON, le fil en Markdown et en JSON ; avec le jeu privé, « JSON, essai privé », et vérifier que le JSON ordinaire n'en contient rien.
6. **Le bandeau** : « + jeu local privé » s'y ajoute quand le fichier est chargé.
