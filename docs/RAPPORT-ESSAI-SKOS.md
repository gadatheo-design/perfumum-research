# Essai SKOS dans l'explorateur (29.12)

Branche `claude/project-thread-bo04lw`, partie de `main` (`af1d2be`). Pull request en brouillon « Essai SKOS — autres vocabulaires dans l'explorateur ».

**Aucune migration, aucune écriture en base, aucune dépendance ajoutée, aucun appel au réseau par le site.** Sans la variable `VOCABULAIRES_EXTERNES`, le site ne change pas : ni volet, ni requête. C'est ce qui rend l'essai réversible : retirer la variable suffit.

## En bref

- **Oui, un classement extérieur fait voir une relation que la recherche ne montrait pas.** Depuis le guaiacol, Flavornet mène au syringol : les deux odorants partagent le descripteur « smoke », rangé dans « Aromatic ».
- **Sa portée tient en une phrase, affichée au retour :** deux odorants ont reçu le même descripteur. Cela ne dit pas qu'ils se trouvent dans la même matière, ni qu'une fumée les émet.
- **Le mot ne suffit pas.** En gardant « smoke » d'Aromatic à Mineral, puis à Maillard, aucun odorant n'est conservé.
- **Skosmos : ne pas l'héberger maintenant.** Tout l'essai tient dans une copie locale de sept fichiers (environ 800 Ko).
- **Aucun essai n'a encore été mené avec une personne.** La question « le lecteur retrouve-t-il sa bifurcation ? » reste ouverte.

## Essayer

```
node deploy/vocabulaires/telecharger.mjs              # liste, n'écrit rien
node deploy/vocabulaires/telecharger.mjs --appliquer  # dans data/vocabulaires/aa586b1, ignoré par git
```

Puis lancer le site avec `VOCABULAIRES_EXTERNES=<ce dossier>`, `SITE_LECTURE_SEULE=1` et `SITE_ACCESS_PASSWORD=<mot de passe>`. Les deux dernières sont obligatoires : les droits de deux vocabulaires ne permettent pas de les publier. `RAPPROCHEMENTS_ESSAI=<fichier>` ajoute des décisions de rapprochement, gardées hors du dépôt.

1. Ouvrir la fiche du guaiacol, section « Explorer les relations », volet « Autres vocabulaires ».
2. « Lire ses classements », puis « lire » sur « smoke » dans Aromatic.
3. Dans « Le même mot, ailleurs », passer à Mineral, puis à Maillard.
4. « Revenir au premier choix », puis ouvrir la fiche du syringol.

## Avec et sans le volet

Même question, même filtre, sur une base de test où les deux molécules n'ont aucun autre lien.

| | Sans | Avec |
|---|---|---|
| Le syringol depuis la fiche du guaiacol | absent | atteint en deux choix |
| Ce qui le relie | rien | `aromatic_smoke` skos:related `odorants/39` |
| Source du lien | — | `flavornet-odors.ttl`, ligne 3569, révision `aa586b1` |
| Conclusion à refuser | — | « le guaiacol et le syringol viennent de la même fumée » |

Cette comparaison montre un mécanisme, pas un gain mesuré. Sur la vraie base, les deux fiches ont peut-être déjà des plantes ou des articles en commun : à regarder sur le site d'essai.

Le mot « smoke » gardé d'un classement à l'autre :

| Passage | Odorants conservés | Apparus | Quittés | Autres descripteurs conservés (calculé) |
|---|---|---|---|---|
| Aromatic, puis Mineral | aucun | p-cresol | guaiacol, syringol | medicine, phenol |
| Mineral, puis Maillard | aucun | 4-Carbethoxybutyrolactone, dimethylthiazole | p-cresol | aucun |

« medicine » et « phenol » sont conservés comme mots. Dans Flavornet, ce sont deux concepts différents sous Aromatic et sous Mineral.

## Une précision sur le premier lien

Le brief demandait de lire le lien guaiacol–smoke à rebours. C'est ce que fait le volet : le bloc du descripteur (ligne 3568) nomme l'odorant. Mais le même fichier écrit aussi le lien dans l'autre sens (`odor:38 skos:related odors:aromatic_smoke`, à partir de la ligne 3287), et `skos:related` est symétrique. Le volet montre les deux lignes. Lire à rebours est donc un choix de lecture, pas une limite des données.

