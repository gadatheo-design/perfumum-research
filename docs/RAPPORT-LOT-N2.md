# Rapport du lot N2 — identités : fusions, fiches d'espèce, LOTUS par taxon

Branche `claude/adoring-turing-8hkzpr`, partie de `main` (`6b4de42`, lot N1 fusionné) le 15.12.2026. Pull request « Lot N2 — identités ». Non fusionnée.

**Une migration**, avec son retour :
- `deploy/schema/migrations/2026-12-15-lot-n2-identites.sql` crée trois tables, sans clé étrangère : `fusions`, `nettoyage_cles` et `plante_rattachements` ;
- `deploy/schema/migrations/2026-12-15-lot-n2-identites-retour.sql` les retire.

Elle est à jouer sur TiDB **avant** la fusion de la pull request (voir la marche à suivre).

**Rien n'a été lancé sur la vraie base.** Les scripts ont tourné sur la base de test, avec des données synthétiques ; les décisions de Ted n'y trouvent aucune de leurs fiches, ce qui est attendu. La marche à suivre de Ted est à la fin.

## En bref

- **Les décisions de Ted** sont rangées telles quelles dans `deploy/nettoyage/n2/` : dix fichiers, onze depuis le troisième complément (`n2-homonymes-attendus.tsv`), avec des identifiants et des noms de fiches du site, rien d'autre. Elles ne sont ni recalculées ni élargies.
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

## Troisième complément : les fiches d'espèce bloquées par leurs propres matières (16.12)

Branche `claude/n2-creations-homonymes-179745409729681`, partie de `main` (`36918ab`, lot N2 fusionné). Pull request en brouillon, à part de celle de la reprise du retrait LOTUS (N2 bis), encore ouverte : les deux ne touchent pas les mêmes lignes et se fusionnent dans n'importe quel ordre. Aucune migration. **Rien n'a été lancé sur la vraie base.**

### Le défaut

`n2-creations` signalait une fiche d'espèce, sans la créer, dès qu'une fiche portait déjà son binôme, en `name` ou en `latin_name`. Or les matières qu'on rattache à l'espèce portent ce binôme en `latin_name` : Lavande vraie = *Lavandula angustifolia* ; Muscade et Macis = *Myristica fragrans*. Sur la copie du 14.12, après les fusions, les 18 créations étaient bloquées, et la suite tombait :
- `n2-rattachements` s'arrête (clés absentes) ;
- `n2-suppressions` refuse le report sur E07 ;
- LOTUS par taxon saute les QID qui visent une clé E.

### Ce qui change (`deploy/nettoyage/n2-creations.mjs` seulement)

Un homonyme est **attendu**, et ne bloque plus la création, dans trois cas :

