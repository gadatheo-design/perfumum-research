# Rapport du lot N2 — identités : fusions, fiches d'espèce, LOTUS par taxon

Branche `claude/adoring-turing-8hkzpr`, partie de `main` (`6b4de42`, lot N1 fusionné) le 15.12.2026. Pull request « Lot N2 — identités ». Non fusionnée.

**Une migration**, avec son retour :
- `deploy/schema/migrations/2026-12-15-lot-n2-identites.sql` crée trois tables, sans clé étrangère : `fusions`, `nettoyage_cles` et `plante_rattachements` ;
- `deploy/schema/migrations/2026-12-15-lot-n2-identites-retour.sql` les retire.

Elle est à jouer sur TiDB **avant** la fusion de la pull request (voir la marche à suivre).

**Rien n'a été lancé sur la vraie base.** Les scripts ont tourné sur la base de test, avec des données synthétiques ; les décisions de Ted n'y trouvent aucune de leurs fiches, ce qui est attendu. La marche à suivre de Ted est à la fin.

## En bref

- **Les décisions de Ted** sont rangées telles quelles dans `deploy/nettoyage/n2/` : dix fichiers, avec des identifiants et des noms de fiches du site, rien d'autre. Elles ne sont ni recalculées ni élargies.
- **Le moteur** `deploy/nettoyage/fusionner.mjs` sait fusionner deux fiches d'une même table (plantes, molécules, recettes, articles, matières) et supprimer une fiche. Il s'appuie sur la carte des références du lot N1.
  - Pour une fusion, toutes les références sont redirigées : clés simples, liens à type, identifiants en texte, tables des lots L2 et L3 comprises. Les journaux, eux, ne bougent pas.
  - Une ligne qui existe déjà pour la fiche gardée reste et se complète ; la ligne redirigée est archivée, puis retirée.
  - Les champs vides de la fiche gardée sont complétés. Un identifiant externe différent est noté.
  - Tout passe par `archive_valeurs` (origine « nettoyage-N2 ») avant d'être écrit. Il y a une transaction par fusion, et relancer ne fait rien de plus.
- **Cinq scripts** lisent ces décisions : `n2-fusions`, `n2-creations`, `n2-rattachements`, `n2-suppressions` et `n2-recettes-orphelines`.
  - `--liste` est le mode par défaut ; `--appliquer` écrit.
  - Une fiche citée absente est refusée et signalée, sans rien écrire.
- **Les adresses des fiches absorbées** répondent par une redirection permanente (301) vers la fiche gardée. C'est le cas pour `/plantes/:id`, `/molecules/:id`, `/recette/:id` et `/matieres-premieres/:id`.
- **La fiche plante** dit « Variété de X » ou « Matière tirée de X ». Une espèce liste ses variétés et ses matières. Un lien « Composition rapportée pour l'espèce (LOTUS) » mène à la fiche de l'espèce, sans recopier les couples.
- **LOTUS n'écrit que sur une fiche par taxon** : la fiche cible du fichier de Ted, sinon la fiche lue, fusions suivies. L'aperçu dit les couples par fiche cible et les QID sautés.
- **Les lectures bloquées** :
  - au démarrage, un lot resté « en cours » passe à « interrompu » ;
  - « Abandonner » ferme une lecture qui n'est pas finie ;
  - « Appliquer » refuse toute lecture qui n'est pas « fini ».

## Commit par commit

