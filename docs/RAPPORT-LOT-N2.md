# Rapport du lot N2 — identités : fusions, fiches d'espèce, LOTUS par taxon

Branche `claude/adoring-turing-8hkzpr`, partie de `main` (`6b4de42`, lot N1 fusionné) le 15.12.2026. Pull request « Lot N2 — identités ». Non fusionnée.

**Une migration**, avec son retour :
- `deploy/schema/migrations/2026-12-15-lot-n2-identites.sql` crée trois tables, sans clé étrangère : `fusions`, `nettoyage_cles` et `plante_rattachements` ;
- `deploy/schema/migrations/2026-12-15-lot-n2-identites-retour.sql` les retire.

Elle est à jouer sur TiDB **avant** la fusion de la pull request (voir la marche à suivre).

**Suite N2 bis (16.12)** : le retrait de l'application LOTUS, interrompu en production, se reprend. Voir « Reprise du retrait ». Pull request « N2 bis — reprise du retrait LOTUS », partie de `main` (`36918ab`, lot N2 fusionné par la pull request #22).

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
- **Les compléments du 16.12**, d'après le rapport du lot N1 :
  1. les trois journaux (`analytics_events`, `modification_history`, `descriptor_link_audit_log`) ne se redirigent jamais ; le moteur les écarte par une liste écrite, en plus de la carte ;
  2. les reclassements de molécules (`deleteMisclassified`, `reclassifyToRawMaterial`, `reclassifyAllBatch`) refusent, même un administrateur, avec la phrase des fusions désactivées ; leurs boutons sont grisés. `dataCleanup.updateMolecule` passe en `adminProcedure` ;
  3. un script de plus, `n2-references-orphelines`, vide (NULL), après archive, les références « signaler » du lot N1 qui visent une fiche absente ; la fiche reste ;
  4. une fusion d'articles ne redirige jamais un lien dont le `bibliography_id` existe dans `bibliography_sources` ; `n2-fusions` dit le résultat de la vérification.