| Cas | Ce que dit l'annexe | Mot du journal |
|---|---|---|
| a | `n2-plantes-rattachements.tsv` le rattache à la même clé (colonne « fiche d'espèce »), comme matière ou comme variété | « rattachée » |
| b | `n2-suppressions.tsv` le supprime (table `plants`) | « supprimée » |
| c | il figure pour cette clé dans le nouveau fichier `deploy/nettoyage/n2/n2-homonymes-attendus.tsv` (clé, plante, raison) | « listée : » suivi de la raison |

Le nouveau fichier n'a qu'une ligne : E15 · 690128 · « Xylopia (Poivre de Selim) » porte à tort le nom latin du poivre noir ; corrigé au lot N3. L'annexe compte désormais onze fichiers.

Tout autre homonyme bloque, comme avant : la création est SIGNALÉE, rien n'est créé, le script rend le code 3. Le journal nomme alors chaque fiche qui bloque : « une fiche porte déjà ce nom : 750005 Rose de Kazanlak ; ni rattachée à cette clé, ni supprimée, ni listée dans n2-homonymes-attendus.tsv ».

En `--liste` comme en `--appliquer`, chaque création dit ses homonymes attendus, avec leur cas : « homonymes attendus : 420008 Muscade (rattachée), 690213 Macis (rattachée) ».

Le reste ne change pas : la comparaison du binôme (exacte, sans tenir compte de la casse ni des espaces autour), le nom et le nom latin, la famille, le règne, la catégorie, le statut « brouillon », le QID vide, la note, la clé dans `nettoyage_cles`, et la relance sans effet (« déjà créée »).

### Commit par commit

| Commit | Ce qui est fait | Vérification | Résultat |
|---|---|---|---|
| `3a746e8` Test rouge | Trois cas sur la base de test, avec des fiches et des décisions synthétiques (9 860 001 et suivantes, clés E81 à E85) : le fichier de l'annexe ; `--liste` ; `--appliquer` puis relance. | Lancés sur l'ancien `n2-creations`. `pnpm test`. | Les trois échouent : fichier absent ; 0 création à faire au lieu de 3, les cinq clés signalées. `pnpm test` : 2 284 tests passent. |
| `1463c0a` Correctif | `n2-creations.mjs` (les trois cas, le journal) et `n2-homonymes-attendus.tsv`. | Les trois cas et les neuf tests des scripts N2. `pnpm test`. `pnpm test:nettoyage` sur la base rechargée. `pnpm check`. `pnpm build:standalone`. Le script en `--liste` sur la base de test. | Tout passe : 12 tests, puis 2 284, puis 36. `check` et `build:standalone` réussissent. `--liste` : 18 à créer, 0 signalées (aucun homonyme dans la base synthétique). |
| `60e8ac7` Tests rangés | Les trois cas passent dans `server/nettoyage-n2-scripts.test.ts`, dans un bloc à part ; `package.json` et `vitest.config.ts` reviennent à `main`. Le test de création existant passe des suppressions et des homonymes vides : il ne lit pas l'annexe. | `pnpm test:nettoyage` sur la base rechargée ; les deux cas sur base contre l'ancien `n2-creations` ; `pnpm test` ; `pnpm check`. | 36 tests passent ; contre l'ancien script, les deux cas sur base échouent toujours ; 2 284 tests ; `check` réussit. |

La raison du troisième commit : la pull request N2 bis modifie la même ligne `test:nettoyage` de `package.json`. Avec un fichier de test à part, la seconde des deux pull requests à être fusionnée aurait été en conflit.

**Les cinq cas du brief**, dans le bloc « troisième complément » de `server/nettoyage-n2-scripts.test.ts` :
- binôme en `latin_name` d'une fiche rattachée à la clé → créée (E81) ;
- d'une fiche que l'annexe supprime → créée (E82) ;
- d'une fiche listée dans les homonymes attendus → créée (E83) ;
- de toute autre fiche, en `latin_name` (E84 : une fiche rattachée à une autre clé, même à côté d'une fiche attendue) ou en `name` (E85) → SIGNALÉE, rien de créé ;
- relance après création → « déjà créée », rien de plus.

**Essai avec les noms de l'annexe.** Sur la base de test, j'ai ajouté le temps de l'essai 31 fiches qui portent les identifiants, les noms et le binôme de l'annexe : les 29 matières rattachées à une clé E, plus 1020004 et 690128. `--liste` donne alors 18 à créer, 0 signalées, avec les homonymes attendus du tableau ci-dessous. J'ai ajouté ensuite 750005 « Rose de Kazanlak » avec le binôme de E02 : E02 passe SIGNALÉE et nomme 750005. Les fiches de l'essai ont été retirées après.

### Ce que donnera `n2-creations --liste` sur la vraie base

Attendu, d'après la mesure de Cowork sur la copie du 14.12 après les fusions :

```
Total : 0 créées, 18 à créer, 0 déjà créées, 0 signalées.
Rien n'a été écrit (--liste).
```

Chaque ligne dit ses homonymes attendus. Seules y figurent les fiches qui portent vraiment le binôme dans la base, et cela ne se voit que sur la vraie base. Le tableau donne, pour chaque clé, les fiches que l'annexe permet d'y trouver. Les variétés rattachées à une clé sont aussi attendues si elles portent le binôme exact ; d'ordinaire, leur nom latin porte en plus le cultivar.

| Clé | Binôme | Homonymes attendus possibles (cas) |
|---|---|---|
| E01 | Lavandula angustifolia | 30001 Lavande vraie (rattachée), et ses 15 variétés rattachées |
| E02 | Rosa × damascena | 480024 Rosa × damascena (rose de Damas) (rattachée), et sa variété 1860002 |
| E03 | Cananga odorata | 30009 Ylang-Ylang, 750013 Ylang-ylang compact (rattachées) |
| E04 | Juniperus communis | 420004 Genévrier (rattachée), et sa variété |
| E05 | Tagetes erecta | 450010 Cempasúchil (rattachée), et sa variété |
| E06 | Pistacia lentiscus | 690086 Lentisque (Mastic), 780001 Mastiha (Mastic de Chios) (rattachées) |
| E07 | Erythroxylum coca | 360001 Coca amazonienne (Mambe) (rattachée) ; **1020004 Coca Décocaïnisée (supprimée)**, que nomme le brief |
| E08 | Citrus × aurantium | 420001 Bigaradier, 420002 Orange amère, 690175 Néroli (Oranger amer), 690237 Petitgrain bigarade, 1860004 Feuille d'oranger sèche (rattachées) |
| E09 | Abelmoschus moschatus | 90001 Ambrette, 1020001 Ambrette seed (rattachées) |
| E10 | Aquilaria crassna | 240002 Bois d'agar (rattachée) |
| E11 | Canarium luzonicum | 270012 Élémi, 690109 Elemi (rattachées) |
| E12 | Chrysopogon zizanioides | 30008 Vétiver, 270007 Vétiver d'Haïti (rattachées) |
| E13 | Commiphora myrrha | 150011 Myrrhe, 1890009 MYRRH OIL (rattachées) |
| E14 | Myristica fragrans | 420008 Muscade, 690213 Macis (rattachées) |
| E15 | Piper nigrum | **420007 Poivre noir (rattachée) ; 690128 Xylopia (Poivre de Selim) (listée)**, que nomme le brief |
| E16 | Saussurea costus | 270005 Costus (rattachée) |
| E17 | Styrax tonkinensis | 600016 Benjoin du Siam (rattachée) |
| E18 | Styrax benzoin | 660194 Benjoin (Styrax benzoin) (rattachée) |

**Un seul cas que la règle ne couvre pas.** Dans l'annexe, une seule matière est rattachée à une clé E par une variété : 750005 « Rose de Kazanlak », matière tirée du cultivar 1860002, lui-même variété de E02. Si 750005 portait exactement « Rosa × damascena », E02 resterait SIGNALÉE : c'est la règle du brief, « tout autre homonyme bloque ». La mesure de Cowork (16 créations bloquées seulement par des fiches rattachées à la même clé) dit qu'elle ne le porte pas. Si `--liste` la nomme quand même, rien n'est écrit ; Ted décide s'il faut une ligne de plus dans `n2-homonymes-attendus.tsv`, ce qui demande une nouvelle pull request.

### Ce qui n'a pas pu être vérifié

- **La vraie base** : quelles fiches portent le binôme, donc la liste exacte des homonymes attendus de chaque clé. Le `--liste` de Ted la montrera, sans rien écrire.
- **TiDB** : la requête qui cherche les homonymes est celle d'avant, avec en plus le nom de la fiche et un `ORDER BY id`. Elle n'a pas été rejouée sur TiDB.
- **`docker build`**, laissé à l'intégration continue.

### Pour Ted

La marche à suivre reste celle de ce rapport (plus bas), avec un seul ajout à l'étape 6 : **après la mise en ligne de cette pull request, rouvrir le Shell de Render avant de lancer `n2-creations`**. Un Shell ouvert avant le déploiement tourne encore sur l'ancienne image, avec l'ancien script.

## Quatrième complément : LOTUS n'écrit pas sur les matières sans fiche d'espèce (17.12)

- **Pourquoi.** D'après la règle de Ted, la composition d'un taxon va à la fiche d'espèce, jamais à une matière. Or 140 matières lues par LOTUS (Citron, Bergamote, Romarin…) sont la seule fiche de leur QID et n'ont pas encore de fiche d'espèce. Sans ligne dans le fichier, l'application par taxon leur aurait donné la composition de l'espèce : 573 couples sur la copie du 14.12.
- **Ce qui change.** Seul `deploy/nettoyage/n2/n2-lotus-cibles.tsv`, qui passe de 78 à 218 lignes. Les 140 lignes de l'annexe sont ajoutées telles quelles à la fin du fichier :
  - 138 lignes à cible vide : le QID est sauté, la règle de la ligne servant de motif ;
  - 2 lignes qui renvoient à une fiche d'espèce existante : Q26811 (carvi) à 2100014, Q789800 (labdanum) à 690088.

  Aucun QID n'était déjà dans le fichier, et les 78 lignes du lot N2 n'ont pas changé. Le code et les scripts ne changent pas.
- **Ce que dira l'aperçu.** Environ 143 QID sautés en tout : les 5 du lot N2 et les 138 de ce complément. Environ 4 300 couples nouveaux au lieu de 4 900.
- **Les couples reportés.** Les 573 couples ne vont plus aux matières. Les 541 des QID sautés viendront par une seconde application de la même lecture, après le lot N3. Les 32 du labdanum vont dès maintenant à 690088 ; ils ont été comptés pour la matière 150010, et une partie peut déjà exister sur 690088.
- **À revoir au lot N3.** Deux lignes de l'annexe disent « matière sans fiche d'espèce » d'une fiche que l'annexe du lot N2 traite en fiche d'espèce :
  - 540022 (*Liquidambar styraciflua*), à laquelle est rattachée la matière 660846, et qui est la cible de Q469652 (67 couples) ;
  - 540033 (*Piper auritum*), à laquelle est rattachée la matière 450001, et qui est la cible de Q585844 (117 couples).

  Elles ne font sauter que leur second QID (Q92908068 et Q90461627), qui n'attend aucun couple : elles sont ajoutées telles quelles, et les cibles du lot N2 restent valables.
- **Les tests.**
  - `51e4e85` (test rouge) : le décompte du fichier passe à 78 + 140 lignes. Le cas de l'aperçu par taxon lit maintenant aussi les lignes de l'annexe : Q500 (Citron) doit être sauté avec sa règle, Q789800 doit aller à 690088. Avant l'ajout des lignes, ces deux tests échouaient, chacun dans sa suite : le fichier n'avait que 78 lignes.
  - `48bb19f` : avec les 140 lignes, quatre cas du lot L3 échouaient, parce qu'ils rejouent la réponse enregistrée de *Boswellia sacra* (Q133964), que l'annexe saute désormais. Ces cas portent sur la méthode A, pas sur les décisions de Ted : ils reçoivent maintenant des cibles vides, comme avant l'annexe.
  - `4264825` : les 140 lignes.
  - Vérifications passées : `pnpm test` (2 284 tests), `test:litterature` (49), `test:nettoyage` (36) et `pnpm check`.
- **Pour Ted.** La marche à suivre est inchangée. L'étape 9 (l'aperçu) se fait après la mise en ligne de cette pull request. L'aperçu se lit sur la page `/admin/bibliographie/lotus` et le serveur relit le fichier à chaque aperçu : rouvrir le Shell n'est utile que pour les scripts.

**Cinquième complément (17.12) : la ligne du carvi corrigée.**
- `Q26811	2100014	60003	…` devient `Q26811		60003	matière 60003 (Carvi) sans fiche d'espèce : sautée jusqu'à la création de l'espèce au lot N3	0` : cible vide, le QID est sauté comme les 138 autres matières sans fiche d'espèce ; les 217 autres lignes ne changent pas.
- Pourquoi : 2100014 est « Carum carvifolium » (Q15567291), une autre espèce, que le quatrième complément avait prise pour la fiche du carvi en comparant un préfixe (« Carum carvi% ») ; l'aperçu du 17.12 lui donnait 71 couples nouveaux.
- L'aperçu doit maintenant dire 110 QID sautés (109 + le carvi) et 71 couples nouveaux de moins (environ 4 280 au lieu de 4 353). Commits `814e848` (test rouge : cible vide et règle « Carvi » attendues) et `36f87bd` (la ligne) ; `pnpm test`, `test:litterature`, `test:nettoyage` et `pnpm check` passent.

## Marche à suivre de Ted (Shell de Render)

Chaque commande se lance depuis le Shell du service, comme `deploy/verifier-tidb.mjs` : la connexion est celle de `DATABASE_URL`. Chaque script est en `--liste` par défaut et n'écrit rien. Coller chaque sortie à Cowork.

1. **La migration du lot**, sur TiDB, avant de fusionner la pull request : jouer `deploy/schema/migrations/2026-12-15-lot-n2-identites.sql` (son retour : `…-identites-retour.sql`). Puis fusion et déploiement. Au démarrage, la seconde lecture LOTUS restée « en cours » passe « interrompu ».
2. **Sauvegarde.** Faire un export de la base avant tout script.
3. **Retrait de l'application LOTUS d'avant**, en `--liste` :
   ```bash
   node deploy/nettoyage/n2-lotus-retrait.mjs
   ```
   Vérifier les nombres avant d'écrire : 33 376 couples créés, 72 907 liens, 5 123 fiches l3- (moins celles désignées ailleurs), `plant_molecules` 64 860 maintenant et 31 484 après. S'ils diffèrent, demander à Cowork. Puis :
   ```bash
   node deploy/nettoyage/n2-lotus-retrait.mjs --appliquer
   ```
   Le script s'arrête sans rien écrire (code 3) si une application LOTUS est « en cours ».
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
   **Avant `n2-creations`** : une fois en ligne la pull request du troisième complément (homonymes attendus), rouvrir le Shell de Render. `--liste` doit dire « 18 à créer, 0 signalées », chaque création avec ses homonymes attendus.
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
9. **Aperçu de LOTUS par taxon**, une fois en ligne la pull request du quatrième complément (matières sans fiche d'espèce). Sur la même page, ouvrir l'« Aperçu » de la lecture finie et coller à Cowork : les comptes (dont les fiches l3- reprises par leur DOI), « Une fiche par taxon » (couples par fiche cible, QID sautés) et « Ce que l'application écarte ou réunit, et pourquoi ».
10. **Application**, seulement ensuite : « Appliquer ». Puis coller à Cowork la ligne « fin » de son journal (fiches créées, couples créés, DOI introuvables, couples sans aucune fiche d'article).

Un script rend le code 3 s'il a refusé ou signalé une décision (ou, pour le retrait, s'il s'est arrêté), et le code 4 si `n2-rattachements` s'est arrêté : rien n'est alors écrit.