| Commit | Ce qui est fait | Vérification | Résultat |
|---|---|---|---|
| `4676c0a` Décisions de Ted | Les dix fichiers de l'annexe, recopiés tels quels (tabulations) dans `deploy/nettoyage/n2/`. | Compte des lignes et des champs de chaque fichier. | 34 molécules, 48 recettes, 60 matières, 40 articles, 45 plantes, 18 créations, 174 rattachements (123 variétés, 51 matières), 6 suppressions, 11 molécules disparues, 78 QID. Chaque ligne a le nombre de champs de son en-tête. |
| `9ef01cc` Migration et carte | Migration et retour ; schéma Drizzle (`drizzle/schema-modules/nettoyage.ts`). La carte connaît les nouvelles tables : `plante_rattachements` (deux clés vers `plants`), `fusions` et `nettoyage_cles` (journaux), et le type « couple » de `litterature_liens` (plante et molécule). `docs/donnees/carte-des-references.md` : les tableaux sont maintenant tirés de la carte. Le test de la carte lit `deploy/nettoyage/` en entier, sous-dossiers compris. | `server/nettoyage-n2-migration.test.ts` (5 tests), `server/nettoyage-carte.test.ts`, `pnpm carte-des-references --verifier`. | 14 tests passent ; la carte est à jour ; la migration est jouée par `pnpm test:db:load`. |
| `085113b` Test du moteur (rouge) | `server/nettoyage-n2-base.test.ts` ; `server/test-support/nettoyageLignes.ts` copie une ligne de la base de test synthétique. | Lancé avant le moteur. | Échec : le module n'existe pas. |
| `2c9190d` Moteur | `deploy/nettoyage/fusionner.mjs` ; `restituer()` sait remettre une fiche qui existe encore (option `remplacer`). | `pnpm test:nettoyage` | 7 cas N2 et 8 cas N1 passent. |
| `4f09232` Test des scripts (rouge) | `server/nettoyage-n2-scripts.test.ts` : les décisions sont données au script par le test. | Lancé avant les scripts. | Échec : les scripts n'existent pas. |
| `12561af` Scripts | `n2-commun.mjs`, `n2-fusions.mjs`, `n2-creations.mjs`, `n2-rattachements.mjs`, `n2-suppressions.mjs`, `n2-recettes-orphelines.mjs`. | `pnpm test:nettoyage`, puis chaque script en `--liste` sur la base de test. | 22 tests passent. En `--liste`, rien n'est écrit et chaque décision est refusée ou signalée, faute de fiche : la base de test est synthétique. |
| `2924c6b` Test de la redirection (rouge) | `server/fiches-absorbees.test.ts`. | Lancé avant le module. | Échec : le module n'existe pas. |
| `674876e` Redirection 301 | `server/_core/fichesAbsorbees.ts`, monté après l'API et avant le repli de l'application ; lecture de `fusions` vérifiée sur la base de test. | `server/fiches-absorbees.test.ts`, `server/nettoyage-n2-base.test.ts`. | 9 et 8 tests passent. |
| `00fba97` Test des rattachements (rouge) | Un cas de `server/nettoyage-n2-scripts.test.ts`. | Lancé avant la procédure. | Échec. |
| `3329fc8` Rattachements affichés | `server/db/rattachements.ts`, procédure publique `plants.rattachements`, composant `RattachementsPlante`, inséré sous la famille dans `PlantDetail.tsx`. | `pnpm test:nettoyage`. | 23 tests passent. |
| `d9c82d5` Tests LOTUS par taxon et lectures bloquées (rouges) | `server/litterature-lotus-taxon.cas.ts`, joué par `server/litterature-base.test.ts` après les cas du lot L3 ; `server/lecture-lotus-erreurs.test.ts` (action « Abandonner »). | Lancés avant le correctif. | 6 échecs unitaires ; les cas sur base échouent aussi. |
| `cac4880` LOTUS par taxon, lectures bloquées | `server/litterature/lotusParTaxon.ts` ; `planDuLotus` y passe les énoncés ; `preparerApplication` n'accepte que « fini » ; `interrompreLotsEnCours()` au démarrage ; `abandonnerLecture()` et la mutation `litterature.lotus.abandonner` ; la page `/admin/bibliographie/lotus` (bouton « Abandonner », section « une fiche par taxon », « Appliquer » seulement sur une lecture finie). | `pnpm test:litterature`, `server/lecture-lotus-erreurs.test.ts`. | 46 cas sur base passent, dont ceux du lot L3 ; 20 tests unitaires passent. |
| `f6083e3` Inventaire et tables lues | `docs/admin/procedures-publiques.tsv` (une ligne : `plants.rattachements`) ; `docs/donnees/tables-lues-par-main.tsv`. | `pnpm inventaire:procedures`, `pnpm tables-lues`. | Faits. |

## Vérifications de fin

| Contrôle | Résultat |
|---|---|
| `pnpm test` | 178 fichiers, 2 279 tests passent, 1 ignoré (celui des scripts perdus, comme avant). |
| `pnpm test:nettoyage` (N1 et N2) | 23 tests N2 et 8 tests N1 passent. |
| `pnpm test:sources` | 52 tests passent. |
| `pnpm test:litterature` | 46 tests passent. |
| `pnpm test:smoke` | 128 tests passent. |
| `pnpm test:standalone` | 158 tests passent (garde-fou, garde de l'administration). |
| `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` | Sur une base à l'échelle rechargée : 65 tests passent, 1 ignoré (le même qu'avant ce lot). Aucune lecture publique au-dessus de 2 Mo, `plants.rattachements` compris. |
| `pnpm check` | Aucune erreur. |
| `pnpm build:standalone` | Construit. |
| `pnpm fil-ariane --verifier`, `pnpm rubriques --verifier`, `pnpm redirections --verifier` | À jour : 413 pages, 7 rubriques et 197 pages, 205 redirections. |
| `pnpm carte-des-references --verifier`, `pnpm tables-lues --verifier` | À jour. |