## Les contre-exemples

| Cas | Ce que montre le volet | Ce qu'il ne fait pas |
|---|---|---|
| Oud, objet 396 | La définition parle d'un bois, le lien `owl:sameAs` mène à Q191000, un instrument. La référence reste, avec la mention « Rattachement suspendu » et son motif. | Il ne tire aucun identifiant de ce lien, et ne doute pas du reste du fichier. |
| « poudré », objet 216 | Trouvé par la règle « forme entière, casse et accents ignorés » : libellé alternatif « Poudre » de la poudre à canon. | Aucun synonyme n'est ajouté. |
| Un nom d'objet sans libellé correspondant | « Aucune correspondance de forme », puis un rapprochement fonctionnel envisagé, avec sa portée et ce qui reste inconnu. | Il ne remplace pas le terme d'origine et ne remplit pas la matière brûlée. |

Un nom sans aucune cible garde sa mention. Sa fiche et sa source ne dépendent pas du volet : sans les fichiers, le site sert comme avant.

**Incense** : trois concepts côte à côte, trois identifiants (`olfactory-objects/269`, `dravnieks/descriptors/93`, `historic-book/incense`). Seul le premier a une définition.

**Le numéro 29** désigne un encensoir, un geste et une serre. Il désigne aussi « Clove » chez Dravnieks.

## Les comptes

Tous les comptes de concepts et de libellés du brief sont retrouvés, fichier par fichier (1 543 concepts, 6 034 libellés). Le lecteur Turtle écrit pour l'essai rend les mêmes nombres de triplets que rdflib sur les sept fichiers.

Le tableau des règles (1 / 1, 2 / 1, 3 / 2, 3 / 15) est retrouvé à partir de trois graphies seulement. **Les 23 entrées du lot privé n'ont pas été relues** : le fichier n'a pas été trouvé. Le tableau est donc confirmé si aucune autre ligne ne répond, ce qui reste à vérifier.

## Où vit chaque chose

| Information | Endroit |
|---|---|
| Fichiers Turtle, avec leur manifeste | `data/vocabulaires/<révision>/`, hors du dépôt |
| Révision, empreintes, comptes attendus, droits | `deploy/vocabulaires/manifeste.json` |
| Liens de la source contredits par elle-même | `deploy/vocabulaires/liens-suspendus.json` |
| Décisions de rapprochement | fichier `perfumum-rapprochements/1`, hors du dépôt |
| Chemin, question, filtres | l'adresse (`voc=`, `question=`, `sig=`…) et le fil d'enquête |

Une décision porte l'emploi local, la cible, le sens, la portée, l'auteur, la date, le motif, le statut et la révision. Elle se défait en changeant son statut. Une glose à sens unique écrite en `closeMatch` ou `exactMatch` est refusée à la lecture. Il n'y a pas de formulaire : une décision s'écrit dans le fichier.

**Comparer deux versions** : `pnpm exec tsx tools/comparer-vocabulaires.ts <avant> <après> [décisions]` liste les concepts ajoutés, retirés ou changés, et les décisions à relire.

## Les droits

