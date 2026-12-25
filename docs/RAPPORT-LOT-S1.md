# Rapport du lot S1 — les énoncés visibles (24.12)

Branche `claude/project-thread-oxo40i`, partie de `main` (`d8efc41`, lot R1 fusionné) le 24.12.2026. Pull request #40, « Lot S1 — les énoncés visibles », mise à jour le 25.12 après la fusion du lot R4 (section « Mise à jour du 25.12 »).

**La migration n'a pas changé** depuis le 24.12 : `deploy/schema/migrations/2026-12-24-lot-s1-enonces.sql` est la version finale.

**Rien n'a été lancé sur la vraie base.** Les tests ont tourné sur des bases locales (MySQL 8 et TiDB v8.5.0, conteneurs), avec des énoncés synthétiques aux noms inventés. Rien des notes de Ted n'entre dans le dépôt, le rapport ou les tests. Les chiffres « attendus » sont ceux du brief (copie du 20.12) ; ils ne sont pas recomptés ici.

## Ce qui reste à Ted, dans l'ordre

1. Appliquer `deploy/schema/migrations/2026-12-24-lot-s1-enonces.sql` sur TiDB, **avant** la fusion.
2. Relire et fusionner la pull request, puis attendre la fin du déploiement.
3. Dans le Shell de Render : `node deploy/sources/s1-justifications-archivees.mjs` (liste), puis la même commande avec `--appliquer`.
4. `node deploy/sources/s1-publier-enonces.mjs` (liste), puis `--appliquer`. Le même geste existe dans `/admin/sources/enonces` (« Appliquer la règle »).
5. Remplir `deploy/sources/correspondance-etiquettes-axes.tsv` (un code AX1 à AX12 par étiquette), le faire entrer dans `main`, attendre le déploiement : le site lit le fichier de l'image.
6. Dans `/admin/sources/rapprochements`, lancer « Proposer les articles cités par les sources », puis « Proposer les axes d'après les étiquettes », et décider.
7. Regarder `/enonces`, une fiche plante (le portrait en tête de page), un article, un axe.

Tant que l'étape 4 n'est pas faite, aucun énoncé n'est public : `/enonces` dit « Aucun énoncé n'est encore public ».

## Mise à jour du 25.12

La #39 (lot R4) a été fusionnée dans `main` le 25.12 (`b1520bc`). Trois commits : `b595a554`, la fusion ; `65d2e3d6`, les tests en échec ; `70eddbf1`, le code.

### Fusion de `main`, conflit par conflit

| Fichier | Résolution |
|---|---|
| `CLAUDE.md` | Les règles et les lignes des deux lots, R4 puis S1 ; la ligne N4e dit « fusionnée le 21.12 » ; la ligne R4 dit fusionnée le 25.12 |
| `client/src/App.tsx`, `server/routers.ts`, `vitest.config.ts` | Les deux jeux de routes, de routeurs et de suites |
| `client/src/components/VoletsDesLiens.tsx` | Les volets des deux lots, un seul ouvert à la fois |
| `shared/relations.ts` | Les deux extensions d'`adresseDe`, et la règle « énoncé réservé, sauf public » |
| `shared/pourquoi.ts` | Sans conflit : l'union des deux listes blanches |
| `docs/plan-du-site.tsv` | **495 lignes** (492, plus une du lot R4 et deux du lot S1). Redirections, rubriques et fil d'Ariane refaits par leurs commandes |
| `docs/donnees/tables-lues-par-main.tsv`, `docs/admin/procedures-publiques.tsv`, carte des références | Refaits par leurs commandes, pas fusionnés à la main |
| `server/standalone-garde-fou.test.ts` | Les deux blocs, R4 puis S1 |
| `server/echelles.test.ts` | Un test du lot R4 attendait qu'un énoncé n'ait pas d'adresse ; il attend maintenant `/enonces/:id` |

### Les énoncés dans le portrait