## Comment le moteur décide

**Ce qu'une fusion redirige.** Elle redirige toute référence de la carte qui vise la table, sauf les journaux : `analytics_events`, `modification_history`, `descriptor_link_audit_log`, `fusions` et `nettoyage_cles`. Les journaux gardent la trace d'une fiche disparue, et `archive_valeurs` n'est jamais touchée. Les tables L2 et L3 sont redirigées comme les autres :
- `enonces` : sujet et objet ;
- `rapprochements_proposes` ;
- `entrees_notion`, `document_entree_liens` et `enonce_entree_liens` ;
- `litterature_liens` : entité, couple, `plant_id` et `molecule_id` ;
- `litterature_lotus_lectures` et `litterature_lotus_enonces` ;
- `litterature_file`, `litterature_lots` et `litterature_fiches`.

**Quand une ligne existe déjà pour la fiche gardée.** Le moteur la reconnaît, dans cet ordre :
1. par une clé unique de la base qui contient la colonne redirigée (lue dans `information_schema`) ;
2. sinon, par la clé de doublon de la carte du lot N1, une paire sans ordre pour `molecule_synergies` ;
3. sinon, pour une table de liens, par une ligne identique hors id et dates.

La ligne existante reste. Ses champs vides reçoivent ceux de la ligne redirigée, après archive. La ligne redirigée est archivée, puis retirée.

**Les cas particuliers.**
- Une paire qui deviendrait (g, g), comme une synergie entre les deux fiches fusionnées, est archivée puis retirée.
- Une fiche qui se désignerait elle-même voit sa référence vidée, après archive. C'est le cas d'une recette dont la parente était la recette absorbée.

**Les champs de la fiche gardée.**
- Un champ vide (NULL, texte vide, liste ou objet JSON vide) reçoit la valeur de l'absorbée.
- Le moteur ne touche jamais à l'id, au nom ou au titre, ni aux dates de création et de modification.
- Le profil radar 50 × 6 est la valeur par défaut, pas une mesure (CLAUDE.md). Le moteur le traite comme vide et reprend les six valeurs de l'absorbée si elle en a de vraies.
- Les identifiants externes suivis :
  - `wikidata_qid`, `gbif_id`, `itis_id`, `pow_id`, `ncbi_tax_id`, `europeana_id`, `iucn_id` pour les plantes ;
  - `pubchem_cid`, `cas_number`, `inchi_key`, `chebi_id`, `coconut_id`, `wikidata_qid` pour les molécules ;
  - `doi`, `isbn`, `issn`, `pmid`, `arxiv_id`, `wikidata_qid` pour les articles ;
  - `wikidata_qid` pour les recettes et les matières.

  S'ils diffèrent, la fiche gardée garde le sien. L'autre est écrit dans le journal et dans `fusions.raison`.