- **LOTUS a déjà été appliqué en production** (deuxième et troisième compléments du 16.12), selon l'ancienne règle d'une fiche par lecture :
  - un script de plus, `n2-lotus-retrait`, défait cette application **avant** les fusions. Il archive puis retire les liens de méthode A, les couples qu'ils ont créés et les fiches l3- que plus rien ne désigne. Les couples d'avant et les lectures restent. Le retrait du lot L3 ne convient pas (voir plus bas) ;
  - son `--liste` donne ce que Ted doit retrouver : 33 376 couples, 72 907 liens, 5 123 fiches l3- (moins celles désignées ailleurs), et `plant_molecules` maintenant et après le retrait (64 860 → 31 484) ;
  - l'écart entre la lecture (47 376 couples, 91 582 liens) et l'application (33 376, 72 907) est expliqué plus bas. Une cause est corrigée : OpenAlex ne relisait pas les DOI d'une page tronquée ;
  - l'aperçu de l'application par taxon dit désormais ce qu'il écarte ou réunit, en couples, et pourquoi ; il dit aussi combien de fiches l3- existent déjà et seront reprises par leur DOI. L'application compte les couples restés sans fiche ;
  - `n1-fiches-test` retire avec une fiche de test le cas de `data_quality_remediation_cases` qui est seul à la désigner (plantes 2340002, 2340003, 2340004 en production) ; le contrôle d'intégrité ne compte plus les articles comme fiches de test.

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
| `e4f2eaf` Rapport et consignes | Ce rapport ; `CLAUDE.md` (N1 fusionné, ligne et règles du lot N2). | — | — |
| `89f1da7` Test des reclassements et d'`updateMolecule` (rouge) — compléments, point 2 | Trois procédures ajoutées à la liste de `server/fusions-desactivees.test.ts` ; un cas pour `updateMolecule`. | Lancé avant le correctif. | 4 échecs. |
| `ff8196a` Reclassements désactivés, `updateMolecule` réservée | `server/routers/data-cleanup.ts` : les trois reclassements refusent avant toute lecture de la base (leur code reste, pour mémoire) ; `updateMolecule` en `adminProcedure` (aucune page ne l'appelle). `/admin/reclassify-molecules` : boutons « Tout reclassifier », « Déplacer » et la corbeille grisés, la phrase affichée. | `server/fusions-desactivees.test.ts`, `server/acces-reserve.test.ts`. | 25 tests passent. |
| `8dc8080` Journaux — point 1 | `JOURNAUX` dans `fusionner.mjs`. Le test du moteur écrit une ligne dans chacun des trois journaux et vérifie qu'elle garde l'identifiant absorbé. | `server/nettoyage-n2-base.test.ts`. | Le test passait déjà : la règle tenait par la carte (`descriptor_link_audit_log` est hors carte, les deux autres y sont « journal »). La liste écrite la rend indépendante de la carte. |
| `e5c4562` Test des liens vers `bibliography_sources` (rouge) — point 4 | Un cas du test du moteur : l'identifiant de l'article absorbé existe aussi dans `bibliography_sources`. | Lancé avant le correctif. | Échec. |
| `3196792` Liens vers `bibliography_sources` | Le moteur vérifie chaque article absorbé ; si son identifiant est dans `bibliography_sources`, les lignes de `bibliography_entity_links` qui le portent restent, et le journal le dit. `n2-fusions` donne, pour les articles, le nombre vérifié et ceux qui y figurent. | `server/nettoyage-n2-base.test.ts`, `server/nettoyage-n2-scripts.test.ts`. | 18 tests passent. |
| `4d93427` Test des références orphelines (rouge) — point 3 | `server/nettoyage-n2-references.test.ts`, ajouté à `DB_DEPENDENT_TESTS` et à `pnpm test:nettoyage`. | Lancé avant le script. | Échec : le module n'existe pas. |
| `a8718ff` `n2-references-orphelines` | `deploy/nettoyage/n2-references-orphelines.mjs`. | Le test, puis le script en `--liste` sur la base de test. | 3 tests passent ; en `--liste`, rien à vider sur la base de test. |
| `fef56c5` Tables lues | `docs/donnees/tables-lues-par-main.tsv` refait : le nouveau script lit des tables. Ce commit est arrivé après la poussée de `a8718ff`, qui faisait échouer `server/nettoyage-carte.test.ts` : la poussée a précédé `pnpm test`, contre la règle 6. | `pnpm test`. | Le test de la carte passe (9 sur 9). |
| `f12c4f7` Tests du deuxième complément (rouges) | `server/nettoyage-n2-lotus-retrait.test.ts` (nouveau, ajouté à `DB_DEPENDENT_TESTS` et à `pnpm test:nettoyage`) : une application finie et une interrompue, une lecture, un lot de méthode B, des fiches l3- seule, réunie par le lot L2, désignée par un lien B, d'avant ; une application en cours arrête le script. `server/nettoyage-base.test.ts` : une plante de test désignée seulement par un cas de qualité ; un article au titre « … Triangle test ». `server/litterature-lotus-taxon.cas.ts` : fiches l3- reprises. | Lancés avant le correctif. | 5 échecs ; le module de retrait n'existe pas. |
| `a107688` Fiches de test | `n1-fiches-test.mjs` : quand seuls des cas de `data_quality_remediation_cases` désignent une fiche de test, ils sont archivés puis retirés avec elle, dans la même transaction. `controle-integrite.mjs` : `bibliography_entries` sort de la recherche des noms de test (`SANS_NOM_DE_TEST`). | `server/nettoyage-base.test.ts`. | Passe. |
| `138fa11` Fiches l3- reprises | `fiches_l3_reprises` dans l'aperçu de LOTUS et sur la page. | `pnpm test:litterature`. | Passe. |
| `7506c0e` `n2-lotus-retrait` | `deploy/nettoyage/n2-lotus-retrait.mjs` et `tools/essai-retrait-lotus.mjs` (refuse une base qui ne finit pas par `_test`). | Le test ; l'essai à l'échelle. | 4 tests passent. Voir « Le retrait de l'application LOTUS ». |
| `e9d40da` Test des écarts de LOTUS (rouge) — troisième complément | L'aperçu doit compter, en couples, ce qu'il écarte ou réunit ; l'application, les couples restés sans fiche. | Lancé avant le correctif. | 2 échecs. |
| `4fb9456` Écarts de LOTUS | `ecarts` dans l'aperçu (couples lus, sans référence, QID sauté, réunis, ni DOI ni fiche, à risque OpenAlex, plantes au plafond) et sur la page ; `couples_sans_fiche` dans les comptes de l'application et sa ligne « fin ». | `pnpm test:litterature`. | 46 cas passent. |
| `78871a9` Essai du retrait | `--ecrire-seulement` dans `tools/essai-retrait-lotus.mjs`. | — | Sert à l'essai du retrait L3. |
| `8a828c1` Test du total de `plant_molecules` (rouge) | Le `--liste` du retrait doit donner le total avant et après. | Lancé avant le correctif. | 1 échec. |
| `ac19f85` Total de `plant_molecules` | `plantMolecules: { avant, lotus, apres }` dans la sortie et une ligne dans le journal. | Le test. | 4 tests passent. |
| `2437ab3` Test d'une page tronquée (rouge) | `server/openalex-client.test.ts` : 100 DOI demandés, 101 œuvres trouvées, 100 rendues. | Lancé avant le correctif. | Échec : le centième DOI est dit introuvable. |
| `13badef` Page tronquée relue | `getWorksByDoi` : quand `meta.count` dépasse les œuvres rendues, les DOI absents de la page sont relus seuls. | `server/openalex-client.test.ts`. | 25 tests passent. |

## Vérifications de fin

Relancées le 16.12 après les trois compléments, sur le dernier commit, la base de test rechargée avant chaque suite.

| Contrôle | Résultat |
|---|---|
| `pnpm test` | 178 fichiers, 2 284 tests passent, 1 ignoré (celui des scripts perdus, comme avant). |
| `pnpm test:nettoyage` (N1 et N2) | 33 tests passent, dont ceux du retrait de LOTUS et des références orphelines. |
| `pnpm test:sources` | 52 tests passent. |
| `pnpm test:litterature` | 48 tests passent. |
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

## Le retrait de l'application LOTUS et l'écart de production (compléments du 16.12)

### Pourquoi pas le retrait du lot L3

Le retrait de `/admin/bibliographie/controle` (lot L3) a été essayé sur la base à l'échelle, sur une application synthétique de la taille de la production : 73 000 liens, 47 000 couples, 5 123 fiches l3-. Il ne convient pas, pour quatre raisons :
1. **Les liens restent**, au statut « retiré ». Or la nouvelle application compte comme « déjà posé » tout lien de méthode A, quel que soit son statut (`etatDesCouples`), et la clé unique de `litterature_liens` refuserait un second lien identique : l'application par taxon ne reposerait rien sur les fiches gardées.
2. **Les fiches l3- restent**, et leurs lignes de `litterature_fiches`.
3. **Tout se fait en une transaction, dans une requête HTTP.**
4. **Il est trop lent à cette taille.** Pour chaque couple, il envoie une requête qui porte tous les identifiants de liens du lot (`id NOT IN (…)`, 73 000 paramètres) : 47 000 fois. Son aperçu, à lui seul, n'avait pas fini au bout de 10 minutes ; l'essai a été arrêté.

### `n2-lotus-retrait`

Ce qui suit décrit la version du lot N2. Elle n'était pas reprenable : le lot N2 bis l'a réécrite (voir « Reprise du retrait »).

`deploy/nettoyage/n2-lotus-retrait.mjs`, `--liste` puis `--appliquer` :
- il s'arrête, sans rien écrire, si une application LOTUS est « en cours » ;
- il vise toutes les applications LOTUS finies, interrompues ou en échec ;
- **liens** : ceux de méthode A de ces lots, aux statuts « automatique », « proposé » ou « retiré », avec leurs jugements. Un lien « validé » ou « rejeté » par un administrateur reste, et il est compté ;
- **couples** : ceux que ces liens ont créés (`couple_cree = 1`). Un couple reste si sa source n'est plus « LOTUS (Wikidata) » (il existait avant, ou a été repris) ou si un autre lien A, hors de ces lots, le soutient ;
- **fiches l3-** : celles que ces lots ont créées (`litterature_fiches`). Une fiche reste si autre chose la désigne (d'après la carte), une réunion du lot L2 (`entrees_notion`) par exemple, ou un lien d'une autre méthode ; le journal dit par quoi ;
- chaque ligne est archivée d'abord (origine « nettoyage-N2 »), par paquets de 500 ; une relance ne fait rien de plus ;
- les lectures (`litterature_lotus_*`) et les lots restent : la nouvelle application en a besoin.

Son `--liste` donne, avant d'écrire, ce que Ted doit retrouver : les liens par statut, les couples créés (33 376 attendus), les fiches l3- (5 123, moins celles désignées ailleurs) et `plant_molecules` maintenant (64 860, dont 33 376 de LOTUS) et après le retrait (31 484 attendus). Un écart à ces nombres se signale à Cowork avant `--appliquer`.

**Essai à l'échelle** (base `perfumum_echelle_test`, 3 782 plantes, 31 484 couples d'avant) : `--liste` en 7,6 s ; `--appliquer` en 24,2 s, 73 000 liens, 46 929 couples (71 soutenus par un autre lien projeté), 5 123 fiches retirés ; une relance, 0,0 s et rien. Lancé ensuite par la ligne de commande, comme Ted le fera, sur l'application synthétique de l'essai du retrait L3 : 73 000 liens, 47 000 couples, 5 123 fiches, en 35 s.

### L'écart entre la lecture et l'application

Sur la copie du 14.12, la lecture donnait 47 376 couples à créer avec au moins une référence à DOI et 91 582 liens (couple, DOI) ; l'application en a créé 33 376 et 72 907 (70 % et 80 %). Le code de l'application (`server/litterature/lotusEnMasse.ts`, `executerApplication`, `poserLiensA`) n'a ni plafond ni page oubliée dans la base ; une panne d'OpenAlex ou un budget épuisé aurait mis le lot « en échec », et il est « fini ». Ce qui écarte des couples sans le dire, dans l'ordre où je le crois le plus fort :
1. **Les DOI inconnus d'OpenAlex.** Un DOI qu'OpenAlex ne connaît pas ne donne pas de fiche ; ses énoncés sont passés. Ils n'étaient comptés que dans `dois_introuvables` (des DOI, pas des couples) et dans le journal du lot. Un couple dont aucun DOI n'a de fiche est perdu.
2. **Une page tronquée** (corrigé, `13badef`). `getWorksByDoi` demande 100 DOI par appel et lit une page de 100 œuvres. Quand un DOI est porté par deux œuvres dans OpenAlex, ce qui arrive, la réponse dépasse 100 : les DOI restés hors de la page étaient dits introuvables, et gardés 30 jours comme tels dans le cache. Combien, je ne peux pas le dire d'ici.
3. **Une œuvre sans titre** : `ficheDepuisOpenAlex` ne crée pas de fiche ; même effet (`references_sans_fiche`).
4. **Deux DOI d'une même œuvre** donnent une seule fiche l3- (la clé est l'identifiant OpenAlex) : deux liens (couple, DOI) deviennent un lien (couple, fiche). Cela réduit les liens, pas les couples.
5. **Une seule lecture.** L'application lit les énoncés d'un seul lot de lecture ; si les chiffres de Cowork réunissent les deux lectures (100 940 énoncés contre 99 460), la seconde, restée « en cours », n'a rien apporté.
6. **Le plafond de la lecture** : 3 000 énoncés par plante (`LIMITE_LOTUS_PAR_PLANTE`). Il ne joue pas entre la lecture et l'application, mais une plante au plafond a une liste peut-être incomplète.