- **Pour un visiteur**, le portrait lit `enonces.parObjet` et place chaque énoncé public dans la couronne de son échelle, en trait N, avec le sigle de son pont accepté en détail. Un clic ouvre la carte publique, qui mène à `/enonces/:id`. Sans échelle : « au bord ». Un pont candidat ou un énoncé masqué n'y est jamais.
- **Pour l'administration**, l'écart 9 du rapport R4 est corrigé : `sourcesTed.enonces.parFiche` rend aussi `enonces`, tous les énoncés reliés à la fiche par un pont, avec ou sans article. L'onglet « Littérature » lit toujours `articles`, inchangé.
- **Témoins** : les notices publiques d'un énoncé sont ses témoins ; `enonces.parObjet` les rend (identifiant, titre, année). Exclure un article retire donc aussi son appui à l'énoncé. Un énoncé sans article est sa propre ligne (table `enonces`), sans témoin.
- **Exports : les énoncés y sont inclus**, puisqu'ils sont publics. Le SVG et le JSON portent leur trait N et le sigle de leur pont, ceux « au bord » compris. L'export d'un administrateur contient aussi ce que lui seul voit : énoncés masqués et ponts candidats, avec le sigle P. À savoir avant de le partager.
- **La convention publiée** (`/lire-une-figure`) suit : le groupe s'appelle « Énoncés du projet », et le trait N n'est plus dit « administration seulement ».
- **Limite** : 200 énoncés au plus par fiche pour un visiteur ; au-delà, la page écrit le nombre placé et le total.
- `figures.portrait` ne change pas : elle ne porte aucun énoncé.

### Vérifications rejouées

