# Rapport du lot N3 — section N3a : les espèces des matières premières, leurs QID, la seconde application LOTUS

Branche `claude/confident-planck-q8l9k9`, partie de `main` (`dfa2d14`, lot N2 et ses compléments fusionnés) le 17.12.2026. Pull request en brouillon « Lot N3a — espèces des matières premières, QID vérifiés, cibles LOTUS ». Non fusionnée.

**Aucune migration.** Le lot écrit dans les tables du lot N2 (`nettoyage_cles`, `plante_rattachements`), dans `plants` et dans `archive_valeurs`.

**Rien n'a été lancé sur la vraie base.** Les scripts ont tourné sur la base de test, avec des données synthétiques. La seule lecture extérieure est celle de Wikidata (service SPARQL public), pour vérifier les QID. La marche à suivre de Ted est à la fin.

## En bref

- **Les quatre fichiers de Ted** sont rangés tels quels dans `deploy/nettoyage/n3/` : `n3-creations.tsv` (137 espèces, E19 à E155), `n3-rattachements.tsv` (138 lignes), `n3-qid-a-verifier.tsv` (155 clés) et `n3-lotus-cibles-maj.tsv` (140 lignes). Un recoupement (hors dépôt) n'a trouvé aucun écart entre eux, ni avec les fichiers du lot N2.
- **Les clés E à trois chiffres.** `E\d{2}` refusait E100 à E155, à la fois dans les scripts et dans LOTUS. Le brief ne le prévoyait pas. Un test rouge, puis `E\d{2,3}`.
- **`n3-qid-verifier.mjs`** lit P225, P105 et P31 de chaque QID candidat sur Wikidata, puis écrit le verdict dans `n3-qid-verifies.tsv`, versionné. Résultat du 17.12 : **149 « ok », 6 « écart », 0 « introuvable »** (le détail est plus bas).
- **Les créations et les rattachements** passent par les scripts du lot N2, avec `--annexe=n3`, sans second moteur. Une espèce reçoit le QID vérifié s'il est « ok », sinon `NULL`. Note : « Fiche d'espèce créée par le nettoyage (lot N3, 17.12.2026) ». Origine « nettoyage-N3 ».
- **`n3-qid.mjs`** donne leur QID « ok » aux fiches E01 à E18. Il vide le QID d'une matière rattachée (lot N2 ou N3, `matiere_de`) quand c'est celui de son espèce, et archive la ligne d'abord. Un QID différent, ou une espèce sans QID, est signalé et laissé.
- **Les cibles de LOTUS** : 137 lignes de `n2-lotus-cibles.tsv` passent d'une cible vide à la clé de l'espèce. Les 3 autres lignes de la mise à jour restent telles quelles. Il y a 218 lignes avant et après.
- **À savoir avant l'aperçu LOTUS.** Les 541 couples de la copie du 14.12 sont un plancher. Ils avaient été comptés contre la matière, alors que les fiches d'espèce E19 à E155 partent vides. Exemple : Q500 comptait 0 couple nouveau, parce que le citron 30002 les portait déjà ; sur E55, ils seront tous nouveaux.

