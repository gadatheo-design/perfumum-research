# Rapport du lot N3 — section N3a : les espèces des matières premières, leurs QID, la seconde application LOTUS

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