| Vérification | Résultat |
|---|---|
| `pnpm test` (dont `acces-reserve`, plan du site, fil d'Ariane, liens internes, `lot-r1-appels-admin`, convention des échelles) | 210 fichiers, 2 615 réussis, 1 ignoré |
| `pnpm check` | 0 erreur |
| `pnpm build:standalone` | construit |
| `lot-s1-base`, `lot-r4-base`, `lot-r1-base`, `relations-voisins` | 84 sur 84, sur MySQL 8 ; les deux premières aussi sur TiDB v8.5.0, 42 sur 42 |
| `pnpm test:smoke` (champs sensibles, fiches et plantes masquées compris) | 153 sur 153 |
| `pnpm test:standalone` (garde-fou complet et garde de l'administration) | 184 sur 184, dont le cas ajouté au bloc R4 : un énoncé public dans sa couronne pour un visiteur, sa carte publique au clic, un public sans échelle au bord ; ni l'énoncé masqué, ni le pont candidat |
| `pnpm test:poids`, base à l'échelle | 66 réussis, 1 ignoré |
| `pnpm inventaire:procedures` | refait |
| Lecture à l'œil, énoncés inventés, 1 280 et 390 px | les énoncés dans leurs couronnes, « au bord » en dessous, aucun défilement de côté |

Pas rejouées : `test:sources`, `test:litterature`, `test:nettoyage` et la suite d'intégration entière, absentes de la demande. **Pas vérifié** : la fiche 150008 elle-même (vraie base) ; ses trois énoncés reliés doivent apparaître pour un administrateur.

## Migration

- `deploy/schema/migrations/2026-12-24-lot-s1-enonces.sql` ; retour arrière : `2026-12-24-lot-s1-enonces-retour.sql`.
- Trois colonnes sur `enonces` : `publique` (0 par défaut), `publie_le`, `publie_par`. Trois index : `enonces_publique_idx`, `enonces_objet_ref_idx`, `rapprochements_proposes_cible_idx` (les deux derniers étaient relevés au lot R1).
- La vue `relations` refaite : une seule branche change, un énoncé « porte sur » aussi un axe ou un thème. Elle ne filtre rien : ce sont les procédures qui filtrent.
- Aucune donnée écrite, aucune table nouvelle. Le fichier se rejoue sans effet.
- Vérifié sur TiDB v8.5.0 : migration jouée deux fois, retour joué deux fois. Le nombre de lignes de la vue est le même par table d'origine, sauf `rapprochements_proposes` qui gagne les ponts vers un axe ou un thème.

## La règle de visibilité

Un énoncé est public si `publique = 1`. La règle du 24.12 publie tous les énoncés sauf les rejetés et ceux masqués à la main.

| | Visiteur | Administration |
|---|---|---|
| Énoncé public (statut, niveau de preuve, confiance compris) | oui | oui |
| Énoncé non publié, masqué ou rejeté | non : NOT_FOUND | oui, avec son état |
| Pont accepté (V) vers plante, molécule, axe, thème | oui, sauf si la fiche est masquée | oui |
| Pont accepté vers un lieu-période | le nom seulement, dans la fiche de l'énoncé, sans lien | oui |
| Pont accepté « Contexte » ou « Terme » | non | oui |
| Pont proposé (P) ou rejeté | jamais | oui, marqué |
| Notice de la bibliographie | oui, sauf une fiche masquée | oui |
| Document de travail | jamais | oui |
| Texte des sources (`sources_texte`), clé entière, import, auteur de la publication | jamais | oui |
| Lien vers l'espace de notes écrit dans un autre champ | retiré du texte | oui |
| Énoncés voisins (même sujet, même objet, calculés D) | les publics seulement | tous |
| Publier, relier, délier, proposer | jamais (401 sans session, 403 sans rôle) | oui |

Masqué à la main : `publique = 0` et `publie_par` renseigné ; la règle n'y touche plus. Rejeter un énoncé le masque du même geste. Revenir sur un rejet ne le republie pas : il faut le publier.

## Procédures

| Procédure | Accès | Rôle |
|---|---|---|
| `enonces.liste` | publique | `/enonces` : 50 par page, 200 au plus ; filtres échelle, statut, type de relation, axe, thème, recherche ; chaque liste de filtres avec ses comptes |
| `enonces.carte` | publique | un énoncé public, ses ponts, ses axes et thèmes, ses notices, ses voisins publics |
| `enonces.parObjet` | publique | les énoncés publics d'une plante, d'une molécule, d'un article, d'un axe (ses thèmes compris) ou d'un thème |
| `relations.voisins`, `relations.pourquoi` | publiques, modifiées | un visiteur y voit les énoncés publics par leur pont accepté ; `pourquoi` rend aussi les champs publics de l'énoncé |
| `sourcesTed.enonces.bilan` | administration | le bilan en tête de `/admin/sources/enonces` |
| `sourcesTed.enonces.publier`, `apercuRegle`, `appliquerRegle` | administration | un énoncé, ou la règle ; `appliquerRegle` refuse si le compte annoncé a changé |
| `sourcesTed.enonces.chercherCibles`, `relier`, `delier`, `creerNotice` | administration | relier à la main ; créer la notice d'un DOI depuis OpenAlex |
| `sourcesTed.rapprochements.proposerArticles`, `proposerAxes` | administration | n'écrivent que des propositions « Candidate » |
| `sourcesTed.enonces.list`, `decider`, `sourcesTed.rapprochements.decider` | administration, modifiées | filtre « publics / masqués » ; décider une proposition d'article, d'axe ou de thème |

`docs/admin/procedures-publiques.tsv` est refait : six lignes nouvelles, trois publiques et trois réservées (les mutations n'y figurent pas).

## Les deux scripts

`--liste` par défaut (n'écrit rien) ; `--appliquer` archive chaque ligne dans `archive_valeurs`, puis écrit, en une transaction. Relancés, ils sont sans effet.

| Script | `--liste` attendu, d'après le brief (copie du 20.12, 328 énoncés) |
|---|---|
| `s1-justifications-archivees.mjs` | « Justifications à rétablir : 9. », puis une ligne par énoncé avec le texte actuel et le texte archivé ; « laissées : 0 » |
| `s1-publier-enonces.mjs` | « Énoncés à publier : 325 (À vérifier 284, Canonique 21, Candidate 20). » ; « Déjà publics : aucun » ; « Laissés masqués : Rejetée 3 » |

Depuis l'import du lot N4d, la base compte 432 énoncés : le second compte sera plus grand, d'une centaine. Le nombre exact est celui qu'affiche `--liste`. Un énoncé dont l'archive ne garde pas de texte de plus de 20 caractères est listé et laissé tel quel.

## Commit par commit

Les tests ont été poussés d'abord, seuls et en échec, avant la migration et le code (règle 9).

- **`d686396`, tests d'abord.** `server/lot-s1.test.ts` (sans base : liens des notes retirés, règle, plan, client), `server/lot-s1-migration.test.ts` (le fichier SQL, son retour, le schéma Drizzle), `server/lot-s1-base.test.ts` (26 cas sur base : lectures en visiteur puis en administrateur, écritures, propositions, scripts). Un défaut du premier a été corrigé ensuite : son contrôle des colonnes comptait aussi les noms d'index.
- **`2c3dd0d`, migration.** Voir plus haut. `drizzle/schema-modules/sources-ted.ts` suit.
- **`3e06448`, lectures publiques.** `server/db/enoncesPublics.ts` porte la règle de visibilité à un seul endroit ; `server/routers/enonces.ts` ; `shared/enonces.ts`, `shared/relations.ts`, `shared/pourquoi.ts`. `server/test-support/champs-sensibles.ts` : `sources_texte`, `sujet_sur_le_site` et `objet_sur_le_site` deviennent des champs sensibles, et une procédure publique ne lit `enonces` qu'avec la condition `publique = 1`.
- **`cac70ff`, écritures et propositions de l'administration.** Un seul moteur pour accepter une proposition et relier à la main (`server/sources/rapprochements.ts`, `liensEnonces.ts`). Un sujet ou un objet ne reçoit qu'un pont accepté ; un axe, un thème ou un lieu-période se relie au « contexte », un article est un appui. Accepter un article crée sa notice si elle manque.
- **`05bc659`, scripts et fichier des étiquettes.** Neuf étiquettes, codes vides.
- **`9a6b9b8`, pages.**
  - `/enonces` et `/enonces/:id` ; deux lignes au plan du site (494) ; fil d'Ariane et page de rubrique refaits depuis le plan.
  - La carte d'un énoncé s'ouvre pour tous : publique pour un visiteur, complète pour l'administration. « comparer » marche entre énoncés publics.
  - Fiches plante et molécule : le groupe « Énoncés du projet » de « Liens et provenance » ouvre la carte. Page d'un article : « Énoncés qui s'appuient sur cet article ». Page d'un axe : onglet « Énoncés », par thème, puis « Reliés à l'axe directement ».
  - Administration : bilan, règle avec son compte, filtre « publics / masqués », publier ou masquer, relier et délier (aussi dans la carte), deux boutons de recherche dans les rapprochements.
- **`b112af6`, garde-fou et tables refaites.** Sept tests Chromium ; carte des références, tables lues, inventaire des procédures.
- **`241f24b`** : le nom des deux boutons.
- **« la taille des sous-titres »** : sur la fiche d'un énoncé, les sous-titres étaient plus grands que le titre (vu sur une capture).
- **Derniers commits** : ce rapport et `CLAUDE.md`.

## Vérifications du 24.12, avant la fusion de `main`

| Vérification | Résultat |
|---|---|
| `pnpm test` | 208 fichiers, 2 572 réussis, 1 ignoré (celui d'avant le lot) |
| `pnpm check` | 0 erreur |
| `pnpm build:standalone` | construit |
| `server/lot-s1-base.test.ts` | 26 sur 26, sur MySQL 8 et sur TiDB v8.5.0 |
| `lot-r1-base`, `relations-voisins` | 35 sur 35, 7 sur 7 |
| `pnpm test:smoke` (champs sensibles, fiches et plantes masquées compris) | 153 sur 153 |
| `pnpm test:sources` | 73 sur 73 |
| `pnpm test:litterature` | 57 sur 57 |
| `pnpm test:nettoyage` | 120 sur 120 |
| `pnpm test:standalone` (Chromium) | 175 sur 175 (garde-fou 166, dont 7 nouveaux ; garde de l'administration 9). Après la retouche des sous-titres, seuls les blocs R1 et S1 ont été rejoués : 12 sur 12 |
| `pnpm test:poids`, base à l'échelle | 66 réussis, 1 ignoré. Cette base n'a pas d'énoncé : le poids des trois lectures nouvelles (moins de 2 Mo) est contrôlé dans `lot-s1-base` |
| `pnpm test:integration`, hors garde-fou, garde de l'administration et poids (lancés à part) | 954 réussis, 180 en échec, 14 ignorés. Sur `main` (`d8efc41`), même commande : 929 réussis, 179 en échec, les mêmes cas (des tests qui attendent des données réelles). Le 180e, `champs-sensibles`, vient du garde-fou lancé en même temps sur le même serveur MySQL : ce test lit le journal général, commun à toutes les connexions, et y a vu des lectures de `users`. Relancé seul : 5 sur 5 |
| `acces-reserve`, plan du site, fil d'Ariane, liens internes, `lot-r1-appels-admin` | verts (dans `pnpm test`) |

**Un échec en intégration continue, après l'ouverture de la pull request.** Le dernier test du garde-fou (filtre des masqués) a échoué dans un lancement sur deux du même commit. Cause : tous les tests qui suivent le balayage des pages partagent l'adresse 127.0.0.1, donc 300 requêtes par quart d'heure ; les tests du lot, en fin de fichier, atteignaient ce plafond (la marge était relevée au rapport R1). Reproduit en épuisant ce compte avant le filtre : même échec ; avec une adresse propre au bloc S1 (`X-Forwarded-For`, comme le balayage), 7 sur 7. Le site n'est pas en cause et le limiteur n'a pas changé.

## EXPLAIN

Script jetable, hors du dépôt : 432 énoncés synthétiques, un pont et un appui chacun, écrits puis annulés dans une transaction. Le SQL des trois lectures est capté pendant un appel réel (23 requêtes), puis rejoué sous `EXPLAIN` sur MySQL 8 et TiDB v8.5.0.

- **MySQL** : `enonces_publique_idx` pour la liste, ses comptes et ses filtres ; `rapprochements_proposes_uq` pour les ponts ; les clés primaires pour le reste.
- **TiDB** : ponts d'un objet par `rapprochements_proposes_cible_idx` (le nouvel index) ; ponts d'un énoncé par `rapprochements_proposes_uq` ; lecture complète d'`enonces` pour la liste, car presque toutes les lignes sont publiques. À quelques centaines d'énoncés, cette lecture ne coûte rien ; à revoir au-delà de quelques milliers.
- **Temps** : liste complète avec ses filtres, 38 ms sur MySQL et 100 ms sur TiDB ; carte, 14 et 27 ms (une machine de test, à titre indicatif).

## Écarts avec le brief, et choix à connaître

1. **`/enonces` est la même page pour tous.** L'administration y voit aussi la liste publique ; les énoncés masqués, les candidats et le texte des sources sont dans `/admin/sources/enonces` et dans la carte complète.
2. **Un thème n'a pas de page** : il s'affiche sans lien. L'axe qui le porte mène à `/axes-recherche/:code`.
3. **Un pont accepté « Contexte » ou « Terme » n'est pas montré au visiteur.** Le brief ne les nomme pas.
4. **`publie_par` vaut 0** quand la règle publie, par le script ou par le bouton. Le compte de l'administrateur est dans la raison de l'archive.
5. **Une notice créée** depuis OpenAlex suit le lot L3 : clé `l3-…`, méthode « S ». Ses requêtes comptent dans le budget du jour de la littérature.
6. **Une proposition d'article sans notice** garde son DOI ou son PMID ; la notice n'est créée qu'à l'acceptation.
7. **Portrait du lot R4 : clos le 25.12.** La pull request #39 est dans `main` ; les énoncés entrent dans le portrait (section « Mise à jour du 25.12 »).

## Ce qui n'a pas pu être vérifié

- **La vraie base** : aucun compte du brief n'est recompté. Les requêtes ci-dessous le font sur une copie.
- **Les vrais textes** : la recherche des DOI et PMID, et le retrait des liens de notes, n'ont vu que des textes inventés. Un lien d'une forme inattendue dans un champ public d'un vrai énoncé (justification, conditions) est à chercher avec la requête 9 avant de publier.
- **OpenAlex en vrai** : les réponses sont simulées dans les tests.
- **L'image Docker** : construite par le workflow à la poussée, pas ici. Le garde-fou n'a tourné que sur MySQL.

## Ce qui reste ouvert (hors périmètre, non corrigé)

- La recherche sémantique des axes.
- Lieux-périodes et documents de travail restent réservés.
- Une page publique des termes (7 lignes, 40 propositions « Terme »).
- La publication des fiches RAR et de leurs mentions.

## Requêtes à rejouer sur une copie de la vraie base

Lecture seule, après la migration. Attendus : copie du 20.12 (328 énoncés ; 432 depuis le lot N4d).

```sql
SET NAMES utf8mb4;
-- 1. Par statut (Canonique 21, Candidate 20, À vérifier 284, Rejetée 3) et état public
SELECT statut, publique, COUNT(*) AS n FROM enonces GROUP BY statut, publique ORDER BY statut, publique;
-- 2. Ce que la règle publierait (325)
SELECT COUNT(*) AS a_publier FROM enonces WHERE statut <> 'Rejetée' AND publique = 0 AND publie_par IS NULL;
-- 3. Ponts par type et statut (Taxon 27 et 9, Molécule 23 et 13, Lieu-période 8 et 1)
SELECT cible_type, statut, COUNT(*) AS n FROM rapprochements_proposes
 WHERE objet_table = 'enonces' AND statut IN ('Acceptée', 'Candidate') GROUP BY cible_type, statut ORDER BY cible_type, statut;
-- 4. Énoncés avec un pont accepté (45), avec un pont accepté ou candidat (48)
SELECT COUNT(DISTINCT IF(statut = 'Acceptée', objet_id, NULL)) AS acceptes, COUNT(DISTINCT objet_id) AS acceptes_ou_candidats
  FROM rapprochements_proposes WHERE objet_table = 'enonces' AND statut IN ('Acceptée', 'Candidate')
   AND cible_type IN ('Taxon', 'Molécule', 'Lieu-période');
-- 5. Énoncés avec une notice (213), avec un document (301)
SELECT (SELECT COUNT(DISTINCT enonce_id) FROM enonce_entree_liens) AS avec_notice,
       (SELECT COUNT(DISTINCT enonce_id) FROM enonce_document_liens) AS avec_document;
-- 6. Sans aucun lien (22)
SELECT COUNT(*) AS sans_lien FROM enonces e
 WHERE NOT EXISTS (SELECT 1 FROM rapprochements_proposes r WHERE r.objet_table = 'enonces' AND r.objet_id = e.id AND r.statut = 'Acceptée')
   AND NOT EXISTS (SELECT 1 FROM enonce_entree_liens l WHERE l.enonce_id = e.id)
   AND NOT EXISTS (SELECT 1 FROM enonce_document_liens d WHERE d.enonce_id = e.id);
-- 7. Échelles (Moléculaire 104, Matière 75, Espace 38, Corps 38, Objet 33, vide 40)
SELECT NULLIF(echelle, '') AS echelle, COUNT(*) AS n FROM enonces GROUP BY 1 ORDER BY n DESC;
-- 8. Justifications d'un seul caractère (9 avant le script, 0 après)
SELECT COUNT(*) AS courtes FROM enonces WHERE CHAR_LENGTH(TRIM(justification)) = 1;
-- 9. Liens vers l'espace de notes : dans le texte des sources (301), et dans un champ public (le site les retire à l'affichage)
SELECT SUM(sources_texte LIKE '%notion.%') AS dans_les_sources,
       SUM(CONCAT_WS(' ', assertion, sujet, objet, justification, conditions, mecanisme, effet_olfactif, extrait) LIKE '%notion.%') AS dans_un_champ_public
  FROM enonces;
-- 10. Axes et thèmes (12, 27, 27)
SELECT (SELECT COUNT(*) FROM research_axes) AS axes, (SELECT COUNT(*) FROM thematic_axes) AS themes, (SELECT COUNT(*) FROM theme_axe) AS themes_ranges;
```