## Commit par commit

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| `0c7774a` | Annexe du lot N3a : les quatre fichiers de Ted, tels quels, dans `deploy/nettoyage/n3/`. | Recoupement des quatre fichiers entre eux et avec `n2-creations.tsv` et `n2-lotus-cibles.tsv` : aucun écart. |
| `413af29` | Test rouge : `server/nettoyage-n3-cles.test.ts`. Les clés E100 à E155 doivent être reconnues par `CLE_E`, lues par `resoudre` et par LOTUS (`ciblerParTaxon`). | Rouge : 3 échecs. |
| `3e78014` | `CLE_E = /^E\d{2,3}$/` dans `n2-commun.mjs` et `lotusParTaxon.ts`. | Le test passe (3 sur 3) ; `pnpm test:nettoyage` reste vert. |
| `3cc8f15` | Test rouge : `server/nettoyage-n3-qid-verifier.test.ts`. Neuf lignes synthétiques couvrent ok, écart, introuvable, fusionné, deux candidats dont un ok, hybride, taxon mal typé, galaxie et parti politique. Plus le fichier versionné. Réponses de Wikidata rejouées : `server/test-support/wikidata/n3-qid-reponses.json`, enregistrées le 17.12 par `tools/enregistrer-reponses-wikidata-n3.ts`. | Rouge : le module manque. |
| `b4a1117` | `deploy/nettoyage/n3-qid-verifier.mjs`. Par défaut, il compare à `n3-qid-verifies.tsv` et n'écrit rien (code 0 si identique, 3 sinon) ; `--ecrire` refait le fichier ; `--json`. | 9 tests sur 10 ; le dixième attend le fichier. |
| `647bc7f` | `n3-qid-verifies.tsv`, écrit le 17.12 par `--ecrire` depuis la session (Wikidata en ligne). | 10 tests sur 10. Une seconde passe dit « Identique au fichier versionné ». |
| `2edaad3` | Test rouge : `server/nettoyage-n3-scripts.test.ts`, créations et rattachements de l'annexe n3. Cas : création avec et sans QID ; clé à trois chiffres ; rattachement à une clé N3 et à une fiche existante ; relance sans effet ; arrêt si une clé manque. Ajouté à `DB_DEPENDENT_TESTS` et à `pnpm test:nettoyage`. | Rouge. |
| `b90808b` | `n2-creations.mjs` et `n2-rattachements.mjs` prennent `--annexe=n2\|n3` (défaut `n2`, sortie du lot N2 inchangée). Pour l'annexe n3 : le QID vérifié à la création, la note du lot N3, l'origine « nettoyage-N3 », la raison suffixée « (lot N3) ». Les homonymes attendus sont les matières rattachées à la clé. Le message d'une clé absente (`resoudre`) nomme `--annexe=n3` au-delà de E18. | 7 tests sur 7 ; `nettoyage-n2-scripts` 12 sur 12. En ligne de commande sur la base de test : « 137 à créer, 0 signalées », « QID : 132 fiches avec le QID vérifié (« ok »), 5 sans QID » ; les rattachements s'arrêtent (code 4) avant les créations ; `--annexe=n4` est refusé (code 2). |
| `1bce144` | Test rouge : les cas de `n3-qid` (espèce du lot N2 à QID « ok », en écart, portant un autre QID ; matières égale, différente, sans QID, de l'espèce en écart, d'une fiche existante ; variété non touchée ; archives ; relance). | Rouge : le module manque. |
| `3cdf785` | `deploy/nettoyage/n3-qid.mjs` (étape 4). | 10 tests sur 10. Code 3 quand quelque chose est signalé, 2 pour une option inconnue. |
| `232c4db` | Test rouge : `server/nettoyage-n3-lotus-cibles.test.ts` (fichier des cibles contre la mise à jour de Ted). Le cas du quatrième complément est adapté (`litterature-lotus-taxon.cas.ts`) : Q500 va à la fiche de E55 dans l'aperçu ; le cas « sauté » passe au liquidambar (Q92908068) ; Q26811 va à E44 ; le labdanum reste sur 690088 ; la taille passe de « au moins 218 » à « exactement 218 ». | Rouge : 3 échecs sur 5, et le cas LOTUS en échec. |
| `f536016` | `n2-lotus-cibles.tsv` mis à jour : 137 cibles posées, 3 lignes inchangées, 218 lignes. Le commentaire du test de longueur du lot N2 est complété. | 5 tests sur 5 ; cas LOTUS 7 sur 7 ; `nettoyage-n2-scripts` 12 sur 12. |
| `2f76540` | Test rouge : une clé E19 à E155 absente de `nettoyage_cles` fait sauter le QID dans LOTUS, et le message nomme `--annexe=n3`. | Rouge : le message ne nomme pas l'option. |
| `9e69d5a` | Le message de LOTUS nomme `--annexe=n3` au-delà de E18. | 4 tests sur 4. |
| `8569116` | `docs/donnees/tables-lues-par-main.tsv` refait (`pnpm tables-lues`) : `n3-qid.mjs` lit et écrit `plants`, lit `plante_rattachements` et `nettoyage_cles`, écrit `archive_valeurs`. | `server/nettoyage-carte.test.ts` 9 sur 9 (dont « tables-lues est à jour »). |
| `2a092a9` | Test `n3-qid` : les fiches d'essai passent à ID + 506. Sur une base fraîche, les fiches créées par les essais de `n2-creations` prenaient l'identifiant suivant et les heurtaient (« Duplicate entry »). | `pnpm test:nettoyage` 46 sur 46 sur une base rechargée ; le fichier repasse sans recharger. |
| `e405e2f` | Carte des références : la description de `nettoyage_cles` dit « E01 à E18 au lot N2, E19 à E155 au lot N3 ». | `pnpm carte-des-references --verifier` : à jour ; `nettoyage-carte` 9 sur 9. |

