# Rapport du lot N3 — section N3a : les espèces des matières premières, leurs QID, la seconde application LOTUS

> La section N3b (identifiants et corrections de fiches, 18.12) est à la fin de ce rapport, avec sa propre marche à suivre.

Branche `claude/confident-planck-q8l9k9`, partie de `main` (`dfa2d14`, lot N2 et ses compléments fusionnés) le 17.12.2026. Pull request en brouillon « Lot N3a — espèces des matières premières, QID vérifiés, cibles LOTUS ». Non fusionnée. Le complément du 17.12 (des QID qui ne sont pas la plante) est sur la même branche : sa section suit « En bref ».

**Aucune migration.** Le lot écrit dans les tables du lot N2 (`nettoyage_cles`, `plante_rattachements`), dans `plants` et dans `archive_valeurs`.

**Rien n'a été lancé sur la vraie base.** Les scripts ont tourné sur la base de test, avec des données synthétiques. La seule lecture extérieure est celle de Wikidata (service SPARQL public), pour vérifier les QID. La marche à suivre de Ted est à la fin.

## En bref

- **Les quatre fichiers de Ted** sont rangés tels quels dans `deploy/nettoyage/n3/` : `n3-creations.tsv` (137 espèces, E19 à E155), `n3-rattachements.tsv` (138 lignes), `n3-qid-a-verifier.tsv` (155 clés) et `n3-lotus-cibles-maj.tsv` (140 lignes). Un recoupement (hors dépôt) n'a trouvé aucun écart entre eux, ni avec les fichiers du lot N2.
- **Les clés E à trois chiffres.** `E\d{2}` refusait E100 à E155, à la fois dans les scripts et dans LOTUS. Le brief ne le prévoyait pas. Un test rouge, puis `E\d{2,3}`.
- **`n3-qid-verifier.mjs`** lit P225, P105 et P31 de chaque QID candidat sur Wikidata, puis écrit le verdict dans `n3-qid-verifies.tsv`, versionné. Résultat du 17.12 : **149 « ok », 6 « écart », 0 « introuvable »** (le détail est plus bas) ; **150 « ok » et 5 « écart »** après le complément (E68).
- **Les créations et les rattachements** passent par les scripts du lot N2, avec `--annexe=n3`, sans second moteur. Une espèce reçoit le QID vérifié s'il est « ok », sinon `NULL`. Note : « Fiche d'espèce créée par le nettoyage (lot N3, 17.12.2026) ». Origine « nettoyage-N3 ».
- **`n3-qid.mjs`** donne leur QID « ok » aux fiches E01 à E18. Il vide le QID d'une matière rattachée (lot N2 ou N3, `matiere_de`) quand c'est celui de son espèce, et archive la ligne d'abord. Un QID différent, ou une espèce sans QID, est signalé et laissé. Depuis le complément, un QID qui ne désigne pas une plante est vidé, et un QID d'espèce absent de Wikidata est remplacé par celui de la matière (voir le complément).
- **Les cibles de LOTUS** : 137 lignes de `n2-lotus-cibles.tsv` passent d'une cible vide à la clé de l'espèce. Les 3 autres lignes de la mise à jour restent telles quelles. Il y a 218 lignes avant et après.
- **À savoir avant l'aperçu LOTUS.** Les 541 couples de la copie du 14.12 sont un plancher. Ils avaient été comptés contre la matière, alors que les fiches d'espèce E19 à E155 partent vides. Exemple : Q500 comptait 0 couple nouveau, parce que le citron 30002 les portait déjà ; sur E55, ils seront tous nouveaux.

## Complément du 17.12 : des QID qui ne sont pas la plante

Demandé par Ted avant la fusion, sur la même branche. Rien n'a été lancé sur la vraie base.

### En bref

- **Q165137 n'est pas la rose de Damas.** C'est *Prunus avium*, le merisier. L'application LOTUS du 17.12 (lot 90001) a posé sur E02 (3000003) 223 couples du merisier, avec leurs liens. Un nouveau script, `deploy/nettoyage/n3-retrait-cibles-fausses.mjs`, les retire. Il lit `deploy/nettoyage/n3/n3-cibles-fausses.tsv`, dont la première ligne est Q165137 sur 3000003, lot 90001. Dans `n2-lotus-cibles.tsv`, Q165137 n'a plus de cible.
- **Q193178 n'est pas non plus la rose de Damas.** Il n'a pas de P225 : c'est un parti politique, « Les Verts - L'Alternative verte » (relu sur Wikidata le 17.12). Il n'a donc plus de cible, et **E02 reste sans composition LOTUS**.
- **Ce que désigne chaque QID** des cibles LOTUS (218) est relevé sur Wikidata par `deploy/nettoyage/n3-qid-natures.mjs`, dans `deploy/nettoyage/n3/n3-qid-natures.tsv` (versionné) : existence, libellé, P225, P31, taxon ou non, règne. Résultat : 198 plantes et 20 autres.
- **`n3-qid` lit ce fichier pour les 27 matières qu'il signalait :**
  - le QID est vidé, archivé d'abord, quand il désigne autre chose qu'une plante : pas un taxon, absent de Wikidata, ou taxon d'un autre règne ;
  - quand l'espèce porte un QID absent de Wikidata et que sa matière porte une plante dont le P225 est le binôme de l'espèce, ce QID est copié sur l'espèce, puis vidé sur la matière (540022 et 540033) ;
  - les autres restent signalés.
- **E68 s'écrit « Cymbopogon martini »** (décision de Ted). La clé passe « ok » avec Q2671107, et la création lui donne son QID.
- **Deux autres cibles sont vidées** en plus des deux demandées. Le brief ne les nommait pas ; le choix a été confirmé le 17.12, après la poussée du complément :
  - **Q165145** (*Quercus robur*, chêne pédonculé), porté par la feuille d'oranger 1860004, avait pour cible E08 (*Citrus × aurantium*). La paire est aussi dans `n3-cibles-fausses.tsv` : si le lot 90001 y a écrit, le retrait l'enlève, et la seconde application ne la reposera pas.
  - **Q311117** (*Senna*, un genre), porté par le copal 150009, avait pour cible E42 (*Bursera spp*) depuis la mise à jour de Ted. Le lot 90001 n'y a rien écrit (la cible était vide le 17.12), mais la seconde application y aurait posé 3 couples de *Senna*.

### Commit par commit

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| `bbca2d9` | Test rouge `server/nettoyage-n3-qid-natures.test.ts` : ce que désigne un QID (une plante, une sterne, un muscle, un parti, un QID absent, un QID fusionné), aller-retour du fichier, fichier versionné. | Rouge : le module manque. |
| `1a13ce4` | `deploy/nettoyage/n3-qid-natures.mjs`, `n3/n3-qid-natures.tsv` (`--ecrire`, 17.12), réponses enregistrées `server/test-support/wikidata/n3-qid-natures-reponses.json` (`tools/enregistrer-reponses-wikidata-n3.ts natures`). Par défaut, il compare et n'écrit rien. | 7 tests sur 7. Relancé en fin de session : « Identique au fichier versionné », code 0. |
| `69f8b27` | Test rouge `server/nettoyage-n3-retrait-cibles-fausses.test.ts`. Cas : un couple retiré, un lien retiré avec son jugement, une fiche l3- orpheline retirée, une fiche encore désignée gardée, relance sans effet. Rien n'est retiré sous un autre QID (Q1651370 compris, qui commence comme Q165137), sur une autre fiche, dans un autre lot, ni pour un lien validé. Une application en cours arrête le script. Une clé absente est signalée. Ajouté à `DB_DEPENDENT_TESTS` et à `pnpm test:nettoyage`. | Rouge : le script manque. |
| `1427796` | `deploy/nettoyage/n3-retrait-cibles-fausses.mjs` et `n3/n3-cibles-fausses.tsv` (2 lignes). | 5 tests sur 5. Sur la base de test, en ligne de commande, les deux lignes sont signalées (fiche 3000003 absente, clé E08 absente), rien n'est retiré, code 3. |
| `aae1694` | Test rouge, dans `server/nettoyage-n3-scripts.test.ts` : `n3-qid` vide un QID qui n'est pas un taxon (parti) ou qui est un taxon animal ; il copie le QID de la matière sur une espèce au QID absent de Wikidata, puis le vide. Restent signalés une autre plante (*Prunus avium*), un P225 qui n'est pas le binôme, un taxon sans règne connu. Archives, relance. Les cas existants reçoivent une table des natures vide. | Rouge : 3 échecs, 10 passent. |
| `07084f9` | `n3-qid.mjs` lit `n3-qid-natures.tsv` (étape 3 du script). | 13 tests sur 13. |
| `862e0f3` | Test rouge : cibles LOTUS. Quatre cibles vides, chacune avec sa raison. Chaque ligne de `n3-cibles-fausses.tsv` doit avoir une cible vide. Q469652 → 540022 et Q585844 → 540033 ne changent pas. Aucune fiche d'espèce E ne reçoit un taxon de plante dont le P225 n'est pas son binôme, sauf le synonyme du vétiver, nommé. Test du vérificateur : E68 « Cymbopogon martini », « ok », Q2671107. | Rouge : 5 échecs. La garde des binômes trouvait aussi E68. |
| `a910898` | `n2-lotus-cibles.tsv` : Q165137, Q193178, Q165145 et Q311117 passent sans cible, avec 0 couple attendu et une règle qui dit pourquoi. E68 passe à « Cymbopogon martini » dans 5 fichiers (lignes ci-dessous). `n3-qid-verifier --ecrire` est relancé sur Wikidata. | 31 tests sur 31 (cibles, vérificateur, clés, natures). Le vérificateur donne 150 « ok », 5 « écart », 0 « introuvable » ; seule la ligne E68 change. |
| `1cdd76e` | `docs/donnees/tables-lues-par-main.tsv` refait : le script de retrait lit six tables. | `pnpm tables-lues --verifier` : à jour. |
| `816a373` | Ce rapport (section du complément) et `CLAUDE.md`. | Requêtes à rejouer passées sur la base de test, sans erreur de syntaxe. |
| `d27f1e1` | Test rouge, trouvé à la relecture du script de retrait. Un lien du même lot et de la même fiche dont le détail est vide (NULL) rendait la condition SQL NULL. Ce lien n'était compté ni comme visé ni comme restant : sa fiche l3- aurait été retirée alors qu'il la désigne encore. | Rouge : 2 échecs, la fiche est comptée « à retirer ». |
| `33540d5` | La condition des liens visés passe par `COALESCE(…, FALSE)`. | 5 tests sur 5 ; `pnpm test:nettoyage` 54 sur 54 sur une base rechargée. |

Plus le commit qui ajoute ces deux lignes au rapport. Le commit `816a373` corrige aussi un mot d'un commentaire du test des cibles : *Vetiveria zizanioides* est un synonyme de *Chrysopogon zizanioides*, pas son basionyme (le message de `862e0f3` garde l'ancien mot).