| Vocabulaire | Ce qui est établi | Avant de redistribuer |
|---|---|---|
| Objets, gestes, lieux | Aucune licence écrite pour les données dans le dépôt d'Odeuropa. Deux publications voisines en CC BY 4.0 sur Zenodo ([10709703](https://zenodo.org/records/10709703), [10599918](https://zenodo.org/records/10599918)). | Demander à Odeuropa. |
| Dravnieks | Atlas ASTM DS61 de 1985, [toujours vendu](https://standards.globalspec.com/std/1680516/astm-ds61). Aucune licence de réemploi trouvée. | Ne pas redistribuer sans accord. |
| Flavornet | Aucune licence trouvée. Le site n'a pas pu être ouvert depuis l'environnement de travail. | Ne pas redistribuer sans accord. |
| Roue du livre ancien | Article en CC BY ([10.1186/s40494-016-0114-1](https://doi.org/10.1186/s40494-016-0114-1)). | Citer l'article ; vérifier que la licence couvre le fichier. |

Aucun fichier ni libellé en masse n'est donc dans ce dépôt, qui est public.

## Faut-il héberger Skosmos ?

**Non, pas maintenant.**

- **L'essai n'en a pas eu besoin.** Lire un concept, chercher, garder un mot, comparer : tout se fait sur la copie locale, dans le processus du site.
- **Skosmos ne ferait pas ce que l'essai demande.** Le retour vers une fiche vérifiée, la question gardée et la différence entre lien déclaré, envisagé et démontré appartiennent à PERFUMUM.
- **Il coûte un second service.** [Skosmos](https://github.com/NatLibFi/Skosmos) est une application PHP, sous licence MIT, qui lit un entrepôt SPARQL. Il faudrait héberger, mettre à jour et sauvegarder les deux.
- **Deux des vocabulaires utiles ici ne peuvent pas être republiés** en l'état de leurs droits.

**Ce qui ferait changer d'avis**, les trois ensemble : un vocabulaire PERFUMUM publié sous une licence choisie ; des adresses de concepts promises dans la durée ; au moins un projet extérieur qui veut l'interroger. Un simple fichier Turtle, téléchargeable depuis le site, répond déjà aux deux premiers.

L'API de l'instance d'Odeuropa (`vocab.odeuropa.eu`) n'a pas été comparée : l'environnement de travail en refuse l'accès.

## Pour le lot V1 « Vocabulaire »

- Désigner un concept par son URI complète, jamais par son numéro.
- Ne pas reprendre tous les `owl:sameAs` d'Odeuropa sans les relire : l'objet 396 en montre un faux.
- Garder à part les liens déclarés, les rapprochements de PERFUMUM et les énoncés.
- Ne pas écrire `closeMatch` ou `exactMatch` pour une glose à sens unique.
- Ne republier ni Dravnieks ni Flavornet.
- Écrire la licence dans le fichier publié : c'est ce qui manque à ceux d'Odeuropa.

## Vérifications

| Vérification | Résultat |
|---|---|
| `pnpm test` | 222 fichiers, 2 837 tests verts, 1 ignoré (vrais fichiers présents) |
| `pnpm check`, `pnpm build:standalone` | verts |
| `server/vocabulaires.test.ts`, fichiers inventés et vrais fichiers | 27 verts. Le bloc des vrais fichiers est ignoré là où ils sont absents, donc en intégration continue. |
| `server/vocabulaires-garde-fou.test.ts`, dans Chromium | 5 verts : sans la variable, parcours complet, identité douteuse, graphies, largeur de téléphone |
| Suites de l'explorateur, des mots, des champs sensibles et des fiches masquées | 12 fichiers, 111 tests verts |
| Essais avec des personnes | **aucun** |

## Ce qui reste ouvert

1. **Les 23 entrées et le brief multilingue.** À passer dès que le fichier est là, hors du dépôt.
2. **La vraie base.** Les fiches du guaiacol et du syringol n'ont pas été lues. Si la fiche n'a ni CAS ni Wikidata, le volet affiche « Référence temporaire ». Si plusieurs fiches portent le même identifiant, il les nomme sans rien réunir. À regarder avec : `SELECT id, name, cas_number, wikidata_qid, inchi_key FROM molecules WHERE cas_number IN ('90-05-1','91-10-1') OR wikidata_qid IN ('Q412403','Q421420');`
3. **L'essai avec un lecteur.** Proposer la même question avec et sans le volet, noter la relation trouvée, sa source et la conclusion refusée, puis demander de retrouver le premier choix.
4. **La translittération** ne s'appuie que sur celles déjà écrites (corpus des mots, jeu local privé). Rien n'est translittéré par le code.
5. **Hors périmètre, relevé :** dans `olfactory-objects.ttl`, des liens `closeMatch` visent des codes Iconclass d'un seul caractère, sans doute coupés, et des liens visent une ancienne forme d'URI. Le volet les dit « non résolus ».
6. **Travaux voisins.** Le parcours 3 de l'explorateur modifie aussi `shared/exploration.ts`, `Explorateur.tsx` et `ChercherUneGraphie.tsx`. L'essai n'y ajoute que quelques lignes ; la seconde branche fusionnée aura à les réunir.