Plus le commit de ce rapport et de `CLAUDE.md`.

## Vérifications de fin

| Vérification | Résultat |
|---|---|
| `pnpm test` (sans base) | 181 fichiers, 2 303 tests passés, 1 ignoré (le même qu'avant le lot). |
| `pnpm test:nettoyage` (base de test rechargée) | 6 fichiers, 46 tests, tous verts. |
| `pnpm test:litterature` (base de test rechargée) | 2 fichiers, 49 tests, tous verts. |
| `pnpm check` | Sans erreur. |
| `pnpm build:standalone` | Construit. |
| `pnpm carte-des-references --verifier`, `pnpm tables-lues --verifier` | À jour. |
| `pnpm test:smoke`, `pnpm test:standalone`, `pnpm test:poids` | Pas lancés : le lot ne change ni page, ni procédure, ni réponse publique. Le seul changement côté serveur est le texte d'un motif de l'aperçu LOTUS (administration), couvert par `nettoyage-n3-cles`. |
| `node deploy/nettoyage/n3-qid-verifier.mjs` (Wikidata en ligne, 17.12, fin de session) | « Total : 155 clés, 162 candidats — 149 « ok », 6 « écart », 0 « introuvable ». Identique au fichier versionné (n3-qid-verifies.tsv). Rien n'a été écrit. » Code 0. |

## Comment `n3-qid-verifier` juge un QID

- **« ok »** : P225 (nom du taxon) est le binôme attendu, sans tenir compte de la casse, des espaces ni du signe ×. L'élément doit aussi être un taxon : P31 vaut taxon (Q16521), taxon hybride (Q136343650), hybride (Q42621), taxon monotypique (Q310890) ou taxon fossile (Q23038290). Est aussi accepté un P31 égal à l'un de ses propres rangs (P105) : c'est un taxon mal typé sur Wikidata, et le détail le dit (E29, Q155814, typé « espèce »).
- **« écart »** : P225 diffère (le détail dit lequel), ou l'élément n'est pas un taxon.
- **« introuvable »** : l'élément n'existe pas, ou a été fusionné. La redirection est suivie et dite : « Qx a été fusionné dans Qy (…) ».
- **Plusieurs candidats.** On garde le « ok ». S'il y en a plusieurs, on garde le plus petit numéro et on liste les autres. Si aucun n'est « ok », la clé est « écart » quand l'un des candidats l'est, sinon « introuvable ».
- **Seul un QID « ok » entre dans la base.** Le fichier ne porte un « QID retenu » que pour ces clés.

## Le résultat Wikidata (17.12)

155 clés, 162 candidats : **149 « ok », 6 « écart », 0 « introuvable »**. Aucun doublon : deux clés n'ont jamais le même QID « ok ».

Les six écarts. Aucun QID ne sera écrit pour ces clés ; leurs matières gardent le leur et sont signalées par `n3-qid` :

| Clé | Binôme attendu | Candidat | Ce que Wikidata dit |
|---|---|---|---|
| E02 | Rosa × damascena | Q165137, Q193178 | Q165137 est *Prunus avium* (merisier) ; Q193178 est un parti politique. |
| E42 | Bursera spp | Q311117 | *Senna*, un genre. |
| E61 | Copaifera sp | Q1115847 | Une galaxie. |
| E68 | Cymbopogon martinii | Q2671107 | P225 « Cymbopogon martini » (une lettre de moins) : bien le palmarosa sur Wikidata, mais le binôme diffère. À trancher par Ted. |
| E124 | Protium sp | Q1370297 | Screen Gems, une société de production. |
| E151 | Vachellia farnesiana | Q158014 | (921) Jovita, un astéroïde. |

Clés à plusieurs candidats, avec un « ok » :

| Clé | Retenu | Écartés |
|---|---|---|
| E08 Citrus × aurantium | Q147096 | Q27547 (sterne caugek, un oiseau), Q165145 (chêne pédonculé) |
| E10 Aquilaria crassna | Q1379627 | Q38848577 (n'existe pas sur Wikidata) |
| E11 Canarium luzonicum | Q148430 | Q2943256 (article Wikimedia à plusieurs sujets) |
| E12 Chrysopogon zizanioides | Q378568 | Q87591390 (« Vetiveria zizanioides », synonyme) |
| E13 Commiphora myrrha | Q164609 | Q1177598 (huile de myrrhe, substance chimique) |

Hybrides acceptés comme taxons : E55 Q500 (*Citrus × limon*, typé taxon et hybride), E56 Q3355098, E130 Q478530, E131 Q640505 (typés « taxon hybride »).

## Ce que diront les scripts en `--liste` sur la vraie base

Ces prévisions sont tirées des fichiers de l'annexe et de la copie du 14.12, pas de la vraie base. Un écart se colle à Cowork avant `--appliquer`.

1. **`n3-qid-verifier`** : « Identique au fichier versionné », code 0, si Wikidata n'a pas changé depuis le 17.12. Sinon il dit les clés qui diffèrent, avec un code 3 : ne pas poursuivre, coller la sortie. Ne pas lancer `--ecrire` sur Render : le fichier lu par les créations est celui du dépôt.
2. **`n2-creations --annexe=n3`** : « Total : 0 créées, 137 à créer, 0 déjà créées, 0 signalées. » et « QID : 132 fiches avec le QID vérifié (« ok »), 5 sans QID. » Les cinq sans QID sont E42, E61, E68, E124 et E151 (« verdict « écart » »). Chaque création dit sa catégorie (celle de la matière rattachée) et ses homonymes attendus (la matière, quand elle porte déjà le binôme). Une autre fiche qui porterait déjà le binôme serait signalée ; la session ne peut pas le vérifier.
3. **`n2-rattachements --annexe=n3`**, après les créations : « Total : 138 lignes — 0 posés, 138 à poser (0 variétés, 138 matières), 0 déjà posés, 0 signalés. » Avant les créations, il s'arrête (code 4) en nommant les clés absentes.
4. **`n3-qid`** :
   - **Fiches d'espèce E01 à E18** : 17 « QID à poser » et 1 signalée, E02 (« verdict « écart » … laissée sans QID »). Cela suppose qu'aucune n'a reçu de QID depuis le lot N2 ; sinon « porte déjà ».
   - **Matières** : environ 162 « à vider » (132 du lot N3, 30 du lot N2) et environ 27 signalées (tableau suivant). Le code est 3, ce qui est attendu : `--appliquer` écrit le reste et laisse les signalées.

Les matières que `n3-qid` signalera, d'après le QID qu'elles portaient le 14.12. Les libellés ont été lus sur Wikidata le 17.12 :

| Matière | Rattachée à | QID de la matière | Ce qu'il désigne | Motif attendu |
|---|---|---|---|---|
| 480024 Rosa × damascena (rose de Damas) | E02 | Q165137 | merisier (*Prunus avium*) | espèce sans QID |
| 150009 Copal | E42 | Q311117 | *Senna* (genre) | espèce sans QID |
| 480016 Copaifera spp. (copaiba) | E61 | Q1115847 | une galaxie | espèce sans QID |
| 420005 Palmarosa | E68 | Q2671107 | *Cymbopogon martini* | espèce sans QID |
| 480017 Protium spp. (copal) | E124 | Q1370297 | Screen Gems | espèce sans QID |
| 690080 Cassie (Absolue) | E151 | Q158014 | un astéroïde | espèce sans QID |
| 750013 Ylang-ylang compact | E03 | Q25115158 | *Cananga odorata* var. *fruticosa* | QID différent (variété) |
| 780001 Mastiha (Mastic de Chios) | E06 | Q119999086 | *Pistacia lentiscus* var. *chia* | QID différent (variété) |
| 360001 Coca amazonienne (Mambe) | E07 | Q50893488 | *Erythroxylum coca* var. *ipadu* | QID différent (variété) |
| 420002 Orange amère, 690175 Néroli, 690237 Petitgrain bigarade | E08 | Q27547 | sterne caugek (un oiseau) | QID différent (faux) |
| 1860004 Feuille d'oranger sèche | E08 | Q165145 | chêne pédonculé | QID différent (faux) |
| 690109 Elemi | E11 | Q2943256 | article Wikimedia à plusieurs sujets | QID différent (faux) |
| 30008 Vétiver | E12 | Q87591390 | « Vetiveria zizanioides » (synonyme) | QID différent (synonyme) |
| 1890009 MYRRH OIL | E13 | Q1177598 | huile de myrrhe (substance) | QID différent (**produit**) |
| 450001 Hoja Santa | 540033 | Q585844 | *Piper auritum* | QID différent : 540033 porte Q90461627, absent de Wikidata |
| 660846 Copalme d'Amérique (Styrax) | 540022 | Q469652 | *Liquidambar styraciflua* | QID différent : 540022 porte Q92908068, absent de Wikidata |
| 270008 Silphium | 480023 | Q15577996 | *Ferula drudeana* | QID différent (silphion : lot N3b) |
| 150010 Labdanum | 690088 | Q789800 | *Cistus ladanifer* | selon le QID de 690088 (absent de la lecture du 14.12) |
| 750005 Rose de Kazanlak | 1860002 | Q165137 | merisier | selon le QID de 1860002 |
| 570010 Angélique | 660006 | Q207745 | *Angelica archangelica* | selon le QID de 660006 |
| 210006 Tonka (graine) | 690015 | Q901484 | *Dipteryx odorata* | selon le QID de 690015 |
| 210030 Cannabis feuille sèche #3 | 330001 | Q26726 | *Cannabis sativa* | selon le QID de 330001 |
| 570008 Camphrier | 690104 | Q158722 | *Cinnamomum camphora* | selon le QID de 690104 |
| 690077 Citronnelle | 660766 | Q1077358 | absent de Wikidata | selon le QID de 660766 |
| 750007 Lavandin Grosso | 660907 | Q1394547 | muscles lombricaux de la main | selon le QID de 660907 |

**Matières à QID de produit** (demandé par le brief) : une seule d'après la copie du 14.12, 1890009 MYRRH OIL (Q1177598, « myrrh oil », substance chimique). Les autres QID différents désignent une variété, un synonyme ou une autre chose (oiseau, chêne, article, muscle) : ce sont des QID faux, pas des produits.

Les sept fiches existantes marquées « selon le QID de … » ne figurent pas dans la lecture du 14.12 : elles ne portaient donc pas de QID ce jour-là. `n3-qid` signalera probablement leurs matières (« l'espèce n'a pas de QID »), et la matière gardera le sien.

## La seconde application LOTUS

- **Ce que dit le fichier des cibles.** 137 QID vont maintenant à une fiche d'espèce créée au lot N3. La copie du 14.12 y comptait **541 couples nouveaux**, plus 32 pour le labdanum : 573 en tout. Les 32 du labdanum vont à 690088 depuis le lot N2.
- **Ce que dira l'aperçu.** Plus de 541, sans doute. « Couple nouveau » veut dire « absent de la fiche cible », et les fiches E19 à E155 partent vides. Or le 14.12, les couples avaient été comptés contre la matière, qui en portait déjà une partie : Q500 (citron) comptait 0 couple nouveau, et ses couples seront tous nouveaux sur E55. La session ne peut pas chiffrer l'écart sans la vraie base. L'aperçu le donnera, fiche cible par fiche cible.
- **Sept QID restent sautés** : Q1064573, Q1267255, Q15577996, Q156537, Q81214, Q90461627 et Q92908068. Les deux derniers sont 540033 et 540022 : leur QID est absent de Wikidata et ne rapporte rien. Leur composition vient par Q585844 et Q469652, dont la cible est déjà 540033 et 540022.
- **Si le code est déployé avant les créations**, les 137 QID sont sautés. Le motif dit « clé Exx absente de nettoyage_cles : lancer d'abord deploy/nettoyage/n2-creations.mjs --annexe=n3 ». Rien n'est écrit sur la matière.

## Ce qui n'a pas pu être vérifié

- **Les sorties sur la vraie base.** Les nombres ci-dessus sont tirés des fichiers. En particulier, la session ne peut pas savoir :
  - si une autre fiche porte déjà l'un des 137 binômes (création signalée) ;
  - quel QID portent aujourd'hui les matières et les sept fiches existantes ;
  - si E01 à E18 ont reçu un QID depuis le lot N2.
- **Le nombre de couples de la seconde application** : voir ci-dessus. Seul l'aperçu le dira.
- **Wikidata depuis Render.** Le vérificateur lit `query.wikidata.org` ; la session l'a joint par son proxy. Si le Shell de Render ne peut pas le joindre, le fichier versionné reste valable : la vérification du 17.12 y est écrite. L'étape 1 de la marche à suivre devient alors un contrôle facultatif.

## Ce qui reste ouvert, relevé hors périmètre (non corrigé)

- **Q165137 (merisier, *Prunus avium*) → E02 (*Rosa × damascena*)**, 224 couples attendus d'après la copie du 14.12. La ligne vient du lot N2 et le lot N3a n'y touche pas. Si la première application l'a suivie, des couples du merisier sont sur la rose de Damas. Les deux matières qui portent Q165137 (480024, 750005) sont deux roses. À voir avec E02, qui n'a pas de QID « ok ».
- **QID faux sur des matières** (tableau plus haut) : un oiseau pour l'orange amère, le néroli et le petitgrain bigarade ; un chêne pour la feuille d'oranger ; un muscle pour le lavandin. `n3-qid` les laisse. Leur cible LOTUS est déjà une fiche d'espèce et ne rapporte aucun couple (0 attendu), mais le QID reste faux sur la fiche.
- **540022 et 540033 portent un QID absent de Wikidata** (Q92908068, Q90461627), alors que leurs matières portent le bon (Q469652, Q585844). Poser le bon QID sur l'espèce et le vider sur la matière demanderait une décision de Ted.
- **E68 Cymbopogon martinii.** Wikidata écrit « Cymbopogon martini ». Le QID est le bon taxon, mais le binôme de l'annexe diffère d'une lettre : à trancher par Ted (garder la règle, ou corriger le binôme dans l'annexe).
- **Q1064573**, lu sur 480023 et 540023 (silphion, lot N3b), désigne aujourd'hui l'université Khazar.
- **Le lot N3b** (les dix paires de `n3-identifiants-differents.tsv`, Xylopia, Q156537, le silphion) n'est pas traité ici.

## Requêtes à rejouer sur une copie de la vraie base

```sql
-- Avant : les fiches d'espèce du lot N2 et leur QID (attendu : 18 lignes, wikidata_qid vide).
SELECT k.cle, p.id, p.name, p.latin_name, p.wikidata_qid
  FROM nettoyage_cles k JOIN plants p ON p.id = k.ligne_id
 WHERE k.table_nom = 'plants' ORDER BY k.cle;

-- Les matières rattachées et le QID de leur espèce (ce que n3-qid comparera).
SELECT r.origine, r.plant_id, p.name, p.wikidata_qid, r.espece_id, k.cle, e.wikidata_qid AS qid_espece
  FROM plante_rattachements r
  JOIN plants p ON p.id = r.plant_id
  LEFT JOIN plants e ON e.id = r.espece_id
  LEFT JOIN nettoyage_cles k ON k.table_nom = 'plants' AND k.ligne_id = r.espece_id
 WHERE r.type = 'matiere_de'
 ORDER BY r.origine, r.plant_id;

-- Après les créations : 137 clés E19 à E155, dont 132 avec un QID.
SELECT COUNT(*) AS cles, SUM(p.wikidata_qid IS NOT NULL AND p.wikidata_qid <> '') AS avec_qid
  FROM nettoyage_cles k JOIN plants p ON p.id = k.ligne_id
 WHERE k.table_nom = 'plants' AND CAST(SUBSTRING(k.cle, 2) AS UNSIGNED) BETWEEN 19 AND 155;

-- Après les rattachements : 138 lignes du lot N3, toutes « matiere_de ».
SELECT type, COUNT(*) FROM plante_rattachements WHERE origine = 'nettoyage-N3' GROUP BY type;

-- Après n3-qid : ce qui a été archivé (17 fiches d'espèce, environ 162 matières).
SELECT LEFT(raison, 70) AS raison, COUNT(*) FROM archive_valeurs
 WHERE origine = 'nettoyage-N3' GROUP BY LEFT(raison, 70);

-- Les QID encore portés par plusieurs fiches (le nombre doit baisser après n3-qid).
SELECT wikidata_qid, COUNT(*) AS fiches, GROUP_CONCAT(id ORDER BY id) AS ids
  FROM plants WHERE wikidata_qid IS NOT NULL AND wikidata_qid <> ''
 GROUP BY wikidata_qid HAVING COUNT(*) > 1 ORDER BY fiches DESC;
```

## Marche à suivre de Ted (Shell de Render)

Chaque commande se lance depuis le Shell du service, avec la connexion de `DATABASE_URL`. Chaque script est en `--liste` par défaut et n'écrit rien. Coller chaque sortie à Cowork. **Faire un export de la base avant le premier `--appliquer`.**

1. **Vérifier les QID sur Wikidata** (n'écrit rien) :
   ```bash
   node deploy/nettoyage/n3-qid-verifier.mjs
   ```
   Attendu : « 149 « ok », 6 « écart », 0 « introuvable » » et « Identique au fichier versionné ». S'il dit « Différent », s'arrêter et coller la sortie.
2. **Créer les 137 fiches d'espèce** :
   ```bash
   node deploy/nettoyage/n2-creations.mjs --annexe=n3
   ```
   Attendu : « 137 à créer, 0 signalées » et « QID : 132 fiches avec le QID vérifié (« ok »), 5 sans QID ». Puis :
   ```bash
   node deploy/nettoyage/n2-creations.mjs --annexe=n3 --appliquer
   ```
3. **Poser les 138 rattachements** :
   ```bash
   node deploy/nettoyage/n2-rattachements.mjs --annexe=n3
   ```
   Attendu : « 138 à poser (0 variétés, 138 matières), 0 déjà posés, 0 signalés ». Puis :
   ```bash
   node deploy/nettoyage/n2-rattachements.mjs --annexe=n3 --appliquer
   ```
4. **Le QID va à l'espèce** :
   ```bash
   node deploy/nettoyage/n3-qid.mjs
   ```
   Attendu : 17 « QID à poser » et E02 signalée ; environ 162 matières « à vider » ; environ 27 signalées (la liste est dans ce rapport). Le code 3 est normal ici. Puis :
   ```bash
   node deploy/nettoyage/n3-qid.mjs --appliquer
   ```
5. **Contrôle d'intégrité** :
   ```bash
   node deploy/nettoyage/controle-integrite.mjs
   ```
6. **LOTUS**, sur `/admin/bibliographie/lotus` :
   - ouvrir l'« Aperçu » de la lecture finie et coller à Cowork les comptes, « Une fiche par taxon » et « Ce que l'application écarte ou réunit, et pourquoi ». Attendu : les fiches E19 à E155 parmi les cibles, plus de 541 couples, 7 QID sautés ;
   - puis « Appliquer », et coller la ligne « fin » de son journal.

Un script rend le code 3 s'il a signalé ou refusé quelque chose, et le code 4 si `n2-rattachements` s'est arrêté : dans ce dernier cas, rien n'est écrit.