Ce que Ted peut regarder, en lecture seule, pour trancher entre 1, 2 et 3 :
```sql
SELECT id, etat, comptes FROM litterature_lots WHERE nature = 'lotus-application';
SELECT action, COUNT(*) FROM litterature_lot_journal WHERE lot_id IN (SELECT id FROM litterature_lots WHERE nature = 'lotus-application') GROUP BY action;
```
`comptes.dois_introuvables` et `comptes.references_sans_fiche` disent les DOI et les énoncés perdus.

**Ce qui change pour l'application par taxon :**
- l'aperçu a une section « Ce que l'application écarte ou réunit, et pourquoi », en couples : couples lus ; écartés faute de référence, par un QID sauté, faute de DOI et de fiche ; réunis sur la fiche du taxon (pas une perte) ; à risque, qui ne tiennent qu'à des DOI à lire dans OpenAlex ; plantes lues au plafond ;
- l'application compte `couples_sans_fiche`, les couples dont aucune référence n'a donné de fiche, dans ses comptes et dans la ligne « fin » de son journal ;
- les DOI d'une page tronquée sont relus seuls.

### La seconde lecture

Restée « en cours » : au premier démarrage du service avec ce lot, elle passe « interrompu » (`interrompreLotsEnCours`). Sur `/admin/bibliographie/lotus`, le bouton « Abandonner » la passe ensuite « abandonné ». « Appliquer » ne l'accepte pas.