**Lignes changées dans les fichiers de l'annexe** (`a910898`) :
- `n2/n2-lotus-cibles.tsv`, quatre lignes. La règle s'écrit telle quelle ; les colonnes « fiches lues » restent :
  - Q165137, `E02` → vide, 224 → 0, règle « Q165137 est Prunus avium, porté à tort par la rose de Damas ; aucune cible » ;
  - Q193178, `E02` → vide, règle « Q193178 est un parti politique (Les Verts - L'Alternative verte), pas Rosa × damascena : aucun P225 ; aucune cible » ;
  - Q165145, `E08` → vide, règle « Q165145 est Quercus robur, porté à tort par la feuille d'oranger 1860004 ; aucune cible » ;
  - Q311117, `E42` → vide, 3 → 0, règle « Q311117 est Senna (un genre de Fabaceae), porté à tort par le copal 150009 ; aucune cible ».
- E68 « Cymbopogon martinii » → « Cymbopogon martini », dans cinq fichiers :
  - `n3/n3-creations.tsv` et `n3/n3-qid-a-verifier.tsv`, demandés par le brief ;
  - les copies du nom : `n3/n3-rattachements.tsv` (« nom de l'espèce »), `n3/n3-lotus-cibles-maj.tsv` et `n2/n2-lotus-cibles.tsv` (règle de Q2671107).
- `n3/n3-qid-verifies.tsv`, ligne E68 : « écart », sans QID → « ok », Q2671107.

### Vérifications du complément

| Vérification | Résultat |
|---|---|
| `pnpm test` (sans base) | 182 fichiers, 2 315 tests passés, 1 ignoré. |
| `pnpm test:nettoyage` (base de test rechargée) | 7 fichiers, 54 tests, tous verts. |
| `pnpm test:litterature` (base de test rechargée) | 2 fichiers, 49 tests, tous verts. Le cas LOTUS (`litterature-lotus-taxon.cas.ts`) n'a pas changé : il lit 218 lignes. |
| `pnpm check`, `pnpm build:standalone` | Sans erreur ; construit. |
| `pnpm carte-des-references --verifier`, `pnpm tables-lues --verifier` | À jour (le second après `1cdd76e`). |
| `node deploy/nettoyage/n3-qid-verifier.mjs` et `n3-qid-natures.mjs` (Wikidata en ligne, 17.12, fin de session) | « Identique au fichier versionné », code 0, pour les deux. |
| `pnpm test:smoke`, `pnpm test:standalone`, `pnpm test:poids` | Pas lancés : le complément ne touche ni page, ni procédure, ni réponse. |

### Les 27 matières que `n3-qid` signalait

Ces données viennent de la copie du 14.12 (QID porté, fiches lues, couples attendus), du fichier des cibles de `main` le 17.12 (celui qu'a suivi le lot 90001) et de Wikidata (17.12). Les 27 ont toutes été lues par LOTUS sous leur QID dans la copie du 14.12 : leur numéro figure dans les « fiches lues » de la ligne du QID.

Sous la règle d'une fiche par taxon, le lot 90001 n'a écrit que sur la fiche cible du QID, jamais sur la matière elle-même. La colonne « 90001 » donne, pour ce QID, la cible du 17.12 et les couples attendus d'après la copie du 14.12. Pour les QID qui ne sont pas une plante, Wikidata ne relie aucun composé (P703) : la lecture rend 0 énoncé, et rien n'a pu être posé.

| Matière | Espèce | QID | Ce qu'il désigne (Wikidata, 17.12) | 90001 : cible, couples | `n3-qid` maintenant |
|---|---|---|---|---|---|
| 480024 Rosa × damascena | E02 | Q165137 | merisier, *Prunus avium* (plante) | **E02, 224 (223 posés selon Ted)** | signalée (autre plante). QID laissé, lot N3b. Cible vidée, couples retirés par le script de retrait. |
| 750005 Rose de Kazanlak | 1860002 | Q165137 | merisier (plante) | même ligne : E02 | signalée (autre plante). |
| 150009 Copal | E42 | Q311117 | *Senna*, un genre (plante) | aucune cible, 0 | signalée (autre plante). Cible E42 vidée. |
| 1860004 Feuille d'oranger sèche | E08 | Q165145 | chêne pédonculé, *Quercus robur* (plante) | E08, 0 attendu (copie du 14.12) | signalée (autre plante). Cible vidée, ligne 2 du retrait. |
| 480016 Copaifera spp. | E61 | Q1115847 | une galaxie | aucune cible, 0 | **vidé** (pas un taxon). |
| 480017 Protium spp. | E124 | Q1370297 | Screen Gems, société de production | aucune cible, 0 | **vidé**. |
| 690080 Cassie (Absolue) | E151 | Q158014 | (921) Jovita, un astéroïde | aucune cible, 0 | **vidé**. |
| 420002 Orange amère | E08 | Q27547 | sterne caugek (Animalia) | E08, 0 (aucun composé) | **vidé** (taxon animal). |
| 690175 Néroli | E08 | Q27547 | sterne caugek | même ligne | **vidé**. |
| 690237 Petitgrain bigarade | E08 | Q27547 | sterne caugek | même ligne | **vidé**. |
| 690109 Elemi | E11 | Q2943256 | « Cave 3rd Generation », article Wikimédia à plusieurs sujets | E11, 0 | **vidé**. |
| 1890009 MYRRH OIL | E13 | Q1177598 | huile de myrrhe, substance chimique | E13, 0 | **vidé** (pas un taxon ; voir « Ce qui reste ouvert »). |
| 690077 Citronnelle | 660766 | Q1077358 | absent de Wikidata | 660766, 0 | **vidé**. |
| 750007 Lavandin Grosso | 660907 | Q1394547 | muscle lombrical (anatomie) | 660907, 0 | **vidé**. |
| 450001 Hoja Santa | 540033 (porte Q90461627, absent) | Q585844 | *Piper auritum* (plante) | 540033, 117 : la bonne plante, gardés | **copié sur 540033, puis vidé**. |
| 660846 Copalme d'Amérique | 540022 (porte Q92908068, absent) | Q469652 | *Liquidambar styraciflua* (plante) | 540022, 67 : gardés | **copié sur 540022, puis vidé**. |
| 420005 Palmarosa | E68 | Q2671107 | *Cymbopogon martini* (plante) | aucune cible le 17.12, 43 | **à vider** comme les autres : E68 reçoit Q2671107 à sa création. |
| 750013 Ylang-ylang compact | E03 | Q25115158 | *Cananga odorata* var. *fruticosa* (variété) | E03, 0 | signalée (autre plante : une variété). |
| 780001 Mastiha | E06 | Q119999086 | *Pistacia lentiscus* var. *chia* (variété) | E06, 0 | signalée. |
| 360001 Coca amazonienne | E07 | Q50893488 | *Erythroxylum coca* var. *ipadu* (variété) | E07, 0 | signalée. |
| 30008 Vétiver | E12 | Q87591390 | *Vetiveria zizanioides* (synonyme) | E12, 0 | signalée (la même plante sous un autre nom). |
| 270008 Silphium | 480023 | Q15577996 | *Ferula drudeana* (plante) | aucune cible, 0 | signalée (lot N3b). |
| 150010 Labdanum | 690088 | Q789800 | *Cistus ladanifer* (plante) | 690088, 32 : gardés | selon le QID de 690088 : à vider s'il porte Q789800 ; sinon signalée, avec « son P225 est le binôme de l'espèce : le poser sur l'espèce est une décision de Ted » si le nom de 690088 est ce binôme. |
| 570010 Angélique | 660006 | Q207745 | *Angelica archangelica* (plante) | 660006, 62 : gardés | selon le QID de 660006 (idem). |
| 210006 Tonka (graine) | 690015 | Q901484 | *Dipteryx odorata* (plante) | 690015, 1 : gardé | selon le QID de 690015 (idem). |
| 210030 Cannabis feuille sèche #3 | 330001 | Q26726 | *Cannabis sativa* (plante) | 330001, 0 | selon le QID de 330001 (idem). |
| 570008 Camphrier | 690104 | Q158722 | *Cinnamomum camphora* (plante) | 690104, 0 | selon le QID de 690104 (idem). |

**En tout**, sur ces 27 lignes :

| `n3-qid` | Lignes | Matières |
|---|---|---|
| QID vidé parce qu'il ne désigne pas une plante | 10 | 480016, 480017, 690080, 420002, 690175, 690237, 690109, 1890009, 690077, 750007 |
| QID copié sur l'espèce, puis vidé | 2 | 450001, 660846 |
| QID vidé comme les autres, après le correctif de E68 | 1 | 420005 |
| Signalées, une autre plante | 9 | 480024, 750005, 150009, 1860004, 750013, 780001, 360001, 30008, 270008 |
| Selon le QID que porte l'espèce existante | 5 | 150010, 570010, 210006, 210030, 570008 |

**Couples posés par le lot 90001 sous un QID qui n'est pas la plante :** d'après ces données, seulement Q165137 sur E02. Q165145 sur E08 attendait 0 couple ; sa ligne de retrait le vérifiera sur la vraie base. Les autres QID faux n'ont aucun composé sur Wikidata. Les lignes 540033, 540022, 690088, 660006 et 690015 portent la bonne plante : leurs couples restent.

**Pas une plante, mais légitime :** deux QID des cibles ne sont pas des plantes et restent tels quels.
- Q904074, *Evernia prunastri*, est un lichen (règne Fungi). C'est l'espèce E73 de la mousse de chêne, et sa cible E73 reste. La matière 1050001 porte le QID de son espèce : elle est vidée comme les autres, sans passer par la règle des natures.
- Q81214, le cachalot de l'ambre gris, était déjà sans cible.

`n3-qid` ne vide un QID « pas une plante » que sur une matière dont le QID diffère de celui de son espèce.

### Ce que le retrait fera sur la vraie base

`node deploy/nettoyage/n3-retrait-cibles-fausses.mjs`, ligne par ligne :

- **Q165137 sur 3000003 (E02), lot 90001.**
  - **Couples :** environ **223** couples « LOTUS (Wikidata) » retirés, archivés d'abord. Ce sont ceux que ses liens ont créés et dont les notes disent « (lot 90001, » et « trouvé dans Q165137, ». Un couple soutenu par un autre lien (automatique ou validé) d'un autre QID reste ; il n'y en a pas, puisque Q193178 ne rapporte rien.
  - **Liens :** au moins autant de liens A, un par couple et par référence, avec leurs jugements. Un lien validé ou rejeté par un administrateur reste, et il est compté.
  - **Fiches :** les fiches l3- que plus rien ne désigne ensuite. La session ne peut pas les compter : la liste le dira.
  - `plant_molecules` baisse d'environ 223.
- **Q165145 sur E08, lot 90001** : 0 attendu. Si la liste en trouve, les retirer est voulu.

Restent en place : les lectures (`litterature_lotus_lectures`, `litterature_lotus_enonces`), les lots, et le QID des fiches. Le QID de 480024 relève du lot N3b. Une application LOTUS « en cours » arrête le script (code 3).

### Ce qui reste ouvert (complément)

- **1890009 MYRRH OIL** porte Q1177598, « myrrh oil » : le QID du produit lui-même, pas une erreur. La règle du brief le vide (pas un taxon). Il est archivé, et peut être reposé à la main si Ted veut garder les QID de produits. Le rapport N3a l'avait relevé comme seul QID de produit.
- **Les cinq espèces existantes sans QID connu** (690088, 660006, 690015, 330001, 690104). Si elles n'ont pas de QID, leur matière reste signalée, et le motif dit si le P225 est leur binôme. Copier le QID sur ces espèces serait le même geste que pour 540022 et 540033, mais le brief ne le demande que pour un QID absent de Wikidata. À décider par Ted.
- **La copie sur 540022 et 540033** suppose que le `latin_name` ou le `name` de ces fiches est exactement le binôme (« Liquidambar styraciflua », « Piper auritum »), à la casse, aux espaces et au signe × près. La session ne peut pas le voir. Sinon, la matière reste signalée avec le motif, et rien n'est copié.
- **Les variétés** (E03, E06, E07) et le synonyme du vétiver (E12) : ces QID désignent bien la plante, sous un rang ou un nom différents. Ils restent sur la matière, signalés. Leur cible reste la fiche d'espèce : la composition d'une variété va à l'espèce.
- **Les QID faux sans composé** (Q27547, Q2943256, Q1177598, Q1394547, Q1077358, Q1115847, Q1370297, Q158014 et les autres absents de Wikidata) gardent leur ligne dans `n2-lotus-cibles.tsv`. Une fois `n3-qid` passé, plus aucune fiche ne les porte, et ils ne seront plus lus.
- **Relevé hors périmètre, non corrigé.** Le contrôle « LOTUS » de `/admin` (`lotusEnrichment.getStats`, `server/routers/lotus-enrichment.ts`) interroge `wdt:P703 wd:Q193178` en croyant lire la rose de Damas, et annonce « Rosa damascena molecules found ». Q193178 étant un parti politique, il répondra toujours « No results ».

## Commit par commit (N3a)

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

155 clés, 162 candidats : **149 « ok », 6 « écart », 0 « introuvable »**. Aucun doublon : deux clés n'ont jamais le même QID « ok ». Après le complément (E68 « Cymbopogon martini », décision de Ted) : **150 « ok », 5 « écart »**.

Les six écarts. Aucun QID ne sera écrit pour ces clés ; leurs matières gardent le leur et sont signalées par `n3-qid` :

| Clé | Binôme attendu | Candidat | Ce que Wikidata dit |
|---|---|---|---|
| E02 | Rosa × damascena | Q165137, Q193178 | Q165137 est *Prunus avium* (merisier) ; Q193178 est un parti politique. |
| E42 | Bursera spp | Q311117 | *Senna*, un genre. |
| E61 | Copaifera sp | Q1115847 | Une galaxie. |
| E68 | Cymbopogon martinii | Q2671107 | P225 « Cymbopogon martini » (une lettre de moins) : bien le palmarosa sur Wikidata, mais le binôme diffère. **Tranché par Ted au complément : « Cymbopogon martini », « ok ».** |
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
2. **`n2-creations --annexe=n3`** : « Total : 0 créées, 137 à créer, 0 déjà créées, 0 signalées. » et « QID : 133 fiches avec le QID vérifié (« ok »), 4 sans QID. » Les quatre sans QID sont E42, E61, E124 et E151 (« verdict « écart » ») ; E68 a reçu le sien au complément. Chaque création dit sa catégorie (celle de la matière rattachée) et ses homonymes attendus (la matière, quand elle porte déjà le binôme). Une autre fiche qui porterait déjà le binôme serait signalée ; la session ne peut pas le vérifier.
3. **`n2-rattachements --annexe=n3`**, après les créations : « Total : 138 lignes — 0 posés, 138 à poser (0 variétés, 138 matières), 0 déjà posés, 0 signalés. » Avant les créations, il s'arrête (code 4) en nommant les clés absentes.
4. **`n3-qid`** :
   - **Fiches d'espèce E01 à E18** : 17 « QID à poser » et 1 signalée, E02 (« verdict « écart » … laissée sans QID »). Cela suppose qu'aucune n'a reçu de QID depuis le lot N2 ; sinon « porte déjà ».
   - **Matières** : environ 175 « à vider », dont 10 « ne désigne pas une plante » ; 2 QID d'espèce « à copier » (540022, 540033) ; entre 9 et 14 signalées. Ce sont les 27 du tableau suivant, rangées par le complément (tableau « Les 27 matières »). Le code est 3, ce qui est attendu : `--appliquer` écrit le reste et laisse les signalées.

Les matières que `n3-qid` signalait avant le complément, d'après le QID qu'elles portaient le 14.12 (ce que le script en fait maintenant est dans la section du complément). Les libellés ont été lus sur Wikidata le 17.12 :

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
- **Onze QID sont sautés** : les quatre du complément (Q165137, Q165145, Q193178, Q311117) et Q1064573, Q1267255, Q15577996, Q156537, Q81214, Q90461627, Q92908068. Avec Q311117 sans cible, le plancher passe de 541 à 538 couples. Les deux derniers sont 540033 et 540022 : leur QID est absent de Wikidata et ne rapporte rien. Leur composition vient par Q585844 et Q469652, dont la cible est déjà 540033 et 540022.
- **Si le code est déployé avant les créations**, les 137 QID sont sautés. Le motif dit « clé Exx absente de nettoyage_cles : lancer d'abord deploy/nettoyage/n2-creations.mjs --annexe=n3 ». Rien n'est écrit sur la matière.

## Ce qui n'a pas pu être vérifié

- **Les sorties sur la vraie base.** Les nombres ci-dessus sont tirés des fichiers. En particulier, la session ne peut pas savoir :
  - si une autre fiche porte déjà l'un des 137 binômes (création signalée) ;
  - quel QID portent aujourd'hui les matières et les sept fiches existantes ;
  - si E01 à E18 ont reçu un QID depuis le lot N2.
- **Le nombre de couples de la seconde application** : voir ci-dessus. Seul l'aperçu le dira.
- **Wikidata depuis Render.** Le vérificateur lit `query.wikidata.org` ; la session l'a joint par son proxy. Si le Shell de Render ne peut pas le joindre, le fichier versionné reste valable : la vérification du 17.12 y est écrite. L'étape 1 de la marche à suivre devient alors un contrôle facultatif.

## Ce qui reste ouvert, relevé hors périmètre (non corrigé) — N3a, avant le complément

- **Traité au complément.** **Q165137 (merisier, *Prunus avium*) → E02 (*Rosa × damascena*)**, 224 couples attendus d'après la copie du 14.12. La ligne vient du lot N2 et le lot N3a n'y touche pas. Si la première application l'a suivie, des couples du merisier sont sur la rose de Damas. Les deux matières qui portent Q165137 (480024, 750005) sont deux roses. À voir avec E02, qui n'a pas de QID « ok ».
- **Traité au complément.** **QID faux sur des matières** (tableau plus haut) : un oiseau pour l'orange amère, le néroli et le petitgrain bigarade ; un chêne pour la feuille d'oranger ; un muscle pour le lavandin. `n3-qid` les laisse. Leur cible LOTUS est déjà une fiche d'espèce et ne rapporte aucun couple (0 attendu), mais le QID reste faux sur la fiche.
- **Traité au complément.** **540022 et 540033 portent un QID absent de Wikidata** (Q92908068, Q90461627), alors que leurs matières portent le bon (Q469652, Q585844). Poser le bon QID sur l'espèce et le vider sur la matière demanderait une décision de Ted.
- **Traité au complément (« Cymbopogon martini »).** **E68 Cymbopogon martinii.** Wikidata écrit « Cymbopogon martini ». Le QID est le bon taxon, mais le binôme de l'annexe diffère d'une lettre : à trancher par Ted (garder la règle, ou corriger le binôme dans l'annexe).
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

-- Complément : avant le retrait, ce que le lot 90001 a écrit sous Q165137 sur 3000003 (E02).
SELECT l.statut, COUNT(*) AS liens, SUM(l.couple_cree) AS couples_crees, COUNT(DISTINCT l.bibliography_entry_id) AS fiches
  FROM litterature_liens l
 WHERE l.methode = 'A' AND l.lot_id = 90001 AND l.plant_id = 3000003 AND l.detail LIKE '%trouvé dans Q165137 ;%'
 GROUP BY l.statut;
SELECT COUNT(*) AS couples FROM plant_molecules
 WHERE plant_id = 3000003 AND source = 'LOTUS (Wikidata)'
   AND notes LIKE '%(lot 90001,%' AND notes LIKE '%trouvé dans Q165137,%';

-- Complément : les 27 matières — lues par LOTUS sous quel QID ?
SELECT x.plant_id, x.plante_qid, x.etat, x.enonces, x.lot_id FROM litterature_lotus_lectures x
 WHERE x.plant_id IN (480024, 750005, 150009, 1860004, 480016, 480017, 690080, 420002, 690175, 690237, 690109,
                      1890009, 690077, 750007, 450001, 660846, 420005, 750013, 780001, 360001, 30008, 270008,
                      150010, 570010, 210006, 210030, 570008)
 ORDER BY x.plant_id, x.lot_id;

-- Complément : ce que le lot 90001 a posé sous chacun de leurs QID, et sur quelle fiche.
SELECT q.qid, l.plant_id, COUNT(*) AS liens, SUM(l.couple_cree) AS couples_crees
  FROM (SELECT 'Q165137' AS qid UNION ALL SELECT 'Q311117' UNION ALL SELECT 'Q165145' UNION ALL SELECT 'Q1115847'
        UNION ALL SELECT 'Q1370297' UNION ALL SELECT 'Q158014' UNION ALL SELECT 'Q27547' UNION ALL SELECT 'Q2943256'
        UNION ALL SELECT 'Q1177598' UNION ALL SELECT 'Q1077358' UNION ALL SELECT 'Q1394547' UNION ALL SELECT 'Q585844'
        UNION ALL SELECT 'Q469652' UNION ALL SELECT 'Q2671107' UNION ALL SELECT 'Q25115158' UNION ALL SELECT 'Q119999086'
        UNION ALL SELECT 'Q50893488' UNION ALL SELECT 'Q87591390' UNION ALL SELECT 'Q15577996' UNION ALL SELECT 'Q789800'
        UNION ALL SELECT 'Q207745' UNION ALL SELECT 'Q901484' UNION ALL SELECT 'Q26726' UNION ALL SELECT 'Q158722') q
  JOIN litterature_liens l ON l.methode = 'A' AND l.lot_id = 90001 AND l.detail LIKE CONCAT('%trouvé dans ', q.qid, ' ;%')
 GROUP BY q.qid, l.plant_id ORDER BY q.qid, l.plant_id;

-- Complément : les cinq espèces existantes dont la matière dépend (QID porté aujourd'hui).
SELECT id, name, latin_name, wikidata_qid FROM plants WHERE id IN (690088, 660006, 690015, 330001, 690104, 540022, 540033);

-- Complément : après le retrait, ce qui a été archivé (origine nettoyage-N3, raison « complément N3a »).
SELECT table_nom, COUNT(*) FROM archive_valeurs
 WHERE origine = 'nettoyage-N3' AND raison LIKE 'complément N3a%' GROUP BY table_nom;

-- Les QID encore portés par plusieurs fiches (le nombre doit baisser après n3-qid).
SELECT wikidata_qid, COUNT(*) AS fiches, GROUP_CONCAT(id ORDER BY id) AS ids
  FROM plants WHERE wikidata_qid IS NOT NULL AND wikidata_qid <> ''
 GROUP BY wikidata_qid HAVING COUNT(*) > 1 ORDER BY fiches DESC;
```

## Marche à suivre de Ted (Shell de Render)

Chaque commande se lance depuis le Shell du service, avec la connexion de `DATABASE_URL`. Chaque script est en `--liste` par défaut et n'écrit rien. Coller chaque sortie à Cowork. **Faire un export de la base avant le premier `--appliquer`.**

0. **D'abord, retirer ce que LOTUS a posé sous un QID qui n'est pas la plante** (complément ; avant les créations) :
   ```bash
   node deploy/nettoyage/n3-retrait-cibles-fausses.mjs
   ```
   Attendu : aucune ligne « SIGNALÉE » ; « Q165137 sur 3000003 (E02), lot 90001 » avec environ 223 couples « à retirer » et au moins autant de liens ; « Q165145 sur … (E08), lot 90001 » avec probablement 0 ; le nombre de fiches l3- à retirer. S'il s'arrête (« application LOTUS en cours ») ou signale une ligne, s'arrêter et coller la sortie. Puis :
   ```bash
   node deploy/nettoyage/n3-retrait-cibles-fausses.mjs --appliquer
   ```
1. **Vérifier les QID sur Wikidata** (n'écrit rien) :
   ```bash
   node deploy/nettoyage/n3-qid-verifier.mjs
   ```
   Attendu : « 150 « ok », 5 « écart », 0 « introuvable » » et « Identique au fichier versionné ». S'il dit « Différent », s'arrêter et coller la sortie. Facultatif, même règle : `node deploy/nettoyage/n3-qid-natures.mjs` (« 198 plantes, 20 autres », « Identique au fichier versionné »).
2. **Créer les 137 fiches d'espèce** :
   ```bash
   node deploy/nettoyage/n2-creations.mjs --annexe=n3
   ```
   Attendu : « 137 à créer, 0 signalées » et « QID : 133 fiches avec le QID vérifié (« ok »), 4 sans QID ». Puis :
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
   Attendu : 17 « QID à poser » et E02 signalée ; 2 QID d'espèce « à copier » (540022 : Q92908068 → Q469652, 540033 : Q90461627 → Q585844) ; environ 175 matières « à vider », dont 10 « ne désigne pas une plante » ; entre 9 et 14 signalées (la liste des 27 est dans la section du complément). Le code 3 est normal ici. Puis :
   ```bash
   node deploy/nettoyage/n3-qid.mjs --appliquer
   ```
5. **Contrôle d'intégrité** :
   ```bash
   node deploy/nettoyage/controle-integrite.mjs
   ```
6. **LOTUS**, sur `/admin/bibliographie/lotus` :
   - ouvrir l'« Aperçu » de la lecture finie et coller à Cowork les comptes, « Une fiche par taxon » et « Ce que l'application écarte ou réunit, et pourquoi ». Attendu : les fiches E19 à E155 parmi les cibles, plus aucune ligne vers E02, plus de 538 couples, 11 QID sautés ;
   - puis « Appliquer », et coller la ligne « fin » de son journal.

Un script rend le code 3 s'il a signalé ou refusé quelque chose, et le code 4 si `n2-rattachements` s'est arrêté : dans ce dernier cas, rien n'est écrit.

---

# Section N3b — identifiants et corrections de fiches (18.12)

Branche `claude/confident-planck-q8l9k9`, repartie de `main` après la fusion du lot N3a (`adb1007`, pull request #27) le 18.12.2026. Pull request en brouillon « Lot N3b — identifiants et corrections de fiches ». Non fusionnée.

**Aucune migration.** Les scripts écrivent dans `plants`, `plant_molecules`, `molecule_plant_sources`, `litterature_liens`, `molecules` et `archive_valeurs` (origine « nettoyage-N3 »), et le lot modifie deux fichiers de `deploy/nettoyage/n2/` (`n2-lotus-cibles.tsv`) et `n3/` (`n3-qid-natures.tsv`).

**Rien n'a été lancé sur la vraie base.** Les scripts ont tourné sur la base de test, avec des fiches synthétiques. Les lectures du réseau (Wikidata par son service SPARQL, GBIF par `api.gbif.org/v1/species`, PubChem par PUG REST) ont été faites dans la session, en lecture seule ; leur résultat est versionné en TSV (`deploy/nettoyage/n3/`), et les scripts n'écrivent que ce que ces fichiers disent. GBIF et PubChem n'étaient pas permis par le réseau de la session : les deux hôtes ont été ajoutés à l'environnement, avec l'accord de l'utilisateur.

## En bref (N3b)

- **A. Les dix paires.** Dans chaque paire, le QID gardé est le bon. Les QID absorbés n'existent plus sur Wikidata (cinq), sont un synonyme (Q65932111 « Cajanus indicus ») ou l'espèce au lieu de la sous-espèce (Q15238952 « Cymbopogon caesius »). Seule exception : 480024 / 30010, où aucun des deux n'est la rose (Q165137 est le merisier, Q193178 le parti « Les Verts ») : signalée, réglée par D2. Pour GBIF, le babassu garde 2732877 (l'autre clé est « DOUBTFUL »). Deux clés sont signalées, pas écrites : Cajanus (2960386 est un synonyme ; la clé acceptée est 7587087, mais la paire portait la même clé des deux côtés) et Cymbopogon caesius subsp. giganteus (GBIF ne connaît pas la sous-espèce : 4151098 renvoie à l'espèce *Cymbopogon giganteus*). Seule écriture attendue : le nom latin de 2100136 devient « Cajanus cajan ».
- **B. Corrections.** Xylopia (690128) : nom latin « Xylopia aethiopica » ; les couples de poivre noir vont à E15, le détail par source sort en `--liste`. **Son QID (Q2717116) n'est pas écrit** : le lot N3a a créé E155 « Xylopia aethiopica » avec ce QID, et une seconde fiche du taxon serait ce que le lot défait ailleurs. Le script le signale ; Ted tranche (rattacher 690128 à E155). **Q156537 n'est ni Dracaena ni Gossypium** : c'est « violence domestique ». Les deux fiches le perdent : Q158009 (*Dracaena*, plante ; un homonyme animal, Q655798, est écarté) et Q719312 (*Gossypium*). Silphium : renommée, mentions du silphion antique retirées des notes. Bigaradier : proposition « néroli », avec une réserve (plus bas).
- **C. Molécules.** Trois structures corrigées d'après le CAS : Humulone (442495, la pulégone → 442911), Aldéhyde C-12 (61031, le MNA → 8194, dodécanal), (E)-α-bisabolène (24798703 → 5315468). Le MNA est juste. **« Epi-β-santalène » est à trancher** : son CAS (25532-79-0) est celui du trans-α-bisabolène, et son nom désigne un autre composé (CID 11106484). **Cade et les deux extraits restent en place, signalés** : le moteur ne sait pas reporter une fiche d'une table vers une autre, et le brief demande de le dire plutôt que d'inventer un mécanisme.
- **D. Restes du lot N3a.** Trois QID vidés (1860004, 480024, 750005). E02 reçoit Q578904 (« Rosa × damascena », rang nothoespèce), et la ligne Q578904 → E02 entre dans les cibles LOTUS. Les huit cibles qui partaient d'un QID qui n'est pas une plante sont vidées dans `n2-lotus-cibles.tsv` ; `n3-restes` vérifie sur la base qu'aucune lecture n'y a d'énoncé, et s'arrête sinon. Cannabis 330001 reçoit Q26726 (Q41572249 est un livre). Les propositions D4 (trois genres) et D5 (E151 dans E20) ne sont pas écrites.
- **Trois étiquettes du brief sont croisées** : Q2943256 est « Cave 3rd Generation », Q1370297 est Screen Gems, et Q1077358 n'existe pas sur Wikidata. Les règles écrites dans `n2-lotus-cibles.tsv` suivent Wikidata, pas le brief.

## Commit par commit (N3b)

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| `1316522` | Les quatre annexes du brief, telles quelles : `n3-identifiants-differents.tsv`, `n3-corrections.tsv`, `n3-restes.tsv`, `n3-molecules.tsv`. | Relues contre le brief, octet par octet (tabulations). |
| `7420663` | `n3b-verifier.mjs` : lectures de Wikidata, parties « corrections », « restes », « produits » (et les parties A et C pour Wikidata) ; `--ecrire` écrit les TSV, sans lui le script compare (code 3 si différent). `n3-corrections-verifiees.tsv`, `n3-restes-verifies.tsv`, `n3-produits-proposes.tsv`. Réponses enregistrées (`server/test-support/n3b/`), outil `tools/enregistrer-reponses-n3b.ts`. Test qui rejoue les réponses et retrouve les fichiers versionnés. | `server/nettoyage-n3b-verifier.test.ts` vert. |
| `295c03d` | Tests rouges des quatre scripts (`server/nettoyage-n3b.test.ts`, fiches à partir de 9 890 000, clé E991). Ajouté à `DB_DEPENDENT_TESTS` et à `pnpm test:nettoyage`. | Échoue au chargement : scripts absents. |
| `6b7d211` | Les quatre scripts et le moteur : `fusionner.mjs` prend une origine et un filtre, et exporte `deplacerLignes` (une partie des couples d'une fiche vers une autre, même règle de conflit que la fusion). `n3b-commun.mjs` (lecture des fichiers, écriture d'un champ avec archive, `WHERE … <=> valeur lue`). | Les tests du commit précédent passent. |
| `69c5af9` | Tests rouges du fichier des cibles : les huit cibles vides avec leur raison, la ligne Q578904 → E02, 219 lignes. | Échouent avant le commit suivant. |
| `173d165` | `n2-lotus-cibles.tsv` : huit cibles vidées, ligne Q578904 → E02. `n3-qid-natures.tsv` refait sur Wikidata : seule la ligne Q578904 s'ajoute. | Tests verts. |
| `af4d641` | Lectures de GBIF et de PubChem (parties A et C) : `n3-identifiants-verifies.tsv`, `n3-molecules-verifiees.tsv`, réponses enregistrées, tests qui les rejouent. | Verts. **Règle 9 :** ces tests et les règles du vérificateur qu'ils couvrent sont dans le même commit que la lecture : leurs fichiers n'existent qu'après elle. |
| `546181e` | Le compte du cas LOTUS par taxon passe à 219 lignes (78 + 140 + 1) ; `tables-lues-par-main.tsv` refait par `pnpm tables-lues`. | `test:litterature` 49/49 ; `nettoyage-carte.test.ts` vert. |
| `8ea51de` | Test rouge : un QID déjà porté par une autre fiche n'est pas écrit par `n3-corrections` (cas de 690128 et E155). | Échoue (2 cas). |
| `c5b031a` | `n3-corrections` cherche les autres porteurs d'un QID avant de l'écrire ; s'il y en a, la ligne est signalée. | Vert. |
| `e0ccbee` | `n3-produits-proposes.tsv` relu : deux espèces (660766, 660907) n'ont plus de QID depuis le vidage de leurs cibles, leurs matières n'ont rien à chercher. | Relecture du 18.12 : les quatre autres parties identiques aux fichiers versionnés. |
| `40f6038` | `tables-lues-par-main.tsv` refait : la garde lit `nettoyage_cles`. | `nettoyage-carte.test.ts` vert ; `pnpm test` vert. |
| (ce commit) | Ce rapport, CLAUDE.md. | — |

## Vérifications (N3b)

| Vérification | Résultat |
|---|---|
| `pnpm test` | 2 329 réussis, 1 ignoré (183 fichiers) |
| `pnpm test:nettoyage` (base de test rechargée) | 66 sur 66 |
| `pnpm test:litterature` (base de test rechargée) | 49 sur 49 |
| `pnpm check` | sans erreur |
| `pnpm build:standalone` | réussie |
| `n3b-verifier.mjs` sans `--ecrire` (Wikidata, GBIF, PubChem relus le 18.12) | identifiants, corrections, restes, molécules : identiques aux fichiers versionnés ; produits : deux lignes différaient (fichier écrit avant le vidage des cibles), réécrit au commit `e0ccbee` |
| Les quatre scripts en `--liste` sur la base de test, avec les vrais fichiers | tournent sans erreur ; les fiches sont absentes de la base de test, donc signalées ; les huit cibles « vidées sans retrait » (aucune lecture) |

La partie « produits » n'a pas de réponses enregistrées ni de test qui la rejoue : c'est une proposition, que rien n'écrit dans la base ; elle se relit sur le réseau.

Non lancés : `pnpm test:smoke`, `pnpm test:standalone`, `pnpm test:poids`. Le lot ne change ni page, ni procédure, ni réponse publique.

## A. Les dix paires d'identifiants : `n3-identifiants-verifies.tsv`

Règles appliquées : un QID est juste si son P225 est le binôme de la fiche gardée (sans le « × » ni la casse), au rang de la fiche (espèce, hybride ou sous-espèce), avec P31 « taxon » et le règne Plantae. Une clé GBIF est juste si elle est « ACCEPTED » pour ce nom ; une clé « SYNONYM » renvoie à son `acceptedKey`. Pour 2100136, le binôme est le nom accepté décidé par Ted (« Cajanus cajan »), pas le nom porté. Le benjoin est tranché par Ted : les valeurs gardées sont reprises telles quelles, la lecture est donnée pour mémoire.

```tsv
fiche	champ	valeur gardée	valeur absorbée	valeur retenue	preuve
660856	wikidata_qid	Q2719018	Q87065787	Q2719018	binôme « Anadenanthera colubrina » : Q2719018 « Anadenanthera colubrina », P225 « Anadenanthera colubrina », rang espèce, taxon, règne Plantae : juste ; Q87065787 n'existe pas sur Wikidata : absent de Wikidata
240002	wikidata_qid	Q1379627	Q38848577	Q1379627	binôme « Aquilaria crassna » : Q1379627 « Aquilaria crassna », P225 « Aquilaria crassna », rang espèce, taxon, règne Plantae : juste ; Q38848577 n'existe pas sur Wikidata : absent de Wikidata
660847	wikidata_qid	Q683404	Q128607860	Q683404	binôme « Argemone mexicana » : Q683404 « Argémone mexicaine », P225 « Argemone mexicana », rang espèce, taxon, règne Plantae : juste ; Q128607860 n'existe pas sur Wikidata : absent de Wikidata
660853	gbif_id	2732877	8174773	2732877	« Attalea speciosa » (SPECIES) : GBIF 2732877 « Attalea speciosa » SPECIES ACCEPTED ; GBIF 8174773 « Attalea speciosa » SPECIES DOUBTFUL
2100136	wikidata_qid	Q632559	Q65932111	Q632559	binôme « Cajanus cajan » (nom accepté « Cajanus cajan », décision de Ted ; la fiche porte « Cajanus indicus ») : Q632559 « pois d'Angole ( Cajanus cajan) », P225 « Cajanus cajan », rang espèce, taxon, règne Plantae : juste ; Q65932111 « Cajanus indicus », P225 « Cajanus indicus », rang espèce, taxon, règne Plantae : P225 ≠ « Cajanus cajan »
2100136	gbif_id	2960386	2960386		« Cajanus cajan » (SPECIES) (nom accepté « Cajanus cajan », décision de Ted ; la fiche porte « Cajanus indicus ») : GBIF 2960386 « Cajanus indicus » SPECIES SYNONYM → 7587087 ; GBIF 7587087 « Cajanus cajan » SPECIES ACCEPTED ; la clé est la même dans la paire (seul le QID différait) : proposition 7587087, signalée, Ted tranche
2100136	latin_name	Cajanus indicus	Cajanus indicus	Cajanus cajan	décision de Ted (n3-corrections.tsv) ; Q632559 « pois d'Angole ( Cajanus cajan) », P225 « Cajanus cajan », rang espèce, taxon, règne Plantae
660765	wikidata_qid	Q50920499	Q15238952	Q50920499	binôme « Cymbopogon caesius subsp. giganteus » : Q15238952 « Cymbopogon caesius », P225 « Cymbopogon caesius », rang espèce, taxon, règne Plantae : P225 ≠ « Cymbopogon caesius subsp. giganteus » ; Q50920499 « Cymbopogon caesius subsp. giganteus », P225 « Cymbopogon caesius subsp. giganteus », rang sous-espèce, taxon, règne Plantae : juste
660765	gbif_id	4151098	4151099		« Cymbopogon caesius subsp. giganteus » (SUBSPECIES) : GBIF 4151098 « Cymbopogon caesius giganteus » SUBSPECIES SYNONYM → 4139089 ; GBIF 4139089 « Cymbopogon giganteus » SPECIES ACCEPTED ; GBIF 4151099 « Cymbopogon caesius » SPECIES ACCEPTED ; aucune clé acceptée pour ce nom : signalée
660094	wikidata_qid	Q30959	Q35084285	Q30959	binôme « Datura stramonium » : Q30959 « Datura stramonium », P225 « Datura stramonium », rang espèce, taxon, règne Plantae : juste ; Q35084285 n'existe pas sur Wikidata : absent de Wikidata
630012	wikidata_qid	Q2714702	Q39999838	Q2714702	binôme « Tagetes lucida » : Q2714702 « Tagetes lucida », P225 « Tagetes lucida », rang espèce, taxon, règne Plantae : juste ; Q39999838 n'existe pas sur Wikidata : absent de Wikidata
480024	wikidata_qid	Q165137	Q193178		binôme « Rosa × damascena » : Q165137 « merisier », P225 « Prunus avium », rang espèce, taxon, règne Plantae : P225 ≠ « Rosa × damascena » ; Q193178 « Les Verts - L'Alternative verte », aucun P225, pas un taxon (parti politique (Q7278)) : pas un taxon ; aucun des deux n'est juste : paire signalée
660194	wikidata_qid	Q2732635	Q3335679	Q2732635	décision de Ted : aucune : la fiche gardée a le bon QID (Styrax benzoin) ; l'absorbée portait celui du benjoin du Siam par erreur ; rien n'est changé ; lu : binôme « Styrax benzoin » : Q2732635 « Styrax benzoin », P225 « Styrax benzoin », rang espèce, taxon, règne Plantae : juste ; Q3335679 « Styrax tonkinensis », P225 « Styrax tonkinensis », rang espèce, taxon, règne Plantae : P225 ≠ « Styrax benzoin »
660194	gbif_id	5371679	5371676	5371679	décision de Ted : aucune : la fiche gardée a le bon QID (Styrax benzoin) ; l'absorbée portait celui du benjoin du Siam par erreur ; rien n'est changé ; lu : « Styrax benzoin » (SPECIES) : GBIF 5371679 « Styrax benzoin » SPECIES ACCEPTED ; GBIF 5371676 « Styrax tonkinensis » SPECIES ACCEPTED
```

Ce que fait `n3-identifiants.mjs` d'une ligne : la valeur retenue est écrite si la fiche porte encore la valeur gardée lue (sinon : « changée depuis la lecture », signalée). Une ligne sans valeur retenue est signalée. Quand la fiche gardée est une matière rattachée (`matiere_de`), le QID retenu va à l'espèce, seulement si celle-ci n'a pas déjà un QID vérifié, et la matière perd le sien ; tout est archivé d'abord.

## B. Les corrections : `n3-corrections-verifiees.tsv`

```tsv
fiche	champ	valeur actuelle	valeur retenue	action	preuve
690128	latin_name	Piper nigrum	Xylopia aethiopica	écrire	décision de Ted ; Q2717116 « Xylopia aethiopica », P225 « Xylopia aethiopica », rang espèce, taxon, règne Plantae
690128	wikidata_qid	Q43084	Q2717116	écrire	actuel : Q43084 « poivre », P225 « Piper nigrum », rang espèce, taxon, règne Plantae ; P225 « Xylopia aethiopica » : Q2717116 « Xylopia aethiopica », P225 « Xylopia aethiopica », rang espèce, taxon, règne Plantae : juste
690128	plant_molecules	360 couples (copie du 14.12)	E15	déplacer	Q43084 « poivre », P225 « Piper nigrum », rang espèce, taxon, règne Plantae : la composition de Piper nigrum, espèce E15 ; couples dont la source ou les notes disent « Piper nigrum », « Q43084 » ou « LOTUS », vers E15
660880	wikidata_qid	Q156537	Q158009	écrire	Q156537 « violence domestique », aucun P225, pas un taxon (cause de décès (Q1931388), sujet (Q26256810), type de violence (Q137774087)) : ni Dracaena ni Gossypium, retiré ; genre « Dracaena » : Q158009 « Dracaena », P225 « Dracaena », rang genre, taxon, règne Plantae ; écarté : Q655798 « Dracaena », P225 « Dracaena », rang genre, taxon, règne Animalia (taxon du règne Animalia, pas une plante)
1800014	wikidata_qid	Q156537	Q719312	écrire	Q156537 « violence domestique », aucun P225, pas un taxon (cause de décès (Q1931388), sujet (Q26256810), type de violence (Q137774087)) : ni Dracaena ni Gossypium, retiré ; genre « Gossypium » : Q719312 « Gossypium », P225 « Gossypium », rang genre, taxon, règne Plantae
660091	name	Silphion (Silphium sp.)	Silphium perfoliatum (cup plant)	écrire	décision de Ted (17.12)
660091	latin_name	(non relevée)	Silphium perfoliatum	écrire	Q1267255 « Silphium perfoliatum », P225 « Silphium perfoliatum », rang espèce, taxon, règne Plantae
660091	wikidata_qid	Q1267255	Q1267255	garder	Q1267255 « Silphium perfoliatum », P225 « Silphium perfoliatum », rang espèce, taxon, règne Plantae
660091	notes	(non relevée)		retirer les mentions	décision de Ted : retirer toute mention du silphion antique (la fiche du silphion antique reste 480023) ; les phrases visées sont listées par n3-corrections --liste
660091	plante_rattachements	(non relevée)		aucun rattachement	décision de Ted : la fiche n'est rattachée à rien ; un rattachement existant est signalé
420001	name	Bigaradier		proposer	décision de Ted : proposer un nom de matière d'après la composition (n3-corrections --liste) ; aucune écriture
2100136	latin_name	Cajanus indicus	Cajanus cajan	voir n3-identifiants	correction écrite par n3-identifiants (paire 2100136 / 2100178)
```

### B1. Xylopia (690128)

- **Nom latin** : « Piper nigrum » → « Xylopia aethiopica ».
- **QID** : non écrit, signalé. Q2717116 est le bon taxon, mais **E155 « Xylopia aethiopica » le porte depuis le lot N3a** (espèce de la matière 210018 « Poivre de Guinée (fruit) »), et la cible LOTUS Q2717116 → E155 est déjà dans `n2-lotus-cibles.tsv`. Écrire ce QID sur 690128 ferait deux fiches pour un taxon. Proposition : rattacher 690128 à E155 (`matiere_de`) par une ligne d'annexe au lot suivant ; elle restera sans QID, comme les autres matières. À noter : « Poivre de Selim » et « Poivre de Guinée (fruit) » désignent tous deux le fruit de *Xylopia aethiopica* : 690128 et 210018 sont peut-être un doublon. Ted tranche.
- **Couples** : ceux dont la source ou les notes disent « Piper nigrum », « Q43084 » ou « LOTUS » vont à E15 (3000016) ; les autres restent. `--liste` donne, source par source, combien partent et combien restent, combien existent déjà sur E15 (gardés sur E15, complétés des champs vides, le déplacé archivé puis retiré), et les lignes d'autres tables laissées sur 690128 (`perfumum_plant_molecules`, `chemotypes`, que le moteur ne déplace pas). Les sources (`molecule_plant_sources`) et les liens de la littérature des couples déplacés suivent. **C'est Ted qui tranche sur cette liste avant `--appliquer`** : si une source est rangée du mauvais côté, la règle se corrige dans le script, pas dans la base.

### B2. Q156537

Le brief supposait qu'il désignait l'un des deux genres. Wikidata dit « violence domestique » (cause de décès, type de violence) : aucune des deux fiches ne le garde. 660880 « Dragon's Blood (Dracaena spp.) » reçoit Q158009 (*Dracaena*, rang genre, Plantae) ; Q655798, un genre d'insectes du même nom, est écarté. 1800014 « Gossypium spp. » reçoit Q719312 (*Gossypium*). Si une autre fiche porte déjà l'un de ces QID, la ligne est signalée et rien n'est écrit (même garde que pour 690128).

### B3. Silphium (660091)

Renommée « Silphium perfoliatum (cup plant) » ; nom latin et QID (Q1267255) inchangés. Dans les notes, chaque phrase qui parle du silphion antique (silphion, Cyrène, laserpicium, antique, disparu, éteint, légendaire…) est retirée ; `--liste` les cite une à une. Un autre champ de texte qui en parle (par exemple `historical_significance`) est cité, pas modifié. Un rattachement existant serait signalé, pas retiré. La fiche du silphion antique reste 480023.

### B4. Bigaradier (420001) : proposition, rien n'est écrit

Règle du brief : petitgrain bigarade si l'acétate de linalyle et le linalol dominent sans indole ; néroli si le linalol, le nérolidol et l'indole dominent. Sur la copie du 14.12 (acétate de linalyle 25 %, nérolidol 3 %, indole 0,5 %), l'indole est présent : la règle donne **néroli**. Réserve : 25 % d'acétate de linalyle est haut pour une huile de néroli et bas pour un petitgrain ; une absolue de fleur d'oranger reste possible (l'anthranilate de méthyle le dirait). `--liste` affiche les parts lues sur la vraie base et les composés en tête. Le nom s'écrira par une ligne d'annexe au lot suivant, avec l'accord de Ted.

### B5. Les éléments de produit des matières : `n3-produits-proposes.tsv` (rien n'est écrit)

Pour chaque matière rattachée (`matiere_de`) des annexes N2 et N3, le fichier liste les éléments Wikidata qui sont un produit de son espèce : `?produit P1582 (produit naturel de) ?espèce`, `?produit P186 (matériau) ?espèce`, ou `?espèce P1672 (produit) ?produit`, avec leur libellé et leur nature (P31 et P279). **189 matières, 96 avec au moins un candidat** (58 avec un seul, 22 avec deux, 14 avec trois, 2 avec quatre ou cinq), 93 sans. Exemples : 30001 « Lavande vraie » → Q900534 « Huile essentielle de lavande » ; 480024 « Rosa × damascena » → Q18416565 « Bulgarsko rozovo maslo ». Une matière sans candidat garde une ligne vide. Ted choisit ; l'écriture viendra par une annexe.

## C. Les molécules : `n3-molecules-verifiees.tsv`

Recherche dans PubChem par le CAS (`/compound/name/<CAS>/cids`), avec contrôle que le CAS est parmi les synonymes du CID trouvé ; quand la décision de Ted n'est pas « corriger par PubChem », le nom est aussi cherché, et un nom qui désigne un autre CID rend la ligne « à trancher ».

```tsv
molécule	nom	CAS	champ	valeur actuelle	valeur PubChem	verdict	preuve
570071	Cade		(fiche)			vers les matières	l'InChIKey actuelle est celle du CID 460 « Guaiacol » ; décision de Ted : vers les matières (huile de cade) ; le moteur ne reporte pas d'une table vers une autre : laissée et signalée
1993320	Humulone	26472-41-3	pubchem_cid	442495	442911	corriger	CAS 26472-41-3 → CID 442911 « Humulone » (CAS parmi ses synonymes) ; le CID actuel 442495 est « (+)-Pulegone »
1993320	Humulone	26472-41-3	inchi_key	NZGWDASTMWDZIW-MRVPVSSYSA-N	VMSLCPKYRPDHLN-OAQYLSRUSA-N	corriger	CAS 26472-41-3 → CID 442911 « Humulone » (CAS parmi ses synonymes) ; le CID actuel 442495 est « (+)-Pulegone »
1993320	Humulone	26472-41-3	inchi	(non relevée)	InChI=1S/C21H30O5/c1-12(2)7-8-15-18(23)17(16(22)11-14(5)6)20(25)21(26,19(15)24)10-9-13(3)4/h7,9,14,23-24,26H,8,10-11H2,1-6H3/t21-/m1/s1	corriger	CAS 26472-41-3 → CID 442911 « Humulone » (CAS parmi ses synonymes) ; le CID actuel 442495 est « (+)-Pulegone »
1993320	Humulone	26472-41-3	smiles	(non relevée)	CC(C)CC(=O)C1=C(C(=C([C@@](C1=O)(CC=C(C)C)O)O)CC=C(C)C)O	corriger	CAS 26472-41-3 → CID 442911 « Humulone » (CAS parmi ses synonymes) ; le CID actuel 442495 est « (+)-Pulegone »
1993320	Humulone	26472-41-3	formula	(non relevée)	C21H30O5	corriger	CAS 26472-41-3 → CID 442911 « Humulone » (CAS parmi ses synonymes) ; le CID actuel 442495 est « (+)-Pulegone »
1993320	Humulone	26472-41-3	chemicalFormula	(non relevée)	C21H30O5	corriger	CAS 26472-41-3 → CID 442911 « Humulone » (CAS parmi ses synonymes) ; le CID actuel 442495 est « (+)-Pulegone »
1993320	Humulone	26472-41-3	molecularWeight	(non relevée)	363	corriger	CAS 26472-41-3 → CID 442911 « Humulone » (CAS parmi ses synonymes) ; le CID actuel 442495 est « (+)-Pulegone »
1993320	Humulone	26472-41-3	exact_mass	(non relevée)	362.209324	corriger	CAS 26472-41-3 → CID 442911 « Humulone » (CAS parmi ses synonymes) ; le CID actuel 442495 est « (+)-Pulegone »
1993320	Humulone	26472-41-3	iupac_name	(non relevée)	(6R)-3,5,6-trihydroxy-2-(3-methylbutanoyl)-4,6-bis(3-methylbut-2-enyl)cyclohexa-2,4-dien-1-one	corriger	CAS 26472-41-3 → CID 442911 « Humulone » (CAS parmi ses synonymes) ; le CID actuel 442495 est « (+)-Pulegone »
120010	Aldéhyde C-12	112-54-9	pubchem_cid	61031	8194	corriger	CAS 112-54-9 → CID 8194 « Dodecanal » (CAS parmi ses synonymes) ; le CID actuel 61031 est « 2-Methylundecanal »
120010	Aldéhyde C-12	112-54-9	inchi_key	NFAVNWJJYQAGNB-UHFFFAOYSA-N	HFJRKMMYBMWEAD-UHFFFAOYSA-N	corriger	CAS 112-54-9 → CID 8194 « Dodecanal » (CAS parmi ses synonymes) ; le CID actuel 61031 est « 2-Methylundecanal »
120010	Aldéhyde C-12	112-54-9	inchi	(non relevée)	InChI=1S/C12H24O/c1-2-3-4-5-6-7-8-9-10-11-12-13/h12H,2-11H2,1H3	corriger	CAS 112-54-9 → CID 8194 « Dodecanal » (CAS parmi ses synonymes) ; le CID actuel 61031 est « 2-Methylundecanal »
120010	Aldéhyde C-12	112-54-9	smiles	(non relevée)	CCCCCCCCCCCC=O	corriger	CAS 112-54-9 → CID 8194 « Dodecanal » (CAS parmi ses synonymes) ; le CID actuel 61031 est « 2-Methylundecanal »
120010	Aldéhyde C-12	112-54-9	formula	(non relevée)	C12H24O	corriger	CAS 112-54-9 → CID 8194 « Dodecanal » (CAS parmi ses synonymes) ; le CID actuel 61031 est « 2-Methylundecanal »
120010	Aldéhyde C-12	112-54-9	chemicalFormula	(non relevée)	C12H24O	corriger	CAS 112-54-9 → CID 8194 « Dodecanal » (CAS parmi ses synonymes) ; le CID actuel 61031 est « 2-Methylundecanal »
120010	Aldéhyde C-12	112-54-9	molecularWeight	(non relevée)	184	corriger	CAS 112-54-9 → CID 8194 « Dodecanal » (CAS parmi ses synonymes) ; le CID actuel 61031 est « 2-Methylundecanal »
120010	Aldéhyde C-12	112-54-9	exact_mass	(non relevée)	184.182715	corriger	CAS 112-54-9 → CID 8194 « Dodecanal » (CAS parmi ses synonymes) ; le CID actuel 61031 est « 2-Methylundecanal »
120010	Aldéhyde C-12	112-54-9	iupac_name	(non relevée)	dodecanal	corriger	CAS 112-54-9 → CID 8194 « Dodecanal » (CAS parmi ses synonymes) ; le CID actuel 61031 est « 2-Methylundecanal »
570024	Aldéhyde C-12 MNA	110-41-8	pubchem_cid	61031	61031	laisser	CAS 110-41-8 → CID 61031 « 2-Methylundecanal » (CAS parmi ses synonymes) ; le nom « Aldehyde C-12 MNA » désigne le même CID ; le CID actuel 61031 est « 2-Methylundecanal » : la structure est juste
570024	Aldéhyde C-12 MNA	110-41-8	inchi_key	NFAVNWJJYQAGNB-UHFFFAOYSA-N	NFAVNWJJYQAGNB-UHFFFAOYSA-N	laisser	CAS 110-41-8 → CID 61031 « 2-Methylundecanal » (CAS parmi ses synonymes) ; le nom « Aldehyde C-12 MNA » désigne le même CID ; le CID actuel 61031 est « 2-Methylundecanal » : la structure est juste
570024	Aldéhyde C-12 MNA	110-41-8	inchi	(non relevée)	InChI=1S/C12H24O/c1-3-4-5-6-7-8-9-10-12(2)11-13/h11-12H,3-10H2,1-2H3	laisser	CAS 110-41-8 → CID 61031 « 2-Methylundecanal » (CAS parmi ses synonymes) ; le nom « Aldehyde C-12 MNA » désigne le même CID ; le CID actuel 61031 est « 2-Methylundecanal » : la structure est juste
570024	Aldéhyde C-12 MNA	110-41-8	smiles	(non relevée)	CCCCCCCCCC(C)C=O	laisser	CAS 110-41-8 → CID 61031 « 2-Methylundecanal » (CAS parmi ses synonymes) ; le nom « Aldehyde C-12 MNA » désigne le même CID ; le CID actuel 61031 est « 2-Methylundecanal » : la structure est juste
570024	Aldéhyde C-12 MNA	110-41-8	formula	(non relevée)	C12H24O	laisser	CAS 110-41-8 → CID 61031 « 2-Methylundecanal » (CAS parmi ses synonymes) ; le nom « Aldehyde C-12 MNA » désigne le même CID ; le CID actuel 61031 est « 2-Methylundecanal » : la structure est juste
570024	Aldéhyde C-12 MNA	110-41-8	chemicalFormula	(non relevée)	C12H24O	laisser	CAS 110-41-8 → CID 61031 « 2-Methylundecanal » (CAS parmi ses synonymes) ; le nom « Aldehyde C-12 MNA » désigne le même CID ; le CID actuel 61031 est « 2-Methylundecanal » : la structure est juste
570024	Aldéhyde C-12 MNA	110-41-8	molecularWeight	(non relevée)	184	laisser	CAS 110-41-8 → CID 61031 « 2-Methylundecanal » (CAS parmi ses synonymes) ; le nom « Aldehyde C-12 MNA » désigne le même CID ; le CID actuel 61031 est « 2-Methylundecanal » : la structure est juste
570024	Aldéhyde C-12 MNA	110-41-8	exact_mass	(non relevée)	184.182715	laisser	CAS 110-41-8 → CID 61031 « 2-Methylundecanal » (CAS parmi ses synonymes) ; le nom « Aldehyde C-12 MNA » désigne le même CID ; le CID actuel 61031 est « 2-Methylundecanal » : la structure est juste
570024	Aldéhyde C-12 MNA	110-41-8	iupac_name	(non relevée)	2-methylundecanal	laisser	CAS 110-41-8 → CID 61031 « 2-Methylundecanal » (CAS parmi ses synonymes) ; le nom « Aldehyde C-12 MNA » désigne le même CID ; le CID actuel 61031 est « 2-Methylundecanal » : la structure est juste
1050026	Epi-β-santalène	25532-79-0	(fiche)			à trancher	CAS 25532-79-0 → CID 24798703 « trans-alpha-Bisabolene » (CAS parmi ses synonymes) ; mais le nom « Epi-beta-santalene » → CID 11106484 « (-)-epi-beta-Santalene » : le CAS (et la structure) ou le nom est faux : à trancher ; le CID actuel 24798703 est « trans-alpha-Bisabolene »
2054098	(E)-α-bisabolene	70286-32-7	pubchem_cid	24798703	5315468	corriger	CAS 70286-32-7 → CID 5315468 « alpha-Bisabolene, (E)- » (CAS parmi ses synonymes) ; le nom « (E)-alpha-bisabolene » désigne le même CID ; le CID actuel 24798703 est « trans-alpha-Bisabolene »
2054098	(E)-α-bisabolene	70286-32-7	inchi_key	YHBUQBJHSRGZNF-KEQVLUGWSA-N	YHBUQBJHSRGZNF-VGOFMYFVSA-N	corriger	CAS 70286-32-7 → CID 5315468 « alpha-Bisabolene, (E)- » (CAS parmi ses synonymes) ; le nom « (E)-alpha-bisabolene » désigne le même CID ; le CID actuel 24798703 est « trans-alpha-Bisabolene »
2054098	(E)-α-bisabolene	70286-32-7	inchi	(non relevée)	InChI=1S/C15H24/c1-12(2)6-5-7-14(4)15-10-8-13(3)9-11-15/h6-8,15H,5,9-11H2,1-4H3/b14-7+	corriger	CAS 70286-32-7 → CID 5315468 « alpha-Bisabolene, (E)- » (CAS parmi ses synonymes) ; le nom « (E)-alpha-bisabolene » désigne le même CID ; le CID actuel 24798703 est « trans-alpha-Bisabolene »
2054098	(E)-α-bisabolene	70286-32-7	smiles	(non relevée)	CC1=CCC(CC1)/C(=C/CC=C(C)C)/C	corriger	CAS 70286-32-7 → CID 5315468 « alpha-Bisabolene, (E)- » (CAS parmi ses synonymes) ; le nom « (E)-alpha-bisabolene » désigne le même CID ; le CID actuel 24798703 est « trans-alpha-Bisabolene »
2054098	(E)-α-bisabolene	70286-32-7	formula	(non relevée)	C15H24	corriger	CAS 70286-32-7 → CID 5315468 « alpha-Bisabolene, (E)- » (CAS parmi ses synonymes) ; le nom « (E)-alpha-bisabolene » désigne le même CID ; le CID actuel 24798703 est « trans-alpha-Bisabolene »
2054098	(E)-α-bisabolene	70286-32-7	chemicalFormula	(non relevée)	C15H24	corriger	CAS 70286-32-7 → CID 5315468 « alpha-Bisabolene, (E)- » (CAS parmi ses synonymes) ; le nom « (E)-alpha-bisabolene » désigne le même CID ; le CID actuel 24798703 est « trans-alpha-Bisabolene »
2054098	(E)-α-bisabolene	70286-32-7	molecularWeight	(non relevée)	204	corriger	CAS 70286-32-7 → CID 5315468 « alpha-Bisabolene, (E)- » (CAS parmi ses synonymes) ; le nom « (E)-alpha-bisabolene » désigne le même CID ; le CID actuel 24798703 est « trans-alpha-Bisabolene »
2054098	(E)-α-bisabolene	70286-32-7	exact_mass	(non relevée)	204.187801	corriger	CAS 70286-32-7 → CID 5315468 « alpha-Bisabolene, (E)- » (CAS parmi ses synonymes) ; le nom « (E)-alpha-bisabolene » désigne le même CID ; le CID actuel 24798703 est « trans-alpha-Bisabolene »
2054098	(E)-α-bisabolene	70286-32-7	iupac_name	(non relevée)	1-methyl-4-[(2E)-6-methylhepta-2,5-dien-2-yl]cyclohexene	corriger	CAS 70286-32-7 → CID 5315468 « alpha-Bisabolene, (E)- » (CAS parmi ses synonymes) ; le nom « (E)-alpha-bisabolene » désigne le même CID ; le CID actuel 24798703 est « trans-alpha-Bisabolene »
2293426	Gynostemma Extract		(fiche)			vers les matières	décision de Ted : vers les matières (extrait) ; le moteur ne reporte pas d'une table vers une autre : laissée et signalée
2353321	Flaxseeds extract		(fiche)			vers les matières	décision de Ted : vers les matières (extrait) ; le moteur ne reporte pas d'une table vers une autre : laissée et signalée
```

- **Les corrections** (Humulone, Aldéhyde C-12, (E)-α-bisabolène) : `n3-molecules.mjs` écrit les champs de structure (`pubchem_cid`, `inchi_key`, `inchi`, `smiles`, `formula`, `chemicalFormula`, `molecularWeight`, `exact_mass`, `iupac_name`) si la fiche porte encore les valeurs relevées. Si une **autre** molécule porte déjà le CID ou l'InChIKey retenus, la fiche est signalée et rien n'est écrit : ce serait un doublon, à fusionner par le moteur des fusions, pas à créer. C'est probable pour le dodécanal (CID 8194) : la requête 6 le dira.
- **Epi-β-santalène (1050026)** : à trancher. Son CAS 25532-79-0 est celui du trans-α-bisabolène (CID 24798703, la structure qu'elle porte), son nom désigne le (−)-epi-β-santalène (CID 11106484). Soit le nom est faux (et la fiche est un second trans-α-bisabolène), soit le CAS et la structure le sont.
- **Cade, Gynostemma Extract, Flaxseeds extract** : laissés et signalés, avec le nombre de lignes qui les désignent (carte des références). `fusionner.mjs` fusionne et supprime à l'intérieur d'une table ; il ne sait pas créer une fiche dans `raw_materials` et y reporter des liens d'une autre table. Un tel report demande une règle par table (que devient un couple `plant_molecules` dont la « molécule » devient une matière ?) : à écrire sur brief.
- Note : « Aldehyde C-12 » cherché par son nom désigne dans PubChem le CID 61031 (le MNA) : le nom commercial est ambigu. La décision de Ted est par le CAS, que le script suit.

## D. Les restes du lot N3a : `n3-restes-verifies.tsv`

```tsv
fiche ou ligne	champ	valeur actuelle	valeur retenue	action	preuve
plants 1860004	wikidata_qid	Q165145		vider	Q165145 « chêne pédonculé », P225 « Quercus robur », rang espèce, taxon, règne Plantae : vidé
plants 480024	wikidata_qid	Q165137		vider	Q165137 « merisier », P225 « Prunus avium », rang espèce, taxon, règne Plantae : vidé
plants 750005	wikidata_qid	Q165137		vider	Q165137 « merisier », P225 « Prunus avium », rang espèce, taxon, règne Plantae : vidé
plants 3000003 (E02)	wikidata_qid	(vide)	Q578904	poser après P225	P225 « Rosa × damascena » : Q578904 « Rosa ×damascena », P225 « Rosa × damascena », rang nothoespèce, taxon, règne Plantae : juste
cibles Q27547	fiche cible	E08		vider la cible	n3-qid-natures.tsv : Q27547 = Sterne caugek ; taxon du règne Animalia : pas une plante ; cible vidée dans n2-lotus-cibles.tsv, après contrôle des lectures sur la base (n3-restes)
cibles Q2943256	fiche cible	E11		vider la cible	n3-qid-natures.tsv : Q2943256 = Cave 3rd Generation ; article de Wikimédia couvrant plusieurs sujets (Q21484471) : pas une plante ; cible vidée dans n2-lotus-cibles.tsv, après contrôle des lectures sur la base (n3-restes)
cibles Q1077358	fiche cible	660766		vider la cible	n3-qid-natures.tsv : Q1077358 = absent de Wikidata : pas une plante ; cible vidée dans n2-lotus-cibles.tsv, après contrôle des lectures sur la base (n3-restes)
cibles Q1394547	fiche cible	660907		vider la cible	n3-qid-natures.tsv : Q1394547 = muscle lombrical ; classe d'entité anatomique (Q112826905) : pas une plante ; cible vidée dans n2-lotus-cibles.tsv, après contrôle des lectures sur la base (n3-restes)
cibles Q1115847	fiche cible	E61		vider la cible	n3-qid-natures.tsv : Q1115847 = sans libellé ; galaxie (Q318) : pas une plante ; cible vidée dans n2-lotus-cibles.tsv, après contrôle des lectures sur la base (n3-restes)
cibles Q1370297	fiche cible	E124		vider la cible	n3-qid-natures.tsv : Q1370297 = Screen Gems ; société de production de cinéma (Q1762059), société de production télévisuelle (Q10689397) : pas une plante ; cible vidée dans n2-lotus-cibles.tsv, après contrôle des lectures sur la base (n3-restes)
cibles Q158014	fiche cible	E151		vider la cible	n3-qid-natures.tsv : Q158014 = (921) Jovita ; astéroïde (Q3863) : pas une plante ; cible vidée dans n2-lotus-cibles.tsv, après contrôle des lectures sur la base (n3-restes)
cibles Q1177598	fiche cible	E13		vider la cible	n3-qid-natures.tsv : Q1177598 = myrrh oil ; substance chimique (Q79529) : pas une plante ; cible vidée dans n2-lotus-cibles.tsv, après contrôle des lectures sur la base (n3-restes)
plants E42, E61, E124	nom, wikidata_qid	(vide)	E42 Q2367288 ; E61 Q134428 ; E124 Q2261600	proposer, sans écrire	proposition, sans écriture : E42 → genre « Bursera » : Q2367288 « Bursera », P225 « Bursera », rang genre, taxon, règne Plantae ; E61 → genre « Copaifera » : Q134428 « Copaifera », P225 « Copaifera », rang genre, taxon, règne Plantae ; E124 → genre « Protium » : Q2261600 « Protium », P225 « Protium », rang genre, taxon, règne Plantae
plants E151	(fiche)	sans QID	Q23055981	proposer, sans écrire	proposition, sans écriture : P225 « Vachellia farnesiana » : Q23055981 « Vachellia farnesiana », P225 « Vachellia farnesiana », rang espèce, taxon, règne Plantae ; Q932729 « Acacia farnesiana », P225 « Acacia farnesiana », rang espèce, taxon, règne Plantae ; liens entre eux : Q23055981 P1420 (taxon synonym) ; Q932729 P12763 (taxon synonym of) ; Q23055981 a pour basionyme (P566) Q21977054 « Mimosa farnesiana » ; Q932729 a pour basionyme (P566) Q21977054 « Mimosa farnesiana »
plants 330001 (Cannabis)	wikidata_qid	Q41572249	Q26726	poser après P225	binôme « Cannabis sativa » : Q26726 « chanvre cultivé », P225 « Cannabis sativa », rang espèce, taxon, règne Plantae : juste ; Q41572249 « Cannabis sativa L.--botany and biotechnology », aucun P225, pas un taxon (version, édition ou traduction (Q3331189)) : pas un taxon
```

### D2. Rose de Damas et la lecture de E02

480024 et 750005 perdent Q165137. 750005 « Rose de Kazanlak » est rattachée au cultivar 1860002, pas directement à E02 : sans effet sur l'écriture. E02 (3000003) reçoit **Q578904**, dont P225 est « Rosa × damascena » (rang nothoespèce), et `n2-lotus-cibles.tsv` gagne la ligne `Q578904 → E02`, règle « espèce E02 ; les deux matières de la rose ne portent plus de QID », couples « non lu ». `n3-restes` dit si cette ligne est présente dans le fichier ; il refuse de poser le QID si la fiche visée n'est pas celle de la clé dans `nettoyage_cles`, si c'est une matière rattachée, ou si le P225 lu n'est pas son nom latin.

**Lire E02 seule, plus tard** (ce lot ne lance aucune lecture) : la page LOTUS lance une lecture de toutes les cibles et n'offre pas de choix de fiches ; la procédure `litterature.lotus.lancerLecture` accepte une liste. Depuis `/admin/bibliographie/lotus`, connecté en administrateur, dans la console du navigateur :

```js
await fetch("/api/trpc/litterature.lotus.lancerLecture", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ json: { plantes: [3000003] } }) }).then(r => r.json())
```

Attendre l'état « fini » de ce lot sur la page, ouvrir son « Aperçu » (attendu : une seule fiche, E02, sous Q578904), puis « Appliquer ». L'application suivante de toutes les cibles reprendra E02 comme les autres.

### D3. Les huit cibles

Pour chaque QID, `n3-restes` compte sur la base : les lectures (`litterature_lotus_lectures.plante_qid`), leurs énoncés (`litterature_lotus_enonces`), les liens de la littérature dont le détail dit « trouvé dans <QID> », et les couples « LOTUS (Wikidata) » créés par eux. Sans lien ni couple : « vidée sans retrait » (ou « vidée, couples déjà retirés » si les lectures avaient des énoncés que le retrait a déjà défaits). **S'il reste un lien ou un couple, le script s'arrête** sans rien écrire, et affiche les lignes à ajouter à `n3-cibles-fausses.tsv` : on lance alors `n3-retrait-cibles-fausses.mjs`, puis `n3-restes` de nouveau. La cible est déjà vide dans le fichier (commit `173d165`) : le script vérifie que c'est le cas, et signale une ligne qui viserait encore une fiche. Après ce lot, l'aperçu LOTUS comptera **19 QID sautés** (11 avant).

### D4. Trois « espèces » qui sont des genres : proposition, rien n'est écrit

| Clé | Nom | Matière rattachée | Proposition |
|---|---|---|---|
| E42 | Bursera spp | 150009 « Copal » | **Fiche de genre** « Bursera (genre) », Q2367288 (P225 « Bursera », rang genre). Le nom « Copal » ne désigne pas une espèce : le copal vient de plusieurs *Bursera* et de *Protium copal*. Si sa composition est celle de *Protium copal*, la rattacher plutôt à E123 (requête 9). |
| E61 | Copaifera sp | 480016 « Copaifera spp. (copaiba) » | **Fiche de genre** « Copaifera (genre) », Q134428. Le baume de copahu vient de plusieurs espèces ; le nom dit « spp. ». |
| E124 | Protium sp | 480017 « Protium spp. (copal) » | **Fiche de genre** « Protium (genre) », Q2261600. E123 *Protium copal* existe déjà, avec sa matière 690043 « Copal Santo » ; 480017 ne s'y rattache que si sa composition le dit. |

Le rang est vérifié sur Wikidata (P105 = genre, règne Plantae). Une fiche de genre demande un nom et un QID nouveaux : l'écriture viendra par une annexe, après le choix de Ted.

### D5. E151 et E20, la même espèce : proposition, rien n'est écrit

- `nettoyage_cles` : E20 = 3030003 et E151 = 3030134 d'après la règle E − 17 + 3030000 ; `n3-restes` le vérifie sur la base et signale un écart.
- Wikidata a **deux éléments** : Q932729 « Acacia farnesiana » (celui de E20) et Q23055981 « Vachellia farnesiana ». Ils sont reliés comme synonymes : Q23055981 P1420 (« taxon synonym ») et Q932729 P12763 (« taxon synonym of »). Tous deux ont pour basionyme (P566) Q21977054 « Mimosa farnesiana » : le basionyme est *Mimosa farnesiana* L., pas *Acacia farnesiana* comme le dit le brief ; les deux noms sont des combinaisons de ce même basionyme.
- Proposition : fusionner E151 (3030134) dans E20 (3030003) avec `fusionner.mjs` (ligne d'annexe au lot suivant) ; si Ted le veut, renommer la fiche gardée « Vachellia farnesiana » et lui donner Q23055981, le nom accepté ; les matières 570003 « Cassie » et 690080 « Cassie (Absolue) » sont alors toutes deux rattachées à la fiche gardée (la fusion redirige `plante_rattachements.espece_id`). La ligne de cibles `Q932729 → E20` reste ; avec Q23055981, une ligne `Q23055981 → E20` s'ajoute (la cible `Q158014 → E151` est déjà vide).

### D6. Pour mémoire

Q26726 (*Cannabis sativa*, 30 fiches), Q181095 (*Nicotiana tabacum*, 41) et Q104212 (*Humulus lupulus*, 8) : groupes de variétés, dont la cible LOTUS est la fiche d'espèce (330001, 330002, 1830002). Aucune action ; un QID propre aux variétés relève du lot C.

### D7. Cannabis 330001

Q41572249 est un livre (« Cannabis sativa L. — botany and biotechnology », P31 « version, édition ou traduction ») : il n'a aucun P225, ce qui explique sa lecture à 0 énoncé. Q26726 a P225 « Cannabis sativa », rang espèce : il est posé sur 330001 si son nom latin est « Cannabis sativa ». Si la fiche porte « Cannabis » seul, `n3-restes` la signale comme fiche de genre et n'écrit rien. Les variétés ne sont pas touchées. Toutes les lectures de Q26726 étaient en erreur (délai dépassé, réponse coupée) : la fiche n'aura de composition LOTUS que si une lecture de ce gros taxon aboutit.

## Ce que diront les scripts en `--liste` sur la vraie base

D'après les fichiers vérifiés, en supposant faite la marche à suivre du lot N3a (créations, rattachements, `n3-qid`, retrait des cibles fausses).

| Script | Attendu |
|---|---|
| `n3-identifiants` | **1 à écrire** : 2100136 `latin_name` « Cajanus indicus » → « Cajanus cajan ». **10 « déjà »** (les QID gardés sont en place ; 240002 et 660194 : « sur l'espèce E10 / E18 », la matière n'a plus de QID depuis le lot N3a). **3 signalées** : 2100136 `gbif_id` (proposition 7587087), 660765 `gbif_id` (aucune clé acceptée), 480024 (aucun des deux QID). Code 3. |
| `n3-corrections` | **À écrire** : 690128 `latin_name` ; 660880 Q156537 → Q158009 ; 1800014 Q156537 → Q719312 ; 660091 `name`, et ses phrases sur le silphion antique (citées) ; les couples de poivre noir de 690128, avec le détail par source. **Signalée** : 690128 `wikidata_qid` (« Q2717116 est déjà porté par E155 = 3030138 « Xylopia aethiopica » »). **Gardé** : 660091 Q1267255. **Proposition** : 420001 → néroli, avec ses parts. 2100136 : « renvoyée » à `n3-identifiants`. Code 3. |
| `n3-molecules` | **À corriger** : 1993320, 120010, 2054098, sauf si le CID ou l'InChIKey retenus sont déjà portés par une autre molécule (alors signalée : probable pour 8194). **Déjà juste** : 570024. **Signalées** : 1050026 (à trancher), 570071, 2293426, 2353321 (vers les matières, avec leurs références). Code 3. |
| `n3-restes` | **À écrire** : 1860004 Q165145 → vide ; 480024 et 750005 Q165137 → vide ; 3000003 (E02) → Q578904 ; 330001 Q41572249 → Q26726. **8 cibles « vidées sans retrait »**, avec leurs lectures (0 énoncé sur la copie du 14.12). **2 propositions** (D4, D5). Code 0, ou 3 si une ligne est signalée ; **« ARRÊT »** si une cible a encore des liens ou des couples. |

## Requêtes à rejouer sur une copie de la vraie base (N3b)

```sql
-- 1. A : les fiches des paires et leurs rattachements
SELECT p.id, p.name, p.latin_name, p.wikidata_qid, p.gbif_id, r.espece_id, r.type
  FROM plants p LEFT JOIN plante_rattachements r ON r.plant_id = p.id
 WHERE p.id IN (660856, 240002, 660847, 660853, 2100136, 660765, 660094, 630012, 480024, 660194);

-- 2. B1 : les couples de Xylopia par source, et ce qui part vers E15
SELECT pm.source,
       SUM(CONCAT_WS(' ', pm.source, pm.notes) REGEXP '(?i)piper[[:space:]]+nigrum|Q43084|LOTUS') AS vers_e15,
       COUNT(*) AS total
  FROM plant_molecules pm WHERE pm.plant_id = 690128 GROUP BY pm.source ORDER BY total DESC;
SELECT id, name, wikidata_qid FROM plants WHERE wikidata_qid IN ('Q2717116', 'Q43084');

-- 3. B2 : qui porte Q156537, Q158009, Q719312
SELECT id, name, latin_name, wikidata_qid FROM plants WHERE wikidata_qid IN ('Q156537', 'Q158009', 'Q719312');

-- 4. B3 : le silphium
SELECT id, name, latin_name, wikidata_qid, notes, historical_significance FROM plants WHERE id IN (660091, 480023);
SELECT * FROM plante_rattachements WHERE plant_id = 660091;

-- 5. B4 : la composition du bigaradier
SELECT m.name, pm.percentage, pm.source FROM plant_molecules pm JOIN molecules m ON m.id = pm.molecule_id
 WHERE pm.plant_id = 420001 ORDER BY pm.percentage IS NULL, pm.percentage DESC LIMIT 25;

-- 6. C : doublons possibles des structures retenues
SELECT id, name, cas_number, pubchem_cid, inchi_key FROM molecules
 WHERE pubchem_cid IN (442911, 8194, 5315468, 11106484, 24798703, 61031, 442495, 460)
    OR inchi_key IN ('VMSLCPKYRPDHLN-OAQYLSRUSA-N', 'HFJRKMMYBMWEAD-UHFFFAOYSA-N', 'YHBUQBJHSRGZNF-VGOFMYFVSA-N');

-- 7. D3 : lectures, énoncés et liens sous les huit QID
SELECT l.plante_qid, l.etat, COUNT(*) AS lectures, SUM(l.enonces) AS enonces
  FROM litterature_lotus_lectures l
 WHERE l.plante_qid IN ('Q27547','Q2943256','Q1077358','Q1394547','Q1115847','Q1370297','Q158014','Q1177598')
 GROUP BY l.plante_qid, l.etat;
SELECT COUNT(*) FROM litterature_liens WHERE entite_type = 'couple'
   AND (detail LIKE '%trouvé dans Q27547 %' OR detail LIKE '%trouvé dans Q2943256 %' OR detail LIKE '%trouvé dans Q1077358 %'
     OR detail LIKE '%trouvé dans Q1394547 %' OR detail LIKE '%trouvé dans Q1115847 %' OR detail LIKE '%trouvé dans Q1370297 %'
     OR detail LIKE '%trouvé dans Q158014 %' OR detail LIKE '%trouvé dans Q1177598 %');

-- 8. D2, D7 : la rose et le cannabis
SELECT id, name, latin_name, wikidata_qid FROM plants WHERE id IN (3000003, 480024, 750005, 1860002, 1860004, 330001);

-- 9. D4, D5 : les clés et les compositions des matières de genre
SELECT cle, ligne_id FROM nettoyage_cles WHERE cle IN ('E02','E15','E20','E42','E61','E123','E124','E151','E155');
SELECT pm.plant_id, m.name, pm.percentage FROM plant_molecules pm JOIN molecules m ON m.id = pm.molecule_id
 WHERE pm.plant_id IN (150009, 480016, 480017, 690043) ORDER BY pm.plant_id, pm.percentage IS NULL, pm.percentage DESC;
```

## Ce qui n'a pas pu être vérifié (N3b)

- Aucun script n'a tourné sur la vraie base ni sur une copie : les comptes attendus viennent des fichiers et de la copie du 14.12. En particulier, le détail par source des couples de 690128, les phrases retirées de 660091, les doublons de structure (requête 6) et les lectures des huit QID (requête 7) ne seront connus qu'en `--liste`.
- Je ne sais pas si la marche à suivre du lot N3a a été faite entière (seconde application LOTUS comprise). Les scripts ne le supposent pas : ils comparent chaque valeur à celle qu'ils lisent et signalent un écart.
- Les lectures du réseau sont celles du 18.12 ; `n3b-verifier.mjs` sans `--ecrire` dit si elles ont changé.
- `pnpm test:smoke`, `pnpm test:standalone` et `pnpm test:poids` n'ont pas été lancés (aucune page, procédure ni réponse publique changée).

## Ce qui reste ouvert, relevé hors périmètre (N3b, non corrigé)

- **690128 et E155** : rattachement à décider (B1), et doublon possible avec 210018.
- **Cade et les deux extraits** : un report d'une table vers une autre est à concevoir, sur brief.
- **1050026 « Epi-β-santalène »** : nom ou CAS faux, à trancher.
- **Les étiquettes croisées du brief** (Q2943256, Q1370297, Q1077358) et le basionyme de *Vachellia farnesiana* (*Mimosa farnesiana*).
- **Deux clés GBIF** (2100136, 660765) : à trancher. Pour 2100136, Wikidata (P846 de Q632559) donne encore une autre clé, 2960383.
- **La page LOTUS** ne sait pas lire une seule fiche : la lecture de E02 passe par la console (D2).
- **La vérification LOTUS de `/admin`** interroge toujours Q193178 en le croyant la rose (relevé au lot N3a).

## Marche à suivre de Ted (N3b, Shell de Render)

Après la marche à suivre du lot N3a. Chaque script est en `--liste` par défaut ; coller chaque sortie à Cowork avant le `--appliquer`. **Faire un export de la base avant le premier `--appliquer`.**

0. Facultatif, sur une machine qui voit Wikidata, GBIF et PubChem : `node deploy/nettoyage/n3b-verifier.mjs` (attendu : « identique » pour chaque partie, code 0). Le Shell de Render n'en a pas besoin.
1. **Les paires** :
   ```bash
   node deploy/nettoyage/n3-identifiants.mjs
   ```
   Attendu : 1 à écrire, 10 déjà, 3 signalées (voir le tableau). Puis `--appliquer`.
2. **Les corrections** :
   ```bash
   node deploy/nettoyage/n3-corrections.mjs
   ```
   **S'arrêter et coller la sortie** : le détail par source des couples de 690128 et les phrases du silphium attendent l'accord de Ted. Puis, avec son accord, `--appliquer`.
3. **Les molécules** :
   ```bash
   node deploy/nettoyage/n3-molecules.mjs
   ```
   Puis `--appliquer`.
4. **Les restes du lot N3a** :
   ```bash
   node deploy/nettoyage/n3-restes.mjs
   ```
   Attendu : 5 à écrire, 8 cibles « vidées sans retrait », 2 propositions. **Si la sortie dit « ARRÊT »** : rien n'est écrit. Coller la sortie à Cowork : les lignes qu'elle affiche s'ajoutent à `deploy/nettoyage/n3/n3-cibles-fausses.tsv` dans le dépôt (le script lit le fichier versionné), puis, une fois déployé, `node deploy/nettoyage/n3-retrait-cibles-fausses.mjs`, son `--appliquer`, et `n3-restes` de nouveau. Sinon `--appliquer`.
5. **Contrôle d'intégrité** :
   ```bash
   node deploy/nettoyage/controle-integrite.mjs
   ```
6. **Plus tard, la lecture de E02 seule** (D2), puis l'application suivante de LOTUS : l'aperçu comptera 19 QID sautés.

Un script rend le code 3 s'il a signalé ou refusé quelque chose : ce n'est pas une panne, la sortie dit quoi.