**Les cas de qualité.** Les cas ouverts (`open`, `reviewed`) que la fusion règle passent à `accepted` (l'état fermé de la table), après archive :
- `cas_conflict` pour un CAS qui n'est plus porté que par une molécule ;
- `bibliography_duplicate` pour un DOI qui n'est plus porté que par une fiche.

**La suppression d'une fiche.** Une ligne de lien est archivée puis retirée. Les liens sont :
- les tables de catégorie « liaison » de la carte ;
- `litterature_liens`, les lectures et énoncés LOTUS, `litterature_file`, `document_entree_liens` et `enonce_entree_liens`.

Toute autre ligne (une matière, une recette, un énoncé de Ted, un rapprochement) garde la ligne. Sa référence passe sur la fiche de report, avec le même règlement des conflits, ou elle est vidée. Une colonne obligatoire sans report fait refuser la suppression. Les matières passent avant les plantes : la matière 120061 garde ainsi, dans l'archive, la plante 1020004 qu'elle désignait.

**Restituer.** `restituer(conn, idArchive)` remet une ligne retirée. Avec `{ remplacer: true }`, il remet aussi une fiche gardée telle qu'elle était avant la fusion. Le test le vérifie pour les deux fiches et pour un couple retiré.

## Le site

- **Redirection.**
  - `server/_core/fichesAbsorbees.ts` traite seulement un GET ou un HEAD sur `/plantes/:id`, `/molecules/:id`, `/recette/:id` ou `/matieres-premieres/:id`. Le suffixe (`/dossier`) et la requête sont gardés.
  - Les chaînes de fusions sont suivies. Un résultat, trouvé ou non, est gardé dix minutes.
  - Sans la table `fusions`, tout passe.
  - Les articles n'ont pas de page publique à eux : il n'y a pas d'adresse à rediriger.
  - La redirection vaut pour une adresse chargée dans le navigateur. Un lien interne suivi dans l'application ne repasse pas par le serveur. Mais les liens internes viennent de la base, et la fusion les a redirigés.
- **Rattachements.**
  - `plants.rattachements` est publique. Elle rend au plus 200 lignes par liste, avec le total.
  - Elle donne le parent direct, l'espèce au bout de la chaîne et le nombre de couples LOTUS de l'espèce. Sur une espèce, elle donne ses variétés et ses matières.
  - Choix : le lien « Composition rapportée pour l'espèce (LOTUS) » ne s'affiche que si l'espèce a des couples LOTUS. Il mène à la fiche de l'espèce, et rien n'est recopié.
  - Chaque matière garde sa propre composition.
  - Le dessin de la page ne change pas : quelques lignes de texte sous la famille.
- **LOTUS.**
  - `server/litterature/lotusParTaxon.ts` lit `deploy/nettoyage/n2/n2-lotus-cibles.tsv` depuis le dossier de travail du service (`/app` dans l'image ; le Dockerfile copie `deploy/`).
  - Une cible « E07 » se lit dans `nettoyage_cles`. Si la clé manque, le QID est sauté et le message dit de lancer `n2-creations`.
  - Sans le fichier, l'aperçu et l'application refusent, au lieu d'écrire sur toutes les fiches d'un taxon.
  - Les cas du lot L3 passent sans changement : leur QID n'est pas dans le fichier, et chaque lecture ne lit qu'une fiche.

## Attendu sur la copie du 14.12 (d'après l'annexe)

- Fusions : 34 molécules, 48 recettes, 60 matières, 40 articles, 45 plantes.
- Créations : 18 fiches d'espèce, E01 à E18. Chacune a au moins une matière rattachée, d'où sa catégorie.
- Rattachements : 174, soit 123 variétés et 51 matières.
- Suppressions : 6 fiches, dont 1020004 avec report sur E07, et la matière 120061.
- Recettes orphelines : 44 lignes à rediriger (8 molécules) et 121 à retirer (3 molécules).
- LOTUS : 5 QID sans cible (Q1064573, Q1267255, Q15577996, Q156537, Q81214).
  - Le fichier attend 1 767 couples nouveaux pour les QID qu'il liste, dont 1 207 sur les fiches E01 à E18.
  - Les autres QID (une seule fiche lue) font le reste de l'estimation de Cowork : environ 4 900 couples au total.

**Annexe relue.** Les décisions ont été croisées entre elles. Aucune incohérence :
- aucun rattachement, aucune cible LOTUS ni aucun report ne cite une fiche absorbée ou supprimée ;
- aucune plante n'est rattachée deux fois ;
- aucune ligne de recette n'est redirigée vers une molécule absorbée.

**Aucune décision n'a été écartée.** Une fiche citée qui n'existerait plus sur la vraie base est refusée par le script et signalée dans sa sortie.

## Ce qui n'a pas pu être vérifié

- **Les scripts sur la vraie base, et sur TiDB.** Le premier `--liste` de Ted le montrera, et il n'écrit rien. Les décisions citent des identifiants de la vraie base, absents de la base de test synthétique.
- **Le nombre de couples LOTUS par fiche cible** sur une vraie lecture. Il sera dans l'aperçu (étape 7 de la marche à suivre).
- **`docker build`**, laissé à l'intégration continue.

## Ce qui reste ouvert, relevé hors périmètre

- La règle 3 (une nouveauté inactive tant que sa variable n'est pas définie) n'a pas été appliquée à deux changements demandés par le brief :
  - le passage des lots « en cours » à « interrompu » au démarrage ;
  - la redirection 301.

  Le premier corrige un état resté faux. La seconde ne fait rien tant que `fusions` est vide.
- Les procédures de reclassement des molécules (`deleteMisclassified`, `reclassifyToRawMaterial`, `reclassifyAllBatch`) suppriment encore des lignes au lieu de les rediriger. Ce point était déjà relevé au lot N1.
- La ligne N1 du tableau des lots de `CLAUDE.md` est passée à « Fusionné » dans ce lot.

## Requêtes à rejouer sur une copie de la vraie base

```sql
-- Après la migration : les trois tables, vides.
SELECT COUNT(*) FROM fusions; SELECT COUNT(*) FROM nettoyage_cles; SELECT COUNT(*) FROM plante_rattachements;
-- Après les fusions : une ligne par couple appliqué, par table.
SELECT table_nom, COUNT(*) FROM fusions GROUP BY table_nom;
-- Ce que le lot a archivé, par table et par raison.
SELECT table_nom, LEFT(raison, 40) AS raison, COUNT(*) FROM archive_valeurs WHERE origine = 'nettoyage-N2' GROUP BY 1, 2 ORDER BY 3 DESC;
-- Aucune référence ne vise une fiche absorbée (exemple pour les plantes).
SELECT COUNT(*) FROM plant_molecules pm JOIN fusions f ON f.table_nom = 'plants' AND f.absorbe_id = pm.plant_id;
-- Les fiches d'espèce créées.
SELECT c.cle, p.id, p.name, p.category, p.validation_status FROM nettoyage_cles c JOIN plants p ON p.id = c.ligne_id ORDER BY c.cle;
-- Les rattachements par type.
SELECT type, COUNT(*) FROM plante_rattachements GROUP BY type;
-- Les lignes de recettes encore orphelines (11 molécules du lot N1) : 0 attendu.
SELECT molecule_id, COUNT(*) FROM molecules_recettes WHERE molecule_id IN (4, 5, 6, 7, 30009, 90048, 210005, 660002, 1110027, 810022, 810043) GROUP BY 1;
```

## Marche à suivre de Ted (Shell de Render)

Chaque commande se lance depuis le Shell du service, comme `deploy/verifier-tidb.mjs` : la connexion est celle de `DATABASE_URL`. Chaque script est en `--liste` par défaut et n'écrit rien. Coller chaque sortie à Cowork.

1. **Sauvegarde.** Faire un export de la base avant tout.
2. **Contrôle d'intégrité**, avant :
   ```bash
   node deploy/nettoyage/controle-integrite.mjs
   ```
3. **La migration du lot**, sur TiDB, avant de fusionner la pull request : jouer `deploy/schema/migrations/2026-12-15-lot-n2-identites.sql` (son retour : `…-identites-retour.sql`).
4. **Les fusions**, famille par famille, en `--liste` :
   ```bash
   node deploy/nettoyage/n2-fusions.mjs --famille=molecules
   ```
   ```bash
   node deploy/nettoyage/n2-fusions.mjs --famille=recettes
   ```
   ```bash
   node deploy/nettoyage/n2-fusions.mjs --famille=matieres
   ```
   ```bash
   node deploy/nettoyage/n2-fusions.mjs --famille=articles
   ```
   ```bash
   node deploy/nettoyage/n2-fusions.mjs --famille=plantes
   ```
5. **Puis `--appliquer`**, dans le même ordre : molécules, recettes, matières, articles, plantes.
   ```bash
   node deploy/nettoyage/n2-fusions.mjs --famille=molecules --appliquer
   ```
   (de même pour `recettes`, `matieres`, `articles`, `plantes`)
6. **Créations, rattachements, suppressions, recettes orphelines**, dans cet ordre, chacun en `--liste` puis `--appliquer` :
   ```bash
   node deploy/nettoyage/n2-creations.mjs
   ```
   ```bash
   node deploy/nettoyage/n2-creations.mjs --appliquer
   ```
   ```bash
   node deploy/nettoyage/n2-rattachements.mjs
   ```
   ```bash
   node deploy/nettoyage/n2-rattachements.mjs --appliquer
   ```
   ```bash
   node deploy/nettoyage/n2-suppressions.mjs
   ```
   ```bash
   node deploy/nettoyage/n2-suppressions.mjs --appliquer
   ```
   ```bash
   node deploy/nettoyage/n2-recettes-orphelines.mjs
   ```
   ```bash
   node deploy/nettoyage/n2-recettes-orphelines.mjs --appliquer
   ```
   Les rattachements et les suppressions lisent les clés E01 à E18 : ils attendent `n2-creations --appliquer`. Sinon ils s'arrêtent ou refusent, et le disent.
7. **Contrôle d'intégrité**, après :
   ```bash
   node deploy/nettoyage/controle-integrite.mjs
   ```
8. **LOTUS.** Sur `/admin/bibliographie/lotus`, ouvrir l'« Aperçu » de la lecture et coller à Cowork le résumé « Une fiche par taxon » : les couples par fiche cible et les QID sautés. Seulement ensuite, « Appliquer ». Une lecture restée « interrompu » se reprend ou s'abandonne ; « Appliquer » n'accepte qu'une lecture « fini ».

Un script rend le code 3 s'il a refusé ou signalé une décision, et le code 4 si `n2-rattachements` s'est arrêté : rien n'est alors écrit.