## Reprise du retrait (lot N2 bis, 16.12)

Le lot N2 est fusionné dans `main` (pull request #22). Cette suite part de `main` (`36918ab`), sur la même branche, et sa pull request s'appelle « N2 bis — reprise du retrait LOTUS ». Aucune migration. **Rien n'a été lancé sur la vraie base.**

### Ce qui s'est passé en production

Le brief rapporte un premier `--appliquer` arrêté en route, puis des passages qui annoncent 72 907 liens, 33 376 couples, 44 360 couples dont 12 876 de LOTUS, 5 123 fiches, et n'écrivent rien. Le contrôle compte ensuite `litterature_liens` à 0 et `litterature_fiches` à 0.

**Un seul passage de l'ancien script ne peut pas laisser cet état.** Il retirait dans l'ordre : les couples, puis les liens, puis les fiches. Arrêté au milieu des couples, il aurait laissé tous les liens. Or ils sont tous partis.

**Deux passages ont tourné en même temps.** Je l'ai rejoué sur la base à l'échelle avec l'ancien script (celui de `main`), sur une application synthétique de la taille de la production (64 860 couples, dont 33 376 de LOTUS, 72 907 liens, 5 123 fiches l3-). Un passage A a été lancé, puis un passage B pendant que A retirait les couples. B a imprimé :
- liens 72 907 ;
- couples créés 33 376, dont 784 à retirer ;
- `plant_molecules` : 42 860, dont 11 376 de LOTUS ;
- fiches 5 123 à retirer ;
- écrit : 0 couple, 11 000 liens, 0 fiche.

A a fini le reste. À la fin, il restait 31 530 couples (31 484, plus 46 que soutiennent les liens projetés de la base à l'échelle), 0 lien, 0 ligne de `litterature_fiches`, et aucune ligne archivée deux fois.

**Où le résumé lisait 72 907 et 5 123.** L'ancien `executer` comptait tout au début du passage, avant d'écrire, puis imprimait ses propres écritures :
- « Liens de méthode A : automatique 72 907 » est le compte par statut, lu au début ;
- « Couples créés par l'application : 33 376 » est le nombre des couples des liens `couple_cree = 1`, lu au début ;
- « à retirer 0 » vient de la vérification par paquets, faite plus tard, quand l'autre passage avait déjà retiré les couples ;
- « 44 360 couples avant, dont 12 876 » est le total lu au début ;
- « Fiches l3- … 5 123 » vient de `litterature_fiches`, lue au début ;
- « Écrit : 0 » donne les écritures de ce passage seul.

Le résumé mêlait donc l'état du début et ce que ce passage avait écrit, pendant qu'un autre passage écrivait. Désormais, il dit « Au début de ce passage », puis recompte la base à la fin (« À la fin de ce passage »).

**L'état probable de la production.** Les liens ne partaient qu'une fois les couples d'un passage retirés. Tous les liens sont partis, donc un passage a fini ses couples. La base est donc très probablement revenue à 31 484 couples, sans couple LOTUS, comme le message de Ted (« le retrait a fini ») le laisse entendre. Le `--liste` le dira. Pour le vérifier sans rien écrire :
```sql
SELECT COUNT(*), SUM(source = 'LOTUS (Wikidata)') FROM plant_molecules;
SELECT table_nom, COUNT(*) FROM archive_valeurs WHERE origine = 'nettoyage-N2' AND raison LIKE 'retrait de l''application LOTUS%' GROUP BY 1;
```
Si le retrait a fini, l'archive porte 72 907 liens, 33 376 couples, 5 123 lignes de `litterature_fiches` et 5 123 fiches. Les fiches l3- que quelque chose désigne, et qui sont donc gardées, n'y figurent pas.

### Pourquoi un passage pouvait sembler arrêté, et la parade

| Cause possible | Ce qui l'établit | Parade dans le script |
|---|---|---|
| **Deux `--appliquer` en même temps** | La relecture ci-dessus. | Un verrou : `--appliquer` ouvre un lot « retrait-lotus-n2 » (`litterature_lots`), qui donne signe de vie à chaque paquet (`comptes.battement`). Un autre passage vivant depuis moins de 5 minutes arrête le script (code 3), sans rien écrire. Un passage muet depuis plus longtemps est tenu pour arrêté, marqué « interrompu », et repris. Si deux passages s'ouvrent à la même seconde, le plus récent cède (« abandonné »). `--liste` le signale : ses nombres bougent pendant qu'un autre passage écrit. |
| **Le silence** | L'ancien script n'imprimait rien avant la fin. Sa vérification des fiches envoyait une requête par lien qui désigne une fiche, soit des dizaines de milliers à la taille de la production. | Une ligne par paquet : la table, les lignes archivées et retirées, le total. La même ligne s'écrit dans le journal du lot de retrait (`litterature_lot_journal`), qu'on peut lire depuis la base. Les fiches libres se vérifient par paquets de 500. |
| **Le Shell de Render fermé** | Fermer l'onglet, ou une session qui expire, envoie SIGHUP au processus. Un déploiement remplace l'instance. | `--appliquer --fond` relance le passage détaché, sa sortie dans `/tmp/n2-lotus-retrait-<date>.log`, et rend la main. En `--appliquer`, SIGHUP est ignoré. Un déploiement l'arrête quand même : ne pas déployer pendant le retrait. Dans tous les cas, relancer la même commande reprend. |
| **La connexion perdue** (TiDB, réseau) | Pas observé en production ; provoqué sur TiDB 8.5.0 par `KILL TIDB` pendant un passage. | Connexion en keep-alive (`commun.mjs`). Après une connexion perdue (`PROTOCOL_CONNECTION_LOST`, `ECONNRESET`, `ETIMEDOUT`…), la connexion est rouverte et le paquet rejoué, jusqu'à 5 fois, avec une attente croissante. Un conflit (verrou, interblocage, erreurs 8022, 9007… de TiDB) se rejoue sur la même connexion. Un paquet coupé est annulé en entier : le rejouer n'écrit rien deux fois. |
| **La taille d'une transaction** | Pas la cause : l'ancien script faisait déjà une transaction par paquet de 500. | Une transaction par paquet de 200 lignes (`--paquet=N`, 500 au plus). |
| **Des statistiques périmées** | Trouvé pendant l'essai : juste après l'écriture en masse, `litterature_liens` disait une cardinalité de 1 pour ses index. L'optimiseur lisait alors toute la table pour chaque couple : le comptage dépassait 160 s, et a été arrêté. | Les sous-requêtes par couple passent par `FORCE INDEX (litterature_liens_plante_idx)` : 2,8 s, que les statistiques soient à jour ou non, sur MySQL comme sur TiDB. |

### Ce que fait le script maintenant

`deploy/nettoyage/n2-lotus-retrait.mjs` (`--liste` par défaut, `--appliquer`, `--appliquer --fond`, `--paquet=N`, `--json`). Pour les lots « lotus-application » d'avant le lot N2 (finis, interrompus ou en échec), il traite, dans cet ordre :
1. **Les liens** de méthode A de ces lots, aux statuts « automatique », « proposé » et « retiré », avec leurs jugements. Ils sont pris par paquets, dans l'ordre de leur identifiant. Un lien validé ou rejeté reste.
2. **Les couples de source « LOTUS (Wikidata) » qu'aucun lien ne soutient.** Un lien soutient un couple s'il est automatique ou validé et qu'il n'est pas un lien visé : il est d'une autre méthode, ou de méthode A hors de ces lots.
   - Les couples se retrouvent par leur source, et non plus par leurs liens. C'est ce qui rend la reprise possible : une fois les liens partis, ils restent trouvables.
   - Un couple d'une autre source n'est jamais touché.
   - La condition est relue dans la transaction de chaque paquet.
   - Le contrôle 38 l'a établi en production : les 31 484 couples d'avant ont tous une autre source.
3. **Les fiches l3-** que ces lots ont créées, que plus rien ne désigne d'après la carte (journaux et provenance mis à part).
   - Elles se retrouvent d'abord par `litterature_fiches`.
   - Sinon, par l'archive de `litterature_fiches` (`archive_valeurs`, `$.lot_id`).
   - Sinon, pour un lot dont ni l'une ni l'autre ne garde trace, par leur date de création, entre le début et la fin du lot.
   - Une fiche désignée reste, et le résumé dit par quoi (par exemple `entrees_notion.bibliography_entry_id`, pour une fiche réunie au lot L2).

Chaque ligne est archivée d'abord (origine « nettoyage-N2 »). Les lectures et les lots restent.

**Refus** (code 3, rien d'écrit) :
- une application LOTUS est « en cours » ;
- un autre passage du retrait est vivant ;
- **une application « par taxon » existe**. La règle par la source retirerait aussi ses couples. L'application par taxon met désormais « une fiche par taxon » dans la note de son lot, dès qu'elle est préparée (`server/litterature/lotusEnMasse.ts`). Le script la reconnaît à cette note, ou à `couples_sans_fiche` dans ses comptes.

### Commit par commit (N2 bis)

| Commit | Ce qui est fait | Vérification | Résultat |
|---|---|---|---|
| `f2d6d53` Test de la reprise (rouge) | `server/nettoyage-n2-lotus-reprise.test.ts` (ajouté à `DB_DEPENDENT_TESTS` et à `pnpm test:nettoyage`), sept cas : un passage coupé après les liens qui finit à la relance ; l'état de production (liens et provenance archivés, couples sans lien, une fiche réunie) ; les fiches retrouvées par les dates du lot ; le refus après une application par taxon ; le verrou ; un paquet par transaction, imprimé et journalisé ; une connexion perdue au milieu d'un paquet. | Lancé avant le correctif. | 7 échecs. |
| `74f4594` Test de la note « par taxon » (rouge) | `server/litterature-lotus-taxon.cas.ts` : le lot d'une application par taxon le dit dans sa note. | Lancé avant le correctif. | 1 échec, 45 cas passent. |
| `0341a7e` Note « par taxon » | `preparerApplication` : « … — une fiche par taxon (lot N2) ». | `server/litterature-base.test.ts`. | 46 cas passent. |
| `aabe169` Retrait reprenable | Le script réécrit (voir plus haut) ; `lireOptionsN2` connaît `--paquet=N` et `--fond` ; keep-alive dans `ouvrir()` ; le vieux test nettoie aussi les lots de retrait ; `docs/donnees/tables-lues-par-main.tsv` refait. | Les deux suites du retrait, `server/litterature-base.test.ts`, `pnpm test`, le script en ligne de commande. | 11 tests du retrait passent, dont les 4 du lot N2 inchangés ; 46 cas ; 2 284 tests. |
| `261d12f` Index imposé | `FORCE INDEX` sur les sous-requêtes par couple et par fiche ; un signe de vie entre deux étapes ; l'arrêt « autre passage » dit quand relancer si ce passage a été tué. | Essai à l'échelle, statistiques périmées ; les deux suites. | 2,8 s au lieu de plus de 160 s ; 11 tests passent. Aucun test ne fige le plan d'une requête : seul l'essai le vérifie. |
| `c74588a` Essai : état de production | `tools/essai-retrait-lotus.mjs --etat-production[=20500]` laisse l'état décrit par le brief. | Essais ci-dessous. | — |

### Essais à l'échelle

Base `perfumum_echelle_test` (3 782 plantes, 31 484 couples d'avant, 113 460 liens projetés de la méthode « echelle »). L'application synthétique a la taille de la production : 33 376 couples, 72 907 liens, 5 123 fiches l3-. Commande :
```bash
node tools/essai-retrait-lotus.mjs --couples=33376 --liens=72907 --fiches=5123 --etat-production
```
Elle laisse l'état décrit par le brief : liens et provenance retirés, 20 500 couples retirés, 44 360 couples, dont 12 876 de LOTUS.

| Essai | MySQL 8.0.46 | TiDB 8.5.0 |
|---|---|---|
| `--liste` sur l'état de production | 1,4 s : 0 lien ; 12 876 couples LOTUS, dont **12 855 à retirer** (sans lien) et 21 soutenus par des liens projetés de la base à l'échelle (la production n'a aucun lien d'une autre méthode) ; 5 123 fiches l3- retrouvées par l'archive, toutes à retirer ; 31 505 couples attendus après. | 1,8 s, mêmes nombres. |
| `--appliquer` tué (`kill -9`) en route | Après 6 paquets (1 200 couples). Relancé aussitôt : arrêt « un autre passage --appliquer tourne », code 3. | Après 26 paquets (5 200 couples). |
| Relance, 5 minutes plus tard (signe de vie vieilli dans la base) | 21,8 s : 11 655 couples, 5 123 fiches. 31 505 couples à la fin, dont 21 de LOTUS (soutenus). Le lot tué passe « interrompu ». Aucune ligne archivée deux fois. 33 355 couples archivés en tout (20 500 + 1 200 + 11 655). | 9,3 s : 31 505 couples à la fin, rien d'archivé deux fois. |
| Application complète, retrait d'un seul passage | Deux `--appliquer` lancés ensemble : l'un s'arrête (code 3, son lot « abandonné ») ; l'autre retire 72 907 liens, 33 330 couples et 5 123 fiches en 65 s, en 558 paquets journalisés. Il reste 31 530 couples (46 soutenus). | `--paquet=500`, la connexion du script tuée (`KILL TIDB`) pendant les liens : connexion rouverte une fois, paquet rejoué ; 72 907 liens, 33 330 couples, 5 123 fiches en 62 s ; rien d'archivé deux fois. |

Sur la vraie base, sans liens d'une autre méthode, le `--liste` doit annoncer les 12 876 couples que Cowork attend, ou 0 si le second passage a fini. Après le retrait : 31 484 couples, aucun de LOTUS.

### Les mêmes risques ailleurs

- **`n2-fusions`** : une transaction par fusion. Une coupure annule seulement la fusion en cours, et une relance saute celles qui sont faites (table `fusions`). Mais il partage trois des risques :
  - il n'imprime rien avant la fin ;
  - il n'a pas de `--fond` : un Shell fermé l'arrête ;
  - une connexion perdue l'arrête, avec une erreur. Relancer la même commande reprend.

  Rien n'empêche deux passages en même temps. Je ne l'ai pas changé dans cette suite, qui ne porte que sur le retrait. À dire à Ted : **un seul passage à la fois**, et la relance si le Shell se ferme. Sa durée sur la vraie base n'est pas mesurée : la base à l'échelle n'a pas les fiches de Ted.
- **L'application par taxon** tourne dans le service web, et non dans le Shell : fermer le Shell ne la touche pas.
  - Un déploiement ou un redémarrage l'arrête : son lot passe « interrompu » au démarrage.
  - Elle garde une connexion pour tout le passage, sans transaction d'ensemble : une connexion perdue la met « en échec » au milieu.
  - Une nouvelle application de la même lecture compte « déjà là » les liens posés.
  - Un verrou en mémoire empêche deux applications dans le même processus.
  - Le même piège de statistiques périmées peut ralentir son plan, qui lit les couples et les liens par plante. Il n'a pas été mesuré à l'échelle.
  - Une fois qu'elle a tourné, `n2-lotus-retrait` refuse de tourner.

### Vérifications de fin (N2 bis)

Le 16.12, sur le dernier commit, avec la base de test rechargée avant chaque suite.

| Contrôle | Résultat |
|---|---|
| `pnpm test` | 178 fichiers ; 2 284 tests passent, 1 est ignoré (comme avant). |
| `pnpm test:nettoyage` | 40 tests passent : 33, plus les 7 de la reprise. |
| `pnpm test:litterature` | 48 tests passent. |
| `pnpm check` | Aucune erreur. |
| `pnpm build:standalone` | Construit. |
| `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` | Sur une base à l'échelle rechargée, 65 tests passent et 1 est ignoré (le même qu'avant). |
| `pnpm tables-lues --verifier`, `pnpm carte-des-references --verifier` | À jour. |

### Ce qui n'a pas pu être vérifié (N2 bis)

- **La cause de l'arrêt vue par Ted.** Elle n'est pas encore connue. La relecture montre deux passages simultanés, et le tableau donne les autres causes possibles.
- **L'état actuel de la production** : 12 876 couples restants, comme le dit le brief, ou 0, comme la relecture le laisse attendre. Le `--liste` et les deux requêtes ci-dessus le diront.
- **TiDB Cloud Starter**, avec ses propres délais de connexion et le Shell de Render. Les essais ont tourné sur TiDB 8.5.0 en local.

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
- **Les nombres de production du retrait** (33 376, 72 907, 5 123, 31 484) : l'essai à l'échelle les approche avec une application synthétique ; le `--liste` de Ted les montrera.
- **La part de chaque cause de l'écart** (DOI inconnus, page tronquée, œuvres sans titre) : elle ne se lit que dans les comptes et le journal du lot d'application, sur la vraie base. Les requêtes sont données plus haut.
- **`docker build`**, laissé à l'intégration continue.

## Ce qui reste ouvert, relevé hors périmètre

- La règle 3 (une nouveauté inactive tant que sa variable n'est pas définie) n'a pas été appliquée à deux changements demandés par le brief :
  - le passage des lots « en cours » à « interrompu » au démarrage ;
  - la redirection 301.

  Le premier corrige un état resté faux. La seconde ne fait rien tant que `fusions` est vide.
- `n2-references-orphelines` laisse une référence qui vise une fiche absorbée ou supprimée par l'annexe : elle n'existe plus après les fusions et les suppressions, qui l'ont redirigée ou reportée. Si une décision de l'annexe a été refusée (fiche citée absente), ses références restent : elles apparaissent comme « laissées » dans le journal du script.
- Aucune des 49 références « signaler » n'est `NOT NULL` dans le schéma du dépôt ; le script lit la base qu'il vise et signale celles qui le seraient.
- La ligne N1 du tableau des lots de `CLAUDE.md` est passée à « Fusionné » dans ce lot.

## Requêtes à rejouer sur une copie de la vraie base

```sql
-- Avant et après n2-lotus-retrait : 64 860 couples dont 33 376 « LOTUS (Wikidata) », puis 31 484 et 0.
SELECT COUNT(*), SUM(source = 'LOTUS (Wikidata)') FROM plant_molecules;
-- Les liens de méthode A, par statut (72 907 automatiques avant ; 0 après, hors validés ou rejetés).
SELECT statut, COUNT(*), SUM(couple_cree) FROM litterature_liens WHERE methode = 'A' GROUP BY statut;
-- Les fiches l3- (5 123 avant ; après, celles que quelque chose désigne encore).
SELECT COUNT(*) FROM bibliography_entries WHERE entry_key LIKE 'l3-%';
-- Ce que le retrait a archivé, par table.
SELECT table_nom, COUNT(*) FROM archive_valeurs WHERE origine = 'nettoyage-N2' AND raison LIKE '%LOTUS%' GROUP BY 1;
-- N2 bis : les passages du retrait (verrou, comptes, signe de vie) et leur journal, paquet par paquet.
SELECT id, etat, comptes, cree_le, fini_le, note FROM litterature_lots WHERE nature = 'retrait-lotus-n2' ORDER BY id;
SELECT lot_id, objet, COUNT(*) FROM litterature_lot_journal WHERE lot_id IN (SELECT id FROM litterature_lots WHERE nature = 'retrait-lotus-n2') GROUP BY 1, 2;
-- Les lots LOTUS : la seconde lecture « interrompu » puis « abandonné ».
SELECT id, nature, etat, cree_le FROM litterature_lots WHERE nature LIKE 'lotus-%' ORDER BY id;
-- Après n1-fiches-test : les trois plantes de test et leurs cas.
SELECT COUNT(*) FROM plants WHERE id IN (2340002, 2340003, 2340004);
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
-- Les colonnes vidées par n2-references-orphelines, par table et par raison.
SELECT table_nom, LEFT(raison, 60) AS raison, COUNT(*) FROM archive_valeurs WHERE origine = 'nettoyage-N2' AND raison LIKE '%colonne vidée' GROUP BY 1, 2;
-- Les liens d'articles qui visent bibliography_sources (77 sur la copie du 14.12) : ils n'ont pas bougé.
SELECT COUNT(*) FROM bibliography_entity_links l WHERE NOT EXISTS (SELECT 1 FROM bibliography_entries e WHERE e.id = l.bibliography_id) AND EXISTS (SELECT 1 FROM bibliography_sources s WHERE s.id = l.bibliography_id);
-- Les journaux n'ont pas été redirigés : des lignes peuvent viser une fiche absorbée (attendu).
SELECT COUNT(*) FROM modification_history h JOIN fusions f ON f.table_nom = 'molecules' AND f.absorbe_id = h.entity_id AND h.entity_type = 'molecule';
-- Les lignes de recettes encore orphelines (11 molécules du lot N1) : 0 attendu.
SELECT molecule_id, COUNT(*) FROM molecules_recettes WHERE molecule_id IN (4, 5, 6, 7, 30009, 90048, 210005, 660002, 1110027, 810022, 810043) GROUP BY 1;
```

## Marche à suivre de Ted (Shell de Render)

Chaque commande se lance depuis le Shell du service, comme `deploy/verifier-tidb.mjs` : la connexion est celle de `DATABASE_URL`. Chaque script est en `--liste` par défaut et n'écrit rien. Coller chaque sortie à Cowork.

1. **La migration du lot**, sur TiDB, avant de fusionner la pull request : jouer `deploy/schema/migrations/2026-12-15-lot-n2-identites.sql` (son retour : `…-identites-retour.sql`). Puis fusion et déploiement. Au démarrage, la seconde lecture LOTUS restée « en cours » passe « interrompu ».
2. **Sauvegarde.** Faire un export de la base avant tout script.
3. **Retrait de l'application LOTUS d'avant** (lot N2 bis : il se reprend). Un seul passage à la fois, et pas de déploiement pendant qu'il tourne. D'abord la sauvegarde de l'étape 2, puis le `--liste` :
   ```bash
   node deploy/nettoyage/n2-lotus-retrait.mjs
   ```
   Ce qu'il doit annoncer, après le premier passage du 16.12 :
   - 0 lien à retirer ;
   - les couples LOTUS « sans lien, reste d'un passage coupé » : 12 876 si la lecture du brief est la bonne, 0 si le second passage a fini (c'est ce qu'attend la relecture du rapport) ;
   - les fiches l3- restantes, retrouvées « par l'archive » ;
   - `plant_molecules` maintenant, et **31 484** après le retrait.

   Si le résumé dit « ATTENTION : un autre passage --appliquer tourne », attendre la fin de ce passage, puis relancer le `--liste`. Si les nombres diffèrent, demander à Cowork. S'il annonce 0 couple et 0 fiche, le retrait est fini : passer à l'étape 4.

   Sinon, en tâche de fond (fermer le Shell ne l'arrête pas) :
   ```bash
   node deploy/nettoyage/n2-lotus-retrait.mjs --appliquer --fond
   ```
   Il donne le numéro du processus et le fichier de sa sortie. Pour suivre l'avancement, paquet par paquet :
   ```bash
   tail -f /tmp/n2-lotus-retrait-<date>.log
   ```
   On peut aussi le lancer sans `--fond`, au premier plan : `node deploy/nettoyage/n2-lotus-retrait.mjs --appliquer`.

   S'il s'arrête (Shell fermé sans `--fond`, connexion perdue au-delà de cinq essais, déploiement), **relancer la même commande** : il reprend où il en était, sans rien écrire deux fois. S'il répond « un autre passage --appliquer tourne », ce passage est vivant : l'attendre. Si on sait qu'il a été tué, relancer après le délai indiqué (5 minutes au plus). Il rend le code 3, sans rien écrire, si une application LOTUS est « en cours », si un autre passage tourne, ou si une application « par taxon » existe.

   Ensuite, ces deux requêtes, à coller à Cowork :
   ```sql
   SELECT COUNT(*), SUM(source = 'LOTUS (Wikidata)') FROM plant_molecules;
   SELECT table_nom, COUNT(*) FROM archive_valeurs WHERE origine = 'nettoyage-N2' AND raison LIKE 'retrait de l''application LOTUS%' GROUP BY 1;
   ```
   Attendu : 31 484 couples, dont 0 de LOTUS.
4. **Contrôle d'intégrité** :
   ```bash
   node deploy/nettoyage/controle-integrite.mjs
   ```
   Les fiches de test bloquées au lot N1 (plantes 2340002, 2340003, 2340004) : relancer `n1-fiches-test`, qui retire maintenant avec elles le cas de qualité qui seul les désigne.
   ```bash
   node deploy/nettoyage/n1-fiches-test.mjs
   ```
   ```bash
   node deploy/nettoyage/n1-fiches-test.mjs --appliquer
   ```
5. **Les fusions**, famille par famille, en `--liste` :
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
   Puis `--appliquer`, dans le même ordre :
   ```bash
   node deploy/nettoyage/n2-fusions.mjs --famille=molecules --appliquer
   ```
   (de même pour `recettes`, `matieres`, `articles`, `plantes`)
   Pour les articles, la fin du journal dit si un article absorbé figure dans `bibliography_sources` (aucun des 40 sur la copie du 14.12) : ses liens ne sont alors pas redirigés.
6. **Créations, rattachements, suppressions, références orphelines des fiches, recettes orphelines**, dans cet ordre, chacun en `--liste` puis `--appliquer` :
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
   node deploy/nettoyage/n2-references-orphelines.mjs
   ```
   ```bash
   node deploy/nettoyage/n2-references-orphelines.mjs --appliquer
   ```
   ```bash
   node deploy/nettoyage/n2-recettes-orphelines.mjs
   ```
   ```bash
   node deploy/nettoyage/n2-recettes-orphelines.mjs --appliquer
   ```
   `n2-references-orphelines` se lance après `n2-suppressions` : il vide (NULL), après archive, les colonnes des fiches qui visent encore une fiche absente ; une colonne `NOT NULL` est signalée, jamais forcée.
   Les rattachements et les suppressions lisent les clés E01 à E18 : ils attendent `n2-creations --appliquer`. Sinon ils s'arrêtent ou refusent, et le disent.
7. **Contrôle d'intégrité**, après :
   ```bash
   node deploy/nettoyage/controle-integrite.mjs
   ```
8. **La seconde lecture LOTUS**, « interrompu » depuis le démarrage : sur `/admin/bibliographie/lotus`, « Abandonner ». Elle passe « abandonné ».
9. **Aperçu de LOTUS par taxon.** Sur la même page, ouvrir l'« Aperçu » de la lecture finie et coller à Cowork : les comptes (dont les fiches l3- reprises par leur DOI), « Une fiche par taxon » (couples par fiche cible, QID sautés) et « Ce que l'application écarte ou réunit, et pourquoi ».
10. **Application**, seulement ensuite : « Appliquer ». Puis coller à Cowork la ligne « fin » de son journal (fiches créées, couples créés, DOI introuvables, couples sans aucune fiche d'article).

Un script rend le code 3 s'il a refusé ou signalé une décision (ou, pour le retrait, s'il s'est arrêté), et le code 4 si `n2-rattachements` s'est arrêté : rien n'est alors écrit.
