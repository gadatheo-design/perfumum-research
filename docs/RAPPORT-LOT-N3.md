# Rapport du lot N3 — section N3a : les espèces des matières premières, leurs QID, la seconde application LOTUS

> La section N3b (identifiants et corrections de fiches, 18.12), puis la section N3c, N3d et N3e (liens du 4 mars, catégories, valeurs par défaut, fiches masquées, restes du lot N3b, 19.12) suivent celle-ci, chacune avec sa marche à suivre.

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


# Section N3c, N3d et N3e — le lot d'articles du 4 mars, les catégories, les valeurs par défaut, les fiches sans contenu, les restes du lot N3b (19.12)

Branche `claude/confident-planck-q8l9k9`, repartie de `main` (`91d1df2` : lots N3a, N3b et L4 fusionnés et appliqués, sauvegarde du 19.12 faite) le 19.12.2026. Pull request en brouillon « Lot N3c, N3d et N3e — articles du 4 mars, catégories, valeurs par défaut, fiches masquées » (#31). Non fusionnée. Les décisions sont celles de Ted (17.12, « je suis tes recommandations » ; 19.12 pour N3e), rangées dans les annexes de `deploy/nettoyage/n3/`.

**Une migration, à jouer sur TiDB avant le déploiement** : `deploy/schema/migrations/2026-12-19-lot-n3d-categories.sql`, retour `…-retour.sql`. Elle crée `plantes_masquees` et ajoute une valeur à deux énumérations (« fumée » au rôle d'un couple, « raw_material » au type d'un lien d'article). Aucune donnée écrite. Détail et contrôles plus bas (« La migration »).

**Rien n'a été lancé sur la vraie base.** Les scripts ont tourné sur la base de test, avec des fiches synthétiques. Les lectures du réseau (Wikidata par son service SPARQL, PubChem par PUG REST) ont été faites dans la session, en lecture seule, par `n3b-verifier.mjs` ; leur résultat est versionné en TSV et les scripts n'écrivent que ce que ces fichiers disent.

## En bref (N3c, N3d, N3e)

- **N3c, les liens du 04.03.** `n3-liens-0403.mjs` retire, avec archive, les liens « plante » des 208 articles « retirer » (9 925 liens sur la copie du 14.12), s'ils datent du 04.03 entre 17 h 10 et 17 h 20 (temps universel ; `--fenetre` la déplace). Une ligne d'une autre date est signalée et laissée. Les 80 articles « garder » (188 liens), les liens vers une molécule et les articles ne bougent pas. **`linked_plant_ids` n'est pas touché** : la colonne de texte JSON des articles répète les mêmes liens, c'est le lot N4 (conversion du texte en liens) qui la traitera.
- **N3d, C1, matières animales (5).** Une fiche de `raw_materials`, catégorie « matiere_animale », reprend nom, nom latin, signature, notes, composition (`plant_molecules` → `raw_material_molecules`) et liens d'articles (type « raw_material », d'où la migration) ; la fiche de plante est ensuite retirée comme une suppression du moteur, archive partout. **Le moteur sait maintenant reporter d'une table vers l'autre** (`reporterVersMatiere`, `fusionner.mjs`) : une seule implémentation, qui sert aussi au cade et aux deux extraits (N3e).
- **C2, rangs de classification (58)** : masqués par `n3-masquer` (C10), rien n'est supprimé.
- **C4, nom latin en français (25)** : Wikidata, par le nom français (libellé, alias ou P1843) puis P225, donne une seule réponse de rang espèce pour **20** ; leur binôme est écrit. Les 5 autres sont signalées : quatre « profils » du cannabis (10 à 13) et « Vétiver de Haïti » (750014), qui ne sont pas des taxons.
- **C5, règne (19)** : `kingdom = 'Plantae'`, si la fiche porte encore la valeur relevée.
- **C6, nommée par un QID (2)** : ni libellé français ni anglais sur Wikidata pour Q93205201 et Q138685888 : les deux fiches sont **masquées** (raison « C6 »), comme le brief le prévoit.
- **C8, pyrolyse (476 couples attendus)** : rôle « fumée », notes complétées de « dans sa fumée, selon la source ». La source est reconnue par « pyroly » ; `--liste` compte par source. **Les pages qui affichent une composition** (fiches plante, molécule, variété, tabac, carte des terroirs) montrent ces couples à part, sous « Dans sa fumée, selon la source », après les autres.
- **C9, valeurs par défaut, décision (a) : vider avec archive.** `n3-defauts.mjs` en `--liste` **est la mesure** que Ted lit avant d'écrire : distribution exacte des points d'ébullition et classe de chaque valeur, radar, statuts, triplets de durées, statuts IUCN. Un point d'ébullition n'est vidé que s'il est celui que le bouton « Enrichir » a calculé (le calcul est recopié et vérifié contre l'original) ; une valeur isolée reste. Les pages disent « non renseigné » (molécule, recette, plante : « Non évalué »).
- **C10, fiches sans contenu : masquées.** Table `plantes_masquees`, module `server/db/plantesMasquees.ts` : un visiteur ne voit plus une plante masquée dans aucune lecture publique (listes, catalogues, recherches rapide, globale et croisée, cartes, réseaux, plantes d'une molécule ou d'un terroir, comptes) ; son adresse `/plantes/:id` répond 404 ; un administrateur la voit partout, avec la mention « Fiche masquée du site public » et la raison. `n3-masquer.mjs` calcule la règle, sait démasquer ; attendu : environ 3 000 fiches masquées.
- **N3e, les restes du lot N3b** (`n3-restes-n3b.mjs`, décisions de Ted du 19.12 dans `n3e-decisions.tsv`) : les genres E42, E61, E124 ; la cassie (E151 dans E20, renommée « Vachellia farnesiana ») ; le bigaradier (couples vers le néroli, puis fusion dans E08) ; le Xylopia (59 couples douteux retirés, fusion dans 210018, renommages) ; Q26726 sur le cannabis ; la clé GBIF du pois d'Angole ; deux fusions de molécules et la structure de l'épi-β-santalène ; le cade et les deux extraits vers les matières.

**Ce que le brief ne prévoyait pas, ou que le lot fait autrement :**
- **Q932729 n'a pas le P225 « Vachellia farnesiana »** mais « Acacia farnesiana » (verdict « écart »). Ted a décidé de garder ce QID sur E20 : le script l'écrit tel quel et la ligne des cibles LOTUS le dit. Wikidata a un élément Q23055981 dont le P225 est « Vachellia farnesiana » (lu au lot N3b) ; rien ne l'écrit.
- **`plants` n'a ni champ de description ni de nom commun.** Les noms vernaculaires du Xylopia vont dans les notes ; « Bigaradier » n'est écrit nulle part sur E08 (le brief le prévoyait « si la table a un champ de nom commun »).
- **Le contrôle P225 ignore l'auteur du nom latin** (« Cannabis sativa L. » = « Cannabis sativa ») : `nomSansAuteur` et `memeTaxon`, dans `n3b-commun.mjs`. Il ignorait déjà le « × » et la casse.
- **Le Xylopia ne porte pas de QID de taxon sur la matière** : avant de fondre 690128 dans 210018, son QID (celui du taxon, porté par E155) est vidé, archivé, pour que la fusion ne le pose pas sur une matière rattachée (règle du lot N3a).
- **Le masquage regarde plus de contenus que le brief** : aussi la signature olfactive, les liens de la littérature non retirés, les matières premières tirées de la plante, les recettes par une matière, et les terroirs. Ces critères ne font que garder publiques des fiches qui ont quelque chose à montrer ; le compte masqué sera un peu plus bas que si l'on suivait le brief à la lettre.
- **Les cinq cultivars de `n2-a-examiner`** (2010800 à 2010802, 2100364, 2100365) sont écrits dans le script : ce fichier n'est pas dans le dépôt.
- **Un administrateur voit les fiches masquées partout**, pages publiques comprises (`masquerPour(ctx.user)`) : c'est ce qui permet d'ouvrir une fiche masquée depuis l'administration, qui appelle souvent des procédures publiques.

## Commit par commit (N3c, N3d, N3e)

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| `d9b0872` | Les annexes : `n3-lot-0403-articles.tsv` (288 articles : 208 « retirer », 80 « garder ») et `C-categories.tsv`, recopiées du brief sans changement ; `n3e-decisions.tsv` range les décisions du 19.12, une ligne par action. | Relues contre le brief ; 208 articles et 9 925 liens « retirer », 80 et 188 « garder ». |
| `d94e414` | Test rouge de la migration (`server/nettoyage-n3d-migration.test.ts`) : la table, les deux valeurs, aucune valeur perdue, le retour ne retire que la table ; schéma Drizzle et carte des références. | Échoue : rien n'existe. |
| `c5e1d40` | La migration et son retour ; `plantesMasquees` dans `drizzle/schema-modules/nettoyage.ts` ; la carte range `plantes_masquees` parmi les tables de travail et sait qu'un lien d'article peut viser une matière. | Test vert ; `pnpm carte-des-references --verifier`, `pnpm tables-lues` ; migration jouée par `pnpm test:db:load`. |
| `72b948f` | `n3b-verifier.mjs`, parties « n3e » (`n3e-verifies.tsv` : les QID jugés par P225 et P105, la structure du CID 11106484) et « categories » (`n3d-categories-verifiees.tsv` : C4, C6). Réponses enregistrées dans `server/test-support/n3b/`, tests qui les rejouent. | Verts. **Règle 9** : comme au lot N3b, ces tests sont dans le commit de la lecture, leurs fichiers de réponses n'existent qu'après elle. |
| `599536a` | Tests rouges de N3e (`server/nettoyage-n3e.test.ts`) : genre renommé avec son QID, cassie, bigaradier (déplacement puis fusion), Xylopia, nom avec auteur, clé GBIF, deux fusions de molécules, une structure, report molécule → matière avec une recette. | Échoue : script absent. |
| `dad508a` | `nomSansAuteur`, `memeTaxon` (`n3b-commun.mjs`) : l'auteur du nom, le « × » et les marques de rang ne comptent pas. | Test vert. |
| `f7177b5` | Moteur : `fusionner` et `supprimer` prennent l'origine de l'archive ; `reporterVersMatiere` (fiche → matière : recettes, liens d'articles, plantes, composition reportés, le reste archivé puis retiré, puis la fiche) ; `retirerLignes` (des couples choisis, avec leurs sources et leurs liens). Le masque d'une fiche absorbée est retiré, pas redirigé. | Tests du moteur verts. |
| `1f81476` | Cibles LOTUS : Q2367288 → E42, Q134428 → E61, Q2261600 → E124 ; la ligne Q932729 → E20 dit la fusion et le QID gardé. | Tests des cibles verts. |
| `616dcbb` | `n3-restes-n3b.mjs`. Une étape dont une ligne est signalée n'est pas appliquée. | Les tests de `599536a` passent. |
| `65d4801` | Test rouge du retrait des liens du 04.03 (`server/nettoyage-n3c.test.ts`). | Échoue : script absent. |
| `9987c66` | `n3-liens-0403.mjs`. | Vert. |
| `7dad3c2` | Tests rouges de `n3-categories` (`server/nettoyage-n3d.test.ts`) : C1 avec sa composition et son article, C4 d'après la réponse rejouée, C5, C6 nommée ou masquée, C8. | Échoue : script absent. |
| `6dca95b` | `n3-categories.mjs` ; `masques.mjs` (masquer, démasquer avec archive), partagé avec `n3-masquer`. | Vert. |
| `a8fbe4f` | Tests rouges du rôle « fumée » dans les pages (`shared/roleDuCouple.ts`, composant, ordre des couples). | Échouent. |
| `a50a6a1` | `shared/roleDuCouple.ts`, `client/src/components/RoleDuCouple.tsx` ; fiches plante, molécule, variété, tabac, carte des terroirs ; `couplesParPages` et la liste de repli des tabacs rangent ces couples en dernier. | Verts. |
| `d77ec4a` | Tests rouges de C9 (`server/nettoyage-n3-defauts.test.ts`, `shared/valeursRenseignees`, garde-fou « lot N3d, C9 »). | Échouent. |
| `c46e206` | `n3-defauts.mjs` ; `estimatePropertiesFromProfile` exportée pour vérifier que le script la recopie exactement. | Verts. |
| `fa77d8d` | Pages : le point d'ébullition garde sa case, « non renseigné » ; la recette ne remet plus 15 / 45 / 120 à la place d'une durée absente, la courbe ne se dessine qu'avec les trois ; la plante sans statut IUCN dit « Non évalué ». | Unitaire et Chromium verts. |
| `5c3b760` | Tests rouges de C10 : `server/plantes-masquees.test.ts` (une plante d'essai vue par 51 procédures publiques ; masquée, par aucune, et les comptes baissent d'une fiche), `server/plantes-masquees-adresse.test.ts` (404 / 200), `server/nettoyage-n3-masquer.test.ts`, garde-fou « lot N3d, C10 ». | Échouent. |
| `09d85b3` | Le test lisait le jeton dans la saisie que `search.rapide` et `search.global` répètent : il lit leur partie « plantes ». | — |
| `3d502a5` | `server/db/plantesMasquees.ts` et les filtres de toutes les lectures publiques (liste dans le commit). La condition de la recherche globale, suite de OR, est mise entre parenthèses (sinon NOT EXISTS ne portait que sur le dernier terme). | `plantes-masquees.test.ts` 5/5. |
| `84e9298` | 404 pour `/plantes/:id` d'une fiche masquée (`server/_core/plantesMasqueesAdresse.ts`, repli de `static.ts` et `vite.ts` qui garde le statut posé) ; mention dans `/admin/plantes` (badge « Masquée », filtre « Masquées du site public ») et sur la fiche. | `plantes-masquees-adresse.test.ts` 10/10. |
| `08e7822` | `n3-masquer.mjs`. | `nettoyage-n3-masquer.test.ts` 4/4. |
| `6bc6665` | Garde-fou : le 404 et la liste se vérifient avec un visiteur sans cookie (le contexte principal est administrateur) ; un cas de plus, l'administrateur voit la fiche et la mention ; le texte affiché est lu, pas le code de la page. | 5/5 dans Chromium. |
| `558debf` | `tables-lues-par-main.tsv` refait. | `pnpm tables-lues --verifier`. |
| `771a3ad` | `n3-qid-natures.tsv` refait sur Wikidata : les trois genres ajoutés aux cibles en `1f81476` y manquaient (test unitaire en échec). Les 219 autres lignes sont identiques. | `nettoyage-n3-qid-natures.test.ts` 7/7. |
| `9cf1e81` | `n3-masquer.mjs` : ligne `#!/usr/bin/env node`. | — |
| `5d1f19b` | Le test des cibles LOTUS du lot N3a (« aucune fiche E ne reçoit un taxon dont le P225 n'est pas son binôme ») voyait les trois genres comme des écarts dès que `n3-qid-natures.tsv` les a connus : « Bursera » n'est pas « Bursera spp ». Il les admet seulement si `n3e-decisions.tsv` nomme ce QID pour cette fiche, si `n3e-verifies.tsv` l'a vérifié au rang genre et si le nom de la fiche est « <genre> sp(p) », et vérifie que ce sont exactement ces trois. | `nettoyage-n3-lotus-cibles.test.ts` 12/12. |
| `6390520` | Garde-fou C9 : une molécule et une recette copiées sous un identifiant neuf, vidées, retirées après ; `molecules.getById` et `recettes.getById` gardent leur réponse cinq minutes, et d'autres cas ouvrent la molécule 1 et la recette 1 avant celui-ci. | `pnpm test:standalone` 163/163. |
| `63a90f3` | Test rouge : `search.global` refuse une limite au-delà de 200 (`server/reponses-bornees.test.ts`). Le workflow « Poids des réponses » échouait sur la pull request : 3,77 Mo pour `limit=100000` sur la base à l'échelle. La limite n'avait pas de plafond ; la clé du cache l'ignorait, et cette demande recevait la réponse d'une limite de 50. Depuis que la clé porte la limite (`3d502a5`), le défaut se voit. | Échoue : la procédure accepte toute limite. |
| `17e1d77` | `search.global` : limite entière de 1 à 200 (`GLOBAL_SEARCH_LIMIT_MAX`) ; les pages demandent 10, 30, 50 ou 100. | `reponses-bornees.test.ts` vert ; `pnpm test:poids` sur la base à l'échelle, puis avec `TEST_DB_COUPLES_FACTEUR=5`. |
| (ce commit) | Ce rapport, CLAUDE.md. | — |

## Vérifications (N3c, N3d, N3e)

| Vérification | Résultat |
|---|---|
| `pnpm test` | 2 391 réussis, 1 ignoré (190 fichiers) |
| `pnpm test:nettoyage` (base de test rechargée) | 86 sur 86 (13 fichiers) |
| `pnpm test:litterature` (base de test rechargée) | 57 sur 57 |
| `pnpm test:smoke` (base de test rechargée) | 151 sur 151 (16 fichiers, dont `plantes-masquees.test.ts` et `fiches-masquees.test.ts`) |
| `pnpm test:standalone` (garde-fou dans Chromium, puis garde de l'administration) | 163 sur 163 (garde-fou 154 dont les cinq cas « lot N3d », garde de l'administration 9) |
| `pnpm test:poids` (base à l'échelle, `POIDS_EXIGER_ECHELLE=1`, puis `TEST_DB_COUPLES_FACTEUR=5`), après `17e1d77` | 66 réussis et 1 ignoré, puis 67 sur 67 ; avant, le workflow échouait sur `search.global` (3,77 Mo) |
| `pnpm check` | sans erreur |
| `pnpm build:standalone` | réussie |
| `pnpm carte-des-references --verifier`, `pnpm tables-lues --verifier` | à jour (`tables-lues-par-main.tsv` refait au commit `558debf`) |
| `n3-qid-natures.mjs` sans `--ecrire` (Wikidata, 19.12) | identique au fichier versionné, sauf les trois genres qui y manquaient (ajoutés, `771a3ad`) |
| Les cinq scripts en `--liste` sur la base de test, avec les vrais fichiers | tournent sans erreur ; les fiches réelles sont absentes de la base de test, donc signalées (`n3-restes-n3b` 20, `n3-liens-0403` 288 articles, `n3-categories` 51, `n3-masquer` 63) ; `n3-defauts` ne trouve rien à vider |

Deux tests du lot N3a ont échoué en cours de route et sont corrigés : `n3-qid-natures.tsv` n'avait pas les trois genres ajoutés aux cibles (`771a3ad`), puis la règle « P225 = binôme » les voyait comme des écarts (`5d1f19b`). Dans le garde-fou, deux cas ont d'abord échoué pour des raisons de test, pas de page : C10 ouvrait la fiche masquée avec le contexte administrateur (`6bc6665`), et C9 lisait une réponse gardée cinq minutes en cache par `molecules.getById` et `recettes.getById`, d'autres cas ayant ouvert la molécule 1 et la recette 1 avant lui (`6390520` : une molécule et une recette à lui).

## La migration (TiDB, avant le déploiement)

Le code se passe de la table tant qu'elle n'existe pas : aucune plante n'est alors masquée. Mais `n3-categories` (C6, C8) et `n3-masquer` en ont besoin, et `--appliquer` de C1 et du cade a besoin de « raw_material ». **Avant de la jouer**, vérifier que les deux colonnes ne portent aucune valeur hors de la liste que la migration réécrit (`MODIFY … enum(…)` échouerait, ou viderait la valeur) :

```sql
SELECT role, COUNT(*) FROM plant_molecules GROUP BY role;
-- attendu : majeur, secondaire, trace, variable, NULL — rien d'autre
SELECT entity_type, COUNT(*) FROM bibliography_entity_links GROUP BY entity_type;
-- attendu : molecule, plant, variety, terroir, recette, region, accord, civilization — rien d'autre
SHOW CREATE TABLE plant_molecules;
SHOW CREATE TABLE bibliography_entity_links;
```

Puis le fichier entier (il se rejoue sans effet), et après :

```sql
SHOW CREATE TABLE plantes_masquees;      -- plant_id, raison, origine, masquee_le
SELECT COUNT(*) FROM plantes_masquees;   -- 0
SHOW COLUMNS FROM plant_molecules LIKE 'role';                  -- …,'fumée'
SHOW COLUMNS FROM bibliography_entity_links LIKE 'entity_type'; -- …,'raw_material'
```

Le retour supprime `plantes_masquees` et son contenu (toutes les plantes redeviennent visibles) ; les deux valeurs ajoutées restent, TiDB ne retire pas une valeur d'énumération.

## N3c : ce que dira `n3-liens-0403` en `--liste`

Une ligne par article de l'annexe : décision, liens « plante » trouvés, dans la fenêtre, hors fenêtre, liens d'un autre type (gardés), état. Puis la première et la dernière date vues pour les articles « retirer » : **elles doivent tomber le 04.03 entre 17 h 14 et 17 h 16 (UTC)**. Si elles sont décalées d'une ou deux heures (la copie du 14.12 a pu être lue dans un autre fuseau), relancer avec `--fenetre=2026-03-04T15:10,2026-03-04T15:20` (par exemple) : rien n'est retiré hors de la fenêtre. Attendu : un peu moins de 9 925 liens dans la fenêtre (les fusions et suppressions du lot N2 en ont retiré), aucun hors fenêtre, 200 liens « molécule » gardés.

## N3d : `n3-categories`

`n3d-categories-verifiees.tsv` en entier (lecture de Wikidata du 19.12) :

| Cat. | Fiche | Nom | Valeur actuelle | Retenue | Verdict | Preuve |
|---|---|---|---|---|---|---|
| C4 | 10 | Profil VENT / clair | Cannabis sativa (profil terpénique) |  | signaler | aucun taxon de Wikidata ne porte le nom français « Profil VENT / clair » |
| C4 | 11 | Profil BOIS / structure | Cannabis sativa (profil terpénique) |  | signaler | aucun taxon de Wikidata ne porte le nom français « Profil BOIS / structure » |
| C4 | 12 | Profil FEUILLE / vert | Cannabis sativa (profil terpénique) |  | signaler | aucun taxon de Wikidata ne porte le nom français « Profil FEUILLE / vert » |
| C4 | 13 | Profil DISPARITION / trace | Cannabis sativa (profil terpénique) |  | signaler | aucun taxon de Wikidata ne porte le nom français « Profil DISPARITION / trace » |
| C4 | 750014 | Vétiver de Haïti | Chrysopogon zizanioides (écotype Haïti) |  | signaler | aucun taxon de Wikidata ne porte le nom français « Vétiver de Haïti » |
| C4 | 2010029 | Rosier de Boursault | Rosier de Boursault | Rosa ×lheritieranea | écrire | « Rosier de Boursault » (fr) : Q3442654 « Rosier de Boursault », P225 « Rosa ×lheritieranea », rang nothoespèce, taxon, règne Plantae |
| C4 | 2070209 | Cyprès de Chine | Cyprès de Chine | Cupressus funebris | écrire | « Cyprès de Chine » (fr) : Q149709 « Cyprès de Chine », P225 « Cupressus funebris », rang espèce, taxon, règne Plantae |
| C4 | 2070210 | Cyprès de Gowen | Cyprès de Gowen | Cupressus goveniana | écrire | « Cyprès de Gowen » (fr) : Q287544 « Cyprès de Gowen », P225 « Cupressus goveniana », rang espèce, taxon, règne Plantae |
| C4 | 2070212 | Cyprès de Baker | Cyprès de Baker | Cupressus bakeri | écrire | « Cyprès de Baker » (fr) : Q458366 « Cyprès de Baker », P225 « Cupressus bakeri », rang espèce, taxon, règne Plantae |
| C4 | 2070215 | Cyprès du Bhoutan | Cyprès du Bhoutan | Cupressus cashmeriana | écrire | « Cyprès du Bhoutan » (fr) : Q917216 « Cyprès du Bhoutan », P225 « Cupressus cashmeriana », rang espèce, taxon, règne Plantae |
| C4 | 2070216 | Cyprès de Lambert | Cyprès de Lambert | Cupressus macrocarpa | écrire | « Cyprès de Lambert » (fr) : Q1137183 « Cyprès de Lambert », P225 « Cupressus macrocarpa », rang espèce, taxon, règne Plantae |
| C4 | 2070218 | Cyprès de Leyland | Cyprès de Leyland | Cupressus ×leylandii | écrire | « Cyprès de Leyland » (fr) : Q1290970 « Cyprès de Leyland », P225 « Cupressus ×leylandii », rang espèce, taxon, règne Plantae |
| C4 | 2070219 | Cyprès du Portugal | Cyprès du Portugal | Cupressus lusitanica | écrire | « Cyprès du Portugal » (fr) : Q1308561 « Cyprès du Portugal », P225 « Cupressus lusitanica », rang espèce, taxon, règne Plantae |
| C4 | 2070221 | Cyprès de l'Himalaya | Cyprès de l'Himalaya | Cupressus torulosa | écrire | « Cyprès de l'Himalaya » (fr) : Q1619002 « Cyprès de l'Himalaya », P225 « Cupressus torulosa », rang espèce, taxon, règne Plantae |
| C4 | 2070223 | Cyprès du Tassili | Cyprès du Tassili | Cupressus dupreziana | écrire | « Cyprès du Tassili » (fr) : Q1887955 « Cyprès du Tassili », P225 « Cupressus dupreziana », rang espèce, taxon, règne Plantae |
| C4 | 2100239 | Épicéa bleu | Épicéa bleu | Picea pungens | écrire | « Épicéa bleu » (fr) : Q146025 « Épicéa bleu », P225 « Picea pungens », rang espèce, taxon, règne Plantae |
| C4 | 2100249 | Épicéa de Sibérie | Épicéa de Sibérie | Picea obovata | écrire | « Épicéa de Sibérie » (fr) : Q1137607 « Épicéa de Sibérie », P225 « Picea obovata », rang espèce, taxon, règne Plantae |
| C4 | 2100250 | Épicéa d'Orient | Épicéa d'Orient | Picea orientalis | écrire | « Épicéa d'Orient » (fr) : Q1145286 « Épicéa d'Orient », P225 « Picea orientalis », rang espèce, taxon, règne Plantae |
| C4 | 2100256 | Épicéa de Schrenk | Épicéa de Schrenk | Picea schrenkiana | écrire | « Épicéa de Schrenk » (fr) : Q2093561 « Épicéa de Schrenk », P225 « Picea schrenkiana », rang espèce, taxon, règne Plantae |
| C4 | 2100285 | Pistachier térébinthe | Pistachier térébinthe | Pistacia terebinthus | écrire | « Pistachier térébinthe » (fr) : Q63045 « Pistachier térébinthe », P225 « Pistacia terebinthus », rang espèce, taxon, règne Plantae |
| C4 | 2130263 | Thuya de Corée | Thuya de Corée | Thuja koraiensis | écrire | « Thuya de Corée » (fr) : Q1196569 « Thuya de Corée », P225 « Thuja koraiensis », rang espèce, taxon, règne Plantae |
| C4 | 2130264 | Thuya du Japon | Thuya du Japon | Thuja standishii | écrire | « Thuya du Japon » (fr) : Q1683350 « Thuya du Japon », P225 « Thuja standishii », rang espèce, taxon, règne Plantae |
| C4 | 2130265 | Thuya du Sichuan | Thuya du Sichuan | Thuja sutchuenensis | écrire | « Thuya du Sichuan » (fr) : Q1969504 « Thuya du Sichuan », P225 « Thuja sutchuenensis », rang espèce, taxon, règne Plantae |
| C4 | 2160003 | Ginseng américain | Ginseng américain | Panax quinquefolius | écrire | « Ginseng américain » (fr) : Q2737217 « Ginseng américain », P225 « Panax quinquefolius », rang espèce, taxon, règne Plantae |
| C4 | 2160079 | Vacoa des Hauts | Vacoa des Hauts | Pandanus purpurascens | écrire | « Vacoa des Hauts » (fr) : Q3553141 « Vacoa des Hauts », P225 « Pandanus purpurascens », rang espèce, taxon, règne Plantae |
| C6 | 2040069 | Q93205201 | Q93205201 |  | masquer | Q93205201, P225 « Pinus × transamericana », rang espèce, taxon, règne Plantae ; ni libellé français ni anglais |
| C6 | 2070206 | Q138685888 | Q138685888 |  | masquer | Q138685888, P225 « Cupressus majestica », rang espèce, taxon, règne Plantae ; ni libellé français ni anglais |

En `--liste` : une section par catégorie. C1 : les cinq fiches, chacune avec ce qui sera reporté vers la matière (couples, liens d'articles) et ce qui sera retiré. C4 : 20 « à écrire », 5 « signalée » ; pour chaque binôme écrit, une autre fiche qui porte déjà ce nom latin est dite (« doublon possible, Ted tranche ») — plusieurs cyprès et épicéas peuvent exister déjà sous leur binôme. C5 : 19. C6 : 2 masquées. C8 : le compte par source (476 attendus : 456 de l'article de 2022 sur la pyrolyse du tabac, 18 « pyrolyse », 1 « Pyrolyse tabac caporal », 1 « Pyrolyse lignine bois fumage »). Une fiche qui ne porte plus la valeur relevée est signalée, pas écrite.

## C9 : la mesure des valeurs par défaut (ce que Ted lit avant d'écrire)

`node deploy/nettoyage/n3-defauts.mjs` (sans option) n'écrit rien et affiche :
- **Points d'ébullition** : le nombre renseigné, combien entre 180 et 219 °C, les 15 valeurs les plus fréquentes, puis chaque valeur classée :
  - « générée » : la valeur que rend le calcul du bouton « Enrichir » (`estimatePropertiesFromProfile`, `server/db/scientific-data.ts`) pour le nom et le profil d'aujourd'hui, ou pour un profil sans mot-clé (base 200 °C plus un écart de −20 à +19 tiré du nom) → **vidée** ;
  - « générée (dictionnaire) » : la valeur du petit dictionnaire de ce calcul, trouvée par une partie du nom (« pyrazine » pour toute pyrazine) → **vidée** ;
  - « dictionnaire, nom exact » : la molécule porte le nom de l'entrée → gardée ;
  - « à examiner » : la valeur d'une autre base de profil (le profil a pu changer depuis) → gardée, dix exemples ;
  - « gardée » : rien de tout cela ; une valeur isolée entre 180 et 219 peut être vraie.
- **Radar** : les molécules à 50 sur les six axes (→ les six vidés) ; celles qui ont un axe à 50 parmi d'autres valeurs restent.
- **Statuts** : `molecules.status` et `molecules.validation_status`, `plants.validation_status` et `plants.status`, chacun par valeur, et combien de « validé » sans `validated_by` (→ « draft » ou « brouillon »). Le brief nommait `molecules.status` et `plants.validation_status` ; ce sont les deux autres colonnes que les pages lisent, et elles portent le même défaut : les quatre sont traitées.
- **Recettes** : les triplets de durées (tête / cœur / fond) les plus fréquents, et combien portent exactement 15 / 45 / 120 (→ vidées ; un autre triplet reste).
- **Plantes** : le statut IUCN par valeur (NE → vidé).

Attendu d'après la copie du 14.12 : 7 115 points d'ébullition sur 7 472 entre 180 et 219 °C ; 7 245 radars à 50 × 6 ; 7 201 molécules « validated » sans valideur ; 460 recettes sur 492 à 15 / 45 / 120 ; 3 517 plantes « NE » ; 475 plantes « valide » sans valideur. **Si la classe « générée » ne couvre pas l'essentiel des 7 115, ne pas appliquer** : coller la sortie à Cowork, c'est que le calcul a changé depuis leur génération.

`--appliquer` : une fiche à la fois, dans une transaction, la ligne entière copiée dans `archive_valeurs` (une ligne par fiche), puis un `UPDATE` conditionné aux valeurs lues. **Ne pas relancer « Enrichir » (`/admin`) ensuite** : il regénère un point d'ébullition pour toute molécule qui n'en a pas.

## C10 : `n3-masquer`

En `--liste` : plantes dans la base, déjà masquées (toutes raisons, dont les deux C6), candidates (importées de Wikidata, rangs C2, cultivars), à masquer par raison, à démasquer, **plantes publiques après**, dix exemples, et les fiches signalées (un rang C2 ou un cultivar qui a un contenu n'est pas masqué ; Ted tranche). Attendu : environ 3 000 à masquer, environ 750 plantes publiques après. Le compte dépend de l'ordre : `n3-liens-0403` retire des liens d'articles, ce qui laisse plus de fiches sans contenu ; c'est pourquoi `n3-masquer` passe en dernier.

Relancé, le script recalcule : une fiche qu'il avait masquée et qui a reçu un contenu est démasquée, sa ligne archivée d'abord. `--demasquer` retire toutes ses lignes (raisons C10 et C2), archivées, et laisse celles de C6.

Ce qu'un visiteur ne voit plus d'une plante masquée : listes et catalogues (`/plantes`, conservation, familles, facettes), recherches rapide, globale, croisée et suggestions, cartes, réseaux et graphes, plantes d'une molécule, d'un terroir ou d'un parcours, comptes (familles, tableau de bord, parcours, certification, menu), détail (`plantStatistics.getPlantWithDetails` rend `null`), et l'adresse `/plantes/:id` (404, « Plante non trouvée »). **Plan du site et exports** : l'application ne sert pas de plan du site, et les exports de plantes (`importExport.exportPlantesCSV`…) sont réservés à l'administration ; il n'y avait rien à filtrer. Le vérificateur (`verifier-tidb`) garde ses comptes : la condition de `verifiableQueries` ne vient qu'à la demande.

## N3e : `n3-restes-n3b`

`n3e-decisions.tsv` (une ligne par action, dans l'ordre où elles se font) :

| Étape | Action | Fiche | Vers | Champ | Valeur | QID | Raison |
|---|---|---|---|---|---|---|---|
| 1 | renommer genre | plants 3030025 |  | name | Bursera (genre) | Q2367288 | E42 : fiche du genre Bursera (décision de Ted, 19.12) |
| 1 | renommer genre | plants 3030044 |  | name | Copaifera (genre) | Q134428 | E61 : fiche du genre Copaifera (décision de Ted, 19.12) |
| 1 | renommer genre | plants 3030107 |  | name | Protium (genre) | Q2261600 | E124 : fiche du genre Protium (décision de Ted, 19.12) |
| 2 | fusionner | plants 3030134 | 3030003 |  |  |  | cassie : E151 (Vachellia farnesiana) est la même espèce que E20 (décision de Ted, 19.12) |
| 2 | renommer espèce | plants 3030003 |  | name, latin_name | Vachellia farnesiana | Q932729 | E20 : le nom accepté ; QID gardé (décision de Ted, 19.12) |
| 3 | déplacer les couples | plants 420001 | 690175 | plant_molecules |  |  | bigaradier : ses couples sont ceux du néroli (690175) (décision de Ted, 19.12) |
| 3 | fusionner | plants 420001 | 3000009 |  |  |  | bigaradier : la plante Citrus × aurantium, doublon de E08 (décision de Ted, 19.12) |
| 4 | retirer les couples | plants 690128 |  | plant_molecules | KNApSAcK ; sans source ; enrichment |  | Xylopia : 59 couples douteux, venus du nom latin faux « Piper nigrum » (décision de Ted, 19.12) |
| 4 | fusionner | plants 690128 | 210018 |  |  |  | Xylopia : 690128 et 210018 sont le fruit de Xylopia aethiopica (décision de Ted, 19.12) |
| 4 | renommer matière | plants 210018 |  | name | Xylopia aethiopica (fruit) |  | Xylopia : le nom botanique d'abord (décision de Ted, 19.12) |
| 4 | noms vernaculaires | plants 210018 |  | notes | Noms vernaculaires : poivre de Selim, poivre de Guinée, kani. |  | Xylopia : les noms vernaculaires dans la description (décision de Ted, 19.12) |
| 4 | renommer matière | plants 480018 |  | name | Aframomum melegueta (graines, maniguette) |  | « poivre de Guinée » désigne aussi la maniguette (décision de Ted, 19.12) |
| 5 | poser le QID | plants 330001 |  | wikidata_qid | Q26726 | Q26726 | cannabis : P225 « Cannabis sativa », sans l'auteur du nom latin (décision de Ted, 19.12) |
| 6 | corriger | plants 2100136 |  | gbif_id | 7587087 |  | pois d'Angole : 2960386 → 7587087, Cajanus cajan ACCEPTED (décision de Ted, 19.12) |
| 7 | fusionner | molecules 1993320 | 2054822 |  |  |  | Humulone dans (+)-humulone (décision de Ted, 19.12) |
| 7 | fusionner | molecules 2054098 | 2054156 |  |  |  | (E)-α-bisabolène dans (E)-alpha-bisabolene (décision de Ted, 19.12) |
| 7 | structure PubChem | molecules 1050026 |  | structure | CID 11106484 |  | Épi-β-santalène : nom gardé, structure du CID 11106484, CAS vidé (décision de Ted, 19.12) |
| 8 | reporter vers les matières | molecules 570071 | Juniperus oxycedrus | huile_essentielle | Huile de cade |  | le cade est une huile, pas une molécule ; plante : Juniperus oxycedrus si la fiche existe (décision de Ted, 19.12) |
| 8 | reporter vers les matières | molecules 2293426 |  | autre | Gynostemma Extract |  | un extrait rangé parmi les molécules (décision de Ted, 19.12) |
| 8 | reporter vers les matières | molecules 2353321 |  | autre | Flaxseeds extract |  | graines de lin : un extrait rangé parmi les molécules (décision de Ted, 19.12) |

`n3e-verifies.tsv` (Wikidata et PubChem, 19.12) :

| Étape | Fiche | QID ou CID | Champ | Valeur | Verdict | Preuve |
|---|---|---|---|---|---|---|
| 1 | 3030025 | Q2367288 | wikidata_qid | Q2367288 | ok | Q2367288 « Bursera », P225 « Bursera », rang genre, taxon, règne Plantae : juste pour « Bursera » |
| 1 | 3030044 | Q134428 | wikidata_qid | Q134428 | ok | Q134428 « Copaifera », P225 « Copaifera », rang genre, taxon, règne Plantae : juste pour « Copaifera » |
| 1 | 3030107 | Q2261600 | wikidata_qid | Q2261600 | ok | Q2261600 « Protium », P225 « Protium », rang genre, taxon, règne Plantae : juste pour « Protium » |
| 2 | 3030003 | Q932729 | wikidata_qid | Q932729 | écart | Q932729 « Acacia farnesiana », P225 « Acacia farnesiana », rang espèce, taxon, règne Plantae : P225 ≠ « Vachellia farnesiana » |
| 5 | 330001 | Q26726 | wikidata_qid | Q26726 | ok | Q26726 « chanvre cultivé », P225 « Cannabis sativa », rang espèce, taxon, règne Plantae : juste pour « Cannabis sativa » |
| 7 | 1050026 | CID 11106484 | pubchem_cid | 11106484 | écrire | PubChem CID 11106484 « (-)-epi-beta-Santalene » |
| 7 | 1050026 | CID 11106484 | inchi_key | PGBNIHXXFQBCPU-QLFBSQMISA-N | écrire | PubChem CID 11106484 « (-)-epi-beta-Santalene » |
| 7 | 1050026 | CID 11106484 | inchi | InChI=1S/C15H24/c1-11(2)6-5-9-15(4)12(3)13-7-8-14(15)10-13/h6,13-14H,3,5,7-10H2,1-2,4H3/t13-,14+,15-/m1/s1 | écrire | PubChem CID 11106484 « (-)-epi-beta-Santalene » |
| 7 | 1050026 | CID 11106484 | smiles | CC(=CCC[C@]1([C@H]2CC[C@H](C2)C1=C)C)C | écrire | PubChem CID 11106484 « (-)-epi-beta-Santalene » |
| 7 | 1050026 | CID 11106484 | formula | C15H24 | écrire | PubChem CID 11106484 « (-)-epi-beta-Santalene » |
| 7 | 1050026 | CID 11106484 | chemicalFormula | C15H24 | écrire | PubChem CID 11106484 « (-)-epi-beta-Santalene » |
| 7 | 1050026 | CID 11106484 | molecularWeight | 204 | écrire | PubChem CID 11106484 « (-)-epi-beta-Santalene » |
| 7 | 1050026 | CID 11106484 | exact_mass | 204.187801 | écrire | PubChem CID 11106484 « (-)-epi-beta-Santalene » |
| 7 | 1050026 | CID 11106484 | iupac_name | (1S,2S,4R)-2-methyl-3-methylidene-2-(4-methylpent-3-enyl)bicyclo[2.2.1]heptane | écrire | PubChem CID 11106484 « (-)-epi-beta-Santalene » |
| 7 | 1050026 | CID 11106484 | cas_number |  | vider | décision de Ted (19.12) : le CAS de la fiche n'est pas celui de cette structure |

En `--liste` : une section par étape, chaque ligne « à écrire », « déjà » ou « signalée », avec le détail de l'opération : pour une fusion, les lignes reportées table par table ; pour le déplacement du bigaradier, le nombre de couples, dont ceux déjà sur 690175 (gardés, complétés), et le compte par source ; pour le retrait du Xylopia, les couples par source (59 attendus : KNApSAcK, sans source, « enrichment ») ; pour un report vers les matières, la plante trouvée (pour le cade, *Juniperus oxycedrus* s'il y a une seule fiche de ce nom latin ; sinon, sans plante, et la ligne le dit), ce qui est reporté et ce qui est retiré. **Une étape dont une ligne est signalée n'est pas appliquée**, ses autres lignes non plus (un déplacement manqué changerait ce que la fusion emporte). Pour Q26726, les autres fiches qui le portent doivent être celles que sa ligne de cibles lit (variétés, profils), sinon la ligne est signalée.

## Requêtes à rejouer sur une copie de la vraie base (N3c, N3d, N3e)

```sql
-- 1. N3c : la fenêtre du 04.03 (UTC) et les liens des articles « retirer »
SELECT MIN(created_at), MAX(created_at), COUNT(*) FROM bibliography_entity_links
 WHERE entity_type = 'plant' AND created_at >= '2026-03-04 00:00:00' AND created_at < '2026-03-05 00:00:00';
SELECT DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS minute, COUNT(*) FROM bibliography_entity_links
 WHERE entity_type = 'plant' AND created_at >= '2026-03-04 00:00:00' AND created_at < '2026-03-05 00:00:00'
 GROUP BY minute ORDER BY COUNT(*) DESC LIMIT 10;

-- 2. C1, C5, C6 : les fiches telles qu'elles sont
SELECT id, name, latin_name, kingdom FROM plants
 WHERE id IN (480025, 480026, 480027, 510006, 510007, 2040069, 2070206);

-- 3. C8 : les couples d'une source sur la pyrolyse
SELECT source, COUNT(*) FROM plant_molecules WHERE LOWER(source) LIKE '%pyroly%' GROUP BY source ORDER BY COUNT(*) DESC;

-- 4. C9 : la mesure (n3-defauts en --liste la donne entière)
SELECT boilingPoint, COUNT(*) FROM molecules WHERE boilingPoint IS NOT NULL GROUP BY boilingPoint ORDER BY COUNT(*) DESC LIMIT 20;
SELECT COUNT(*) FROM molecules WHERE radar_intensity = 50 AND radar_freshness = 50 AND radar_warmth = 50
 AND radar_sweetness = 50 AND radar_spiciness = 50 AND radar_earthiness = 50;
SELECT status, validation_status, validated_by IS NULL AS sans_valideur, COUNT(*) FROM molecules GROUP BY 1, 2, 3;
SELECT duree_tete_min, duree_coeur_min, duree_fond_min, COUNT(*) FROM recettes GROUP BY 1, 2, 3 ORDER BY COUNT(*) DESC LIMIT 10;
SELECT conservation_status, COUNT(*) FROM plants GROUP BY conservation_status;
SELECT validation_status, status, validated_by IS NULL AS sans_valideur, COUNT(*) FROM plants GROUP BY 1, 2, 3;

-- 5. C10 : les candidates et ce qui les garderait publiques
SELECT COUNT(*) FROM plants WHERE notes LIKE '%Importé depuis Wikidata%';
SELECT COUNT(*) FROM plants p WHERE p.notes LIKE '%Importé depuis Wikidata%'
 AND NOT EXISTS (SELECT 1 FROM plant_molecules pm WHERE pm.plant_id = p.id)
 AND NOT EXISTS (SELECT 1 FROM bibliography_entity_links b WHERE b.entity_type = 'plant' AND b.entity_id = p.id);
-- (n3-masquer --liste donne le compte exact, tous critères)

-- 6. N3e : les fiches des décisions
SELECT id, name, latin_name, wikidata_qid, gbif_id FROM plants
 WHERE id IN (3030025, 3030044, 3030107, 3030134, 3030003, 420001, 690175, 3000009, 690128, 210018, 480018, 330001, 2100136);
SELECT id, name, cas_number, pubchem_cid, inchi_key FROM molecules WHERE id IN (1993320, 2054822, 2054098, 2054156, 1050026, 570071, 2293426, 2353321);
SELECT source, COUNT(*) FROM plant_molecules WHERE plant_id = 690128 GROUP BY source ORDER BY COUNT(*) DESC;
SELECT id, name, latin_name FROM plants WHERE latin_name LIKE 'Juniperus oxycedrus%';

-- 7. Après tout : l'archive du lot
SELECT table_nom, COUNT(*) FROM archive_valeurs WHERE origine = 'nettoyage-N3' AND archive_le >= '2026-12-19' GROUP BY table_nom;
SELECT LEFT(raison, 3) AS raison, COUNT(*) FROM plantes_masquees GROUP BY LEFT(raison, 3);
```

## Ce qui n'a pas pu être vérifié (N3c, N3d, N3e)

- Aucun script n'a tourné sur la vraie base ni sur une copie : les comptes attendus viennent du brief (copie du 14.12) et des annexes. La mesure C9, le compte C10, les doublons possibles de C4 et le détail des couples du bigaradier et du Xylopia ne seront connus qu'en `--liste`.
- Le fuseau de `created_at` sur TiDB : la fenêtre est en temps universel ; `--liste` montre les dates vues, `--fenetre` corrige.
- Les lectures du réseau sont celles du 19.12 ; `node deploy/nettoyage/n3b-verifier.mjs --partie=n3e` et `--partie=categories` (sans `--ecrire`) disent si elles ont changé.

## Ce qui reste ouvert, relevé hors périmètre (N3c, N3d, N3e, non corrigé)

- **Les défauts reviennent par le schéma.** Les colonnes gardent leur valeur par défaut (radar 50, durées 15 / 45 / 120, statut « validated » ou « valide », IUCN « NE ») : une fiche créée demain la reprendra. Une migration qui retire ces défauts est à décider.
- **« Enrichir » regénère** un point d'ébullition pour toute molécule vidée (`admin.enrichMoleculeData`).
- **Après C9, des milliers de fiches afficheront « Brouillon »** là où elles disaient « Validé » : c'est l'effet voulu, mais visible.
- **Les filtres du radar** lisent une valeur vide comme 0.
- **`linked_plant_ids`** répète les liens retirés par N3c : lot N4.
- **C3, 202 « matières transformées rangées parmi les plantes »** : dans l'annexe, hors du brief.
- **Deux fiches d'ambre gris** (480025, 510007) deviennent deux matières « Ambergris » : un doublon dans `raw_materials`, à fusionner plus tard.
- **Les deux fiches C6 sont masquées, pas nommées** : leur nom et leur nom latin restent le QID ; Wikidata donne pourtant leur P225 (« Pinus × transamericana », « Cupressus majestica »).
- **Les trois genres** gardent leur nom latin « Bursera spp », « Copaifera sp », « Protium sp » : la décision ne nomme que `name`.
- **E20 porte Q932729**, dont le P225 est « Acacia farnesiana » ; Q23055981 est « Vachellia farnesiana ».
- **La recherche globale** : ses conditions des autres sections (molécules, recettes) sont aussi des suites de OR sans parenthèses ; seule celle des plantes, touchée par le masquage, a été corrigée.

## Marche à suivre de Ted (N3c, N3d, N3e)

Après les marches à suivre des lots N3a et N3b. Chaque script est en `--liste` par défaut ; coller chaque sortie à Cowork avant le `--appliquer`. **Faire un export de la base avant le premier `--appliquer`.** Un script rend le code 3 s'il a signalé ou refusé quelque chose : ce n'est pas une panne, la sortie dit quoi.

1. **La migration, sur TiDB, avant le déploiement** : les contrôles d'avant (section « La migration »), puis `deploy/schema/migrations/2026-12-19-lot-n3d-categories.sql`, puis les contrôles d'après.
2. **Déployer** le code de la branche fusionnée.
3. **Les restes du lot N3b (N3e)** :
   ```bash
   node deploy/nettoyage/n3-restes-n3b.mjs
   ```
   Vérifier le détail des couples du bigaradier et du Xylopia, la plante trouvée pour le cade, et les lignes « LOTUS : … retirés après archive » de chaque fusion (correctif du 19.12, section suivante). Puis `--appliquer`.
4. **Les liens du 04.03 (N3c)** :
   ```bash
   node deploy/nettoyage/n3-liens-0403.mjs
   ```
   Vérifier que les dates vues tombent dans la fenêtre (sinon `--fenetre=…`). Puis `--appliquer`.
5. **Les catégories (C1, C4, C5, C6, C8)** :
   ```bash
   node deploy/nettoyage/n3-categories.mjs
   ```
   Puis `--appliquer`.
6. **Les valeurs par défaut (C9)** :
   ```bash
   node deploy/nettoyage/n3-defauts.mjs
   ```
   **S'arrêter et coller la sortie** : c'est la mesure que Ted confirme avant d'écrire. Puis, avec son accord, `--appliquer`.
7. **Les fiches sans contenu (C10)**, en dernier :
   ```bash
   node deploy/nettoyage/n3-masquer.mjs
   ```
   Vérifier « Plantes publiques après » (environ 750) et les fiches signalées. Puis `--appliquer`.
8. **Contrôle d'intégrité** :
   ```bash
   node deploy/nettoyage/controle-integrite.mjs
   ```

# Correctif avant `n3-restes-n3b` : LOTUS et QID à la fusion (19.12)

Demande de Ted, avant l'application de `n3-restes-n3b`, étape 4 (Xylopia 690128 → 210018) : les énoncés LOTUS de 690128, lus sous Q43084 (le poivre noir), ne doivent pas passer à 210018, lue sous Q2717116 ; l'aperçu de LOTUS les attribuerait à *Xylopia aethiopica* (E155). Petite pull request (#32), sur la branche repartie de `main` après la fusion de la #31. Rien n'a été lancé sur la vraie base.

## En bref (correctif)

- **Une lecture LOTUS vaut pour le QID sous lequel elle a été faite** (`litterature_lotus_lectures.plante_qid`), et ses énoncés avec elle (même lot, même fiche ; c'est aussi la jointure que fait l'application). À la fusion de deux plantes, le moteur (`deploy/nettoyage/fusionner.mjs`) ne fait suivre une lecture de l'absorbée et ses énoncés que si la fiche gardée a été lue sous ce QID, ou le portera après la fusion. Sinon il les archive (`archive_valeurs`, origine « nettoyage-N3 », raison « LOTUS, lot …, lu sous … ; la fiche gardée … est lue sous … ») puis les retire, dans la transaction de la fusion, avant de retirer la fiche absorbée. Un énoncé sans lecture de sa fiche (QID inconnu ; l'application ne le lirait pas) est retiré de même. Les lectures de la gardée ne bougent pas. Les lectures en ligne (`litterature_lotus_*`) ailleurs restent.
- **Étape 4** : la lecture de 690128 sous Q43084 et ses énoncés (835 d'après Ted) sont archivés puis retirés ; rien ne passe à 210018. S'il y a d'autres lectures de 690128 sous Q43084 (la seconde application : « même QID que la fiche … », 0 énoncé), chacune a sa ligne et le même sort.
- **Le QID de 210018** : le moteur ne pose plus le QID de l'absorbée sur une matière rattachée (`plante_rattachements`, type `matiere_de` ; règle du lot N3a). 210018 reste sans QID ; Q43084 est archivé avec la fiche absorbée et noté dans `fusions.raison` (« wikidata_qid Q43084 non repris : la fiche gardée est une matière rattachée »). `n3-restes-n3b` le vidait lui-même avant la fusion : c'était une écriture hors de la transaction de la fusion, et le `--liste` annonçait encore « champs complétés : wikidata_qid ». Ce passage est retiré ; le moteur seul décide, en `--liste` comme en `--appliquer`.
- **Molécules, même motif** : un énoncé ne passe à la molécule gardée que si elle porte, après la fusion, le QID du composé (`compose_qid`) ou son InChIKey ; sinon archivé puis retiré (raison « LOTUS, énoncé rapproché par … / … ; la molécule gardée … porte … »).

## Commit par commit (correctif)

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| `64da655` | Test rouge (`server/nettoyage-n3e.test.ts`). Données d'essai : le Xylopia lu sous le QID du « poivre » (une lecture, trois énoncés), la matière lue sous le QID de son espèce, E151 lue sous une cible fausse, le bigaradier lu sous le QID de E08, deux énoncés de molécules (l'un rapproché par l'InChIKey d'une autre molécule). Un cas sur le moteur seul : une matière rattachée sans QID absorbe une fiche qui en porte un. | Échouent, pour les raisons attendues : le moteur pose le QID sur la matière ; le `--liste` de l'étape 4 l'annonce ; les énoncés du Xylopia passent à la matière. |
| `685c234` | Le correctif dans `fusionner.mjs` (lectures et énoncés LOTUS ; QID non repris sur une matière rattachée ; `decrireOperation` le dit) ; `n3-restes-n3b.mjs` ne vide plus le QID lui-même. | `nettoyage-n3e.test.ts` : 8 sur 8. |
| `9bbcc85` | `docs/donnees/tables-lues-par-main.tsv` refait (`pnpm tables-lues`) : le moteur lit `plante_rattachements`. | `server/nettoyage-carte.test.ts` vert (il échouait au premier `pnpm test`). |
| (ce commit) | Ce rapport, CLAUDE.md. | — |

## Vérifications (correctif)

| Vérification | Résultat |
|---|---|
| `pnpm test` | 2 399 réussis, 1 ignoré (191 fichiers) ; au premier passage, 1 échec (`tables-lues-par-main.tsv` à refaire), corrigé par `9bbcc85` |
| `pnpm test:nettoyage` | 88 sur 88 (13 fichiers), dont les 8 du lot N3e |
| `pnpm test:litterature` | 57 sur 57 (base rechargée avant et après) |
| `pnpm check`, `pnpm build:standalone` | sans erreur |
| Les requêtes ci-dessous, sur la base de test | tournent sans erreur (les fiches réelles en sont absentes) |

Non lancés : `test:smoke`, `test:standalone`, `test:poids` : le correctif ne touche que les scripts de `deploy/nettoyage/`, aucune page, procédure ni réponse publique.

## Les autres étapes, relues pour le même motif

| Étape | Ce qui pourrait changer de fiche | Avec le correctif |
|---|---|---|
| 1 genres, 5 cannabis, 6 pois | rien : un champ écrit sur une fiche | — |
| 2 cassie, E151 → E20 | les lectures de E151 | E151 a été la cible de Q158014, l'astéroïde (921) Jovita, jusqu'au lot N3b : une lecture sous ce QID ne passe pas à E20 ; archivée puis retirée. Une lecture de E151 sous le QID de E20 suivrait. |
| 3 bigaradier, couples 420001 → 690175 | aucune ligne LOTUS : le déplacement ne prend que `plant_molecules`, `molecule_plant_sources` et les liens de couples de `litterature_liens` | inchangé |
| 3 bigaradier, fusion 420001 → E08 | les lectures de 420001 | Dans `n2-lotus-cibles.tsv`, Q147096 a pour cible E08 et pour fiche lue 420001. Une lecture de 420001 sous Q147096 suit si E08 a été lue sous ce QID ou le porte ; une lecture sous un autre QID (Q27547, la sterne, si 420001 l'a portée) est retirée. Le `--liste` le dit. |
| 4 Xylopia, 690128 → 210018 | les 835 énoncés lus sous Q43084, la lecture | archivés puis retirés (plus haut) |
| 7 humulone, 1993320 → 2054822 | les énoncés rapprochés de 1993320 | 1993320 a porté jusqu'au lot N3b l'InChIKey de la pulégone (NZGWDASTMWDZIW-MRVPVSSYSA-N, corrigée en VMSLCPKYRPDHLN-OAQYLSRUSA-N) : un énoncé rapproché par l'ancienne ne passe pas à 2054822 ; archivé puis retiré. |
| 7 bisabolène, 2054098 → 2054156 | les énoncés rapprochés de 2054098 | même règle : 2054098 partageait son InChIKey avec 1050026 (YHBUQBJHSRGZNF-KEQVLUGWSA-N, corrigée au lot N3b en -VGOFMYFVSA-N). |
| 8 reports vers les matières | les énoncés des trois molécules | inchangé : sans équivalent dans les matières, archivés puis retirés (`reporterVersMatiere`) |

Hors de `n3-restes-n3b`, le même moteur sert `n3-categories` (C1 : cinq plantes reportées vers les matières, leurs lignes LOTUS archivées puis retirées comme avant) : rien n'y change de fiche.

## Ce que dira `n3-restes-n3b` en `--liste`

Sous chaque fusion, en plus des lignes reportées table par table, une ligne par lecture (plantes) ou par composé (molécules) écartée, par exemple pour l'étape 4 :

```
à écrire : fusionner : plants 690128
    litterature_lotus_enonces.plant_id → plants : 835 lignes — 835 retirées
    litterature_lotus_lectures.plant_id → plants : 1 lignes — 1 retirées
    wikidata_qid Q43084 non repris : la fiche gardée est une matière rattachée
    LOTUS : 1 lecture et 835 énoncés lus sous Q43084 retirés après archive (lot …; la fiche gardée est lue sous Q2717116)
```

(les nombres sont ceux de Ted ; la base de test ne les a pas). Si 210018 n'avait été lue sous aucun QID, la ligne dirait « la fiche gardée n'est lue sous aucun QID » : tout serait retiré de même.

## Requêtes à rejouer sur une copie de la vraie base (correctif)

```sql
-- Étapes 2, 3, 4 : les lectures des fiches absorbées, et les QID sous lesquels la gardée a été lue.
SELECT f.absorbe, f.garde, l.lot_id, l.plante_qid, l.etat, l.enonces AS enonces_comptes,
       (SELECT COUNT(*) FROM litterature_lotus_enonces e WHERE e.lot_id = l.lot_id AND e.plant_id = l.plant_id) AS enonces_en_base,
       (SELECT GROUP_CONCAT(DISTINCT g.plante_qid ORDER BY g.plante_qid) FROM litterature_lotus_lectures g WHERE g.plant_id = f.garde) AS gardee_lue_sous,
       (SELECT p.wikidata_qid FROM plants p WHERE p.id = f.garde) AS qid_gardee
  FROM (SELECT 3030134 AS absorbe, 3030003 AS garde UNION ALL SELECT 420001, 3000009 UNION ALL SELECT 690128, 210018) f
  JOIN litterature_lotus_lectures l ON l.plant_id = f.absorbe
 ORDER BY f.absorbe, l.lot_id;

-- Des énoncés sans lecture de leur fiche (QID inconnu : retirés à la fusion).
SELECT e.plant_id, e.lot_id, COUNT(*) AS enonces
  FROM litterature_lotus_enonces e
 WHERE e.plant_id IN (3030134, 420001, 690128)
   AND NOT EXISTS (SELECT 1 FROM litterature_lotus_lectures l WHERE l.lot_id = e.lot_id AND l.plant_id = e.plant_id)
 GROUP BY e.plant_id, e.lot_id;

-- Étape 7 : les énoncés des molécules absorbées, et ce que portent les deux fiches.
SELECT f.absorbe, f.garde, e.compose_qid, e.inchikey, e.rapproche_par, COUNT(*) AS enonces,
       a.wikidata_qid AS qid_absorbee, a.inchi_key AS inchikey_absorbee, g.wikidata_qid AS qid_gardee, g.inchi_key AS inchikey_gardee
  FROM (SELECT 1993320 AS absorbe, 2054822 AS garde UNION ALL SELECT 2054098, 2054156) f
  JOIN litterature_lotus_enonces e ON e.molecule_id = f.absorbe
  JOIN molecules a ON a.id = f.absorbe
  JOIN molecules g ON g.id = f.garde
 GROUP BY f.absorbe, f.garde, e.compose_qid, e.inchikey, e.rapproche_par, a.wikidata_qid, a.inchi_key, g.wikidata_qid, g.inchi_key;

-- Après --appliquer : ce qui a été archivé pour LOTUS ; plus rien sous Q43084 sur 210018 ; 210018 sans QID ; la fusion notée.
SELECT table_nom, COUNT(*) AS lignes FROM archive_valeurs WHERE origine = 'nettoyage-N3' AND raison LIKE '%: LOTUS, %' GROUP BY table_nom;
SELECT COUNT(*) AS lectures_poivre_sur_210018 FROM litterature_lotus_lectures WHERE plant_id = 210018 AND plante_qid = 'Q43084';
SELECT id, wikidata_qid FROM plants WHERE id = 210018;
SELECT absorbe_id, garde_id, raison FROM fusions WHERE table_nom = 'plants' AND absorbe_id = 690128;
```

Attendu après `--appliquer` : 835 lignes de `litterature_lotus_enonces` et au moins une de `litterature_lotus_lectures` archivées pour l'étape 4 ; 0 lecture sous Q43084 sur 210018 ; `wikidata_qid` de 210018 vide ; la raison de la fusion porte « wikidata_qid Q43084 non repris ».

## Ce qui n'a pas pu être vérifié (correctif)

- Les nombres de la vraie base : 835 énoncés sous Q43084 est le chiffre de Ted ; la base de test est synthétique. Le `--liste` et les requêtes ci-dessus les donnent.
- Ce que portent E08 (QID, lectures) et les molécules de l'étape 7 sur la vraie base : la règle est testée sur des données d'essai ; le `--liste` dit, fusion par fusion, ce qui suit et ce qui est retiré.

## Ce qui reste ouvert, relevé hors périmètre (correctif, non corrigé)

- Le correctif ne vise que ce qu'une fusion déplace. Des énoncés rapprochés d'une molécule par une structure fausse, corrigée au lot N3b sans fusion (l'aldéhyde C-12 120010 a porté la structure du MNA), restent sur cette molécule. Pour les compter :
  ```sql
  SELECT e.molecule_id, m.name, m.wikidata_qid, m.inchi_key, e.compose_qid, e.inchikey, e.rapproche_par, COUNT(*) AS enonces
    FROM litterature_lotus_enonces e JOIN molecules m ON m.id = e.molecule_id
   WHERE NOT (UPPER(e.compose_qid) <=> UPPER(m.wikidata_qid)) AND NOT (UPPER(e.inchikey) <=> UPPER(m.inchi_key))
   GROUP BY e.molecule_id, m.name, m.wikidata_qid, m.inchi_key, e.compose_qid, e.inchikey, e.rapproche_par
   ORDER BY enonces DESC LIMIT 50;
  ```
- Le correctif retire les énoncés et la lecture, pas ce qu'une application LOTUS aurait déjà posé sur 690128 à partir d'eux (couples « LOTUS (Wikidata) », liens de `litterature_liens`) : ces lignes suivent la fusion comme toute ligne de la fiche. L'application d'avant le lot N2 a été défaite par `n2-lotus-retrait`, et 690128 était exclue de la cible de Q43084 dans `n2-lotus-cibles.tsv` : il ne devrait rien en rester. À vérifier avant `n3-restes-n3b` :
  ```sql
  SELECT lot_id, statut, COUNT(*) AS liens FROM litterature_liens WHERE methode = 'A' AND plant_id = 690128 AND detail LIKE '%trouvé dans Q43084 ;%' GROUP BY lot_id, statut;
  SELECT COUNT(*) AS couples FROM plant_molecules WHERE plant_id = 690128 AND source = 'LOTUS (Wikidata)' AND notes LIKE '%trouvé dans Q43084,%';
  ```
  S'il en reste, c'est `n3-retrait-cibles-fausses.mjs` avec une ligne `Q43084	690128	<lot>` dans `n3/n3-cibles-fausses.tsv`, lancé avant `n3-restes-n3b`. Non fait ici, faute de décision.

## Marche à suivre de Ted (correctif)

Inchangée : celle de la section N3c, N3d et N3e, après déploiement du code de cette pull request. À l'étape 3 (`n3-restes-n3b`), lire dans le `--liste` les lignes « LOTUS : … » de chaque fusion et les coller avec le reste.
