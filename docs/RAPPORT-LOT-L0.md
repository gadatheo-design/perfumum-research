# Rapport du lot L0 — recherche générale : des mots, un tri, puis la coupe (29.12)

Branche `claude/lot-l0-recherche`, partie de `main` (`600e6fb`) le 29.12.2026. Pull request en brouillon « Lot L0 — recherche générale : des mots, un tri, puis la coupe ».

**Aucune migration, aucune écriture en base, aucune table nouvelle.** Ni fusion, ni déploiement. L'explorateur et la recherche rapide ne sont pas touchés.

## En bref

- **« oud » n'est plus dans « goudron ».** Une seule règle, `shared/comparerLesMots.ts`, dit si un texte porte un mot. La recherche générale, la recherche croisée et le dictionnaire la lisent.
- **Le site trie avant de couper.** Il classe toutes les lignes, puis garde les six premières de chaque type. À rang égal, l'ordre alphabétique.
- **« 沉香 », « 香 », « عود » ne sont plus jetés.** Ils ne trouveront rien tant que la base n'a pas ces noms.
- **C'est plus rapide dans les cas mesurés sur TiDB**, sauf « oliban », inchangé. Sur MySQL, « oliban » est plus lent (30 ms de plus).

## Les règles

| Question | Règle |
|---|---|
| Deux textes sont-ils égaux ? | Sans la casse, les accents, les voyelles arabes brèves ; ’ vaut '. |
| Le mot est-il dans le texte ? | Mot entier : 3. Début d'un mot, à partir de quatre lettres : 2. Sinon 0. |
| Pluriel, féminin | « roses » vaut « rose », « boisée » vaut « boisé », dans les deux sens. |
| Chinois, japonais, thaï, arabe | La présence suffit. |
| Quels mots de la requête comptent ? | Latins : trois lettres et pas un mot-outil. Autre écriture : dès le premier signe. La requête entière, toujours. |
| Quels synonymes ? | Ceux des entrées dont la clé ou une valeur a la même forme. La plus longue expression d'abord, sans recouvrement. |
| Nom latin | Le nom entier, ou le genre à partir de cinq lettres. Un numéro CAS : égalité. |

| Rang | La ligne | Score | Étiquette |
|---|---|---|---|
| 1, 2 | nom identique ; mot du nom | 100, 98 | exact |
| 3 | début d'un mot du nom | 90 | partiel |
| 4, 5 | mot, puis début de mot, dans un champ secondaire | 88, 85 | partiel |
| 6, 7 | un terme ajouté est un mot du nom ; d'un champ secondaire | 80, 75 | synonyme, nom latin ou CAS |
| 8, 9 | il en est le début | 65, 60 | de même |

Un terme qui est un numéro CAS s'étiquette « CAS » à tout rang à partir du rang 3. Un mot de la requête trouvé seul (« santal » pour « santal rose ») s'étiquette « partiel ». Le score suit le rang : une page qui trierait par score garde l'ordre.

**Le total.** `total` compte les lignes rendues, comme aujourd'hui. Un champ s'ajoute, `correspondances` : toutes les lignes qui portent un mot, avant la coupe. C'est lui qui se compare à la colonne « Avec des mots » du brief. Aucune page ne l'affiche.

## Ce qui s'écarte de la version de référence

1. **« thé » n'est pas « the ».** Sans accents, « thé » devient l'article anglais, et tout texte en anglais répondrait. Un mot qui ne devient mot-outil qu'en perdant ses accents se cherche avec eux.
2. **Le pluriel vaut dans les deux sens.** La référence trouvait « roses » en cherchant « rose », pas l'inverse.
3. **Le genre se lit sur les seuls noms latins**, reconnus à leur majuscule. La référence prenait le premier mot de toute valeur : « safran » amenait le curcuma (« safran des indes »), « orange » le néroli (« orange blossom »).
4. **Élision et ponctuation.** « l'oud » ouvre oud ; « rose, santal » ouvre les deux.
5. **Une requête se lit sur 200 signes.** La comparaison se fait maintenant dans le serveur, plus dans la base : une requête sans fin l'occuperait. À 200 signes, 227 termes, elle prend 0,35 s.

## Le dictionnaire

Comparé sur les 218 clés : 207 rapprochements entre entrées avant, 72 après. 136 sont perdus, un est gagné (aquatique → frais, par la clé réunie).

**Liens justes gardés à la main :**
- `agar` dans `oud` (il n'y venait que par « bois d'agar ») ;
- `fumée` dans `fumé`, `salée` dans `salé` : cinq lettres, la règle du féminin commence à six pour ne pas confondre « rose » et « rosée ».

**Liens perdus sans être remis, à relire si besoin :**
- « note de tête » n'ouvre plus « tête », ni « note de cœur » « cœur », ni « note de fond » « fond ». C'est la règle de « bois de santal » et « bois ». Dans l'autre sens, « tête » trouve toujours « note de tête », qui contient le mot. De même pour « pyramide olfactive ».
- Une sorte n'ouvre plus son genre, ni l'inverse : citron et citron vert, thé vert et vert, parfum et eau de parfum, aldéhyde et cinnamaldéhyde, ambre gris et ambré. Ce ne sont pas des synonymes.

**Clés réunies** (fougère, oriental, hespéridé, frais) : elles portent les valeurs des deux dictionnaires.

La liste complète est en annexe.

## Les temps

`globalSearch` sur la base à l'échelle (7 473 molécules, 3 782 plantes), sans cache, médiane de neuf appels, base et serveur sur la même machine.

| Recherche | MySQL 8, avant | après | TiDB 8.5.0, avant | après |
|---|---|---|---|---|
| oud | 126 ms | 57 ms | 310 ms | 69 ms |
| or | 690 ms | 49 ms | 2 023 ms | 62 ms |
| thé | 197 ms | 54 ms | 525 ms | 67 ms |
| oliban | 29 ms | 61 ms | 71 ms | 71 ms |

Le temps d'avant dépendait du nombre de synonymes ; celui d'après, du nombre de lignes. « oliban » était rapide parce que l'ancienne recherche s'arrêtait à six lignes, quelles qu'elles soient.

**Deux réserves.** La base est synthétique : presque rien n'y répond, et l'ancienne recherche la parcourait en entier. Sur la vraie base, elle s'arrêtait plus souvent tôt. Et la première lecture fait passer les colonnes cherchées par le réseau (environ 0,4 Mo pour les molécules ici), ce qu'une mesure locale ne montre pas. Le cache d'une minute reste en place.

**Borne possible** si c'est lent en ligne : garder ces colonnes en mémoire une minute, comme les réponses. Non fait.

La recherche croisée passe de 52–132 ms à 76–91 ms sur MySQL, et de 70–135 ms à 97–116 ms sur TiDB (un seul appel par recherche).

## Commit par commit

| Commit | Ce qui est fait |
|---|---|
| « les tests d'abord » | Tests qui échouent sur `main`, poussés avant le correctif (règle 9). |
| « la recherche générale lit des mots » | Le module, le dictionnaire, les noms latins, `globalSearch` (`server/db/meilleuresLignes.ts`), la recherche croisée. |
| « rapport et consignes » | Ce rapport, `CLAUDE.md`, et `tools/tables-lues.ts`, qui reconnaît la nouvelle lecture. |

**Un test existant a changé.** `server/searchEnrichment.test.ts` exigeait que « la » cherché seul soit jeté ; le brief demande que la requête soit toujours gardée. `server/olfactiveSynonyms.test.ts` passe sans changement.

## Vérifications

| Vérification | Résultat | Rejouée après le dernier changement de code ? |
|---|---|---|
| `pnpm test` | 219 fichiers, 2 776 tests, 1 ignoré | oui |
| `pnpm check` | aucun type en erreur | oui |
| `pnpm test:smoke`, avec la nouvelle suite (sept tests) | 161 tests | oui |
| Accès réservé (`server/acces-reserve.test.ts`, dans `pnpm test`) | vert | oui |
| `pnpm inventaire:procedures` | fichier inchangé | oui |
| `pnpm build:standalone` | construit | oui |
| `pnpm test:poids`, base à l'échelle exigée | 66 tests, 1 ignoré | oui |
| `pnpm test:standalone` | 209 tests | oui |

Le dernier commit ne porte que ce rapport, `CLAUDE.md` et `tools/tables-lues.ts`. Les trois dernières lignes ont tourné avant lui, sur le même code du site ; les autres, avec lui.

**Le test sur base du premier commit échouait pour une mauvaise raison** : un code inventé trop long pour sa colonne, corrigé au commit suivant. Rejoué dans sa forme finale contre le code de `main`, il échoue bien sur la recherche : cinq tests sur sept, « Goudron poudré 11 » en tête pour « oud ».

## Ce qui n'a pas été vérifié

- **La vraie base.** Les nombres du brief (oud 76, oliban 163…) n'ont pas été rejoués. Ils bougeront un peu, à cause des écarts ci-dessus.
- **Les pages dans un navigateur, avec de vrais résultats.** Le garde-fou les ouvre, sans regarder l'ordre des résultats.
- **La suite d'intégration sur TiDB.** Quatre recherches y ont été faites à la main (« oud », « OUD », « goudron », « 沉香 »), justes et dans l'ordre.

## Relevé hors périmètre, non corrigé

- `categorizeOlfactiveTerm` compare encore des suites de lettres. Il ne sert qu'à la « catégorie détectée » affichée sous la recherche.
- **Taper trois lettres d'un mot plus long ne trouve plus rien** (« lav » pour lavande) : la règle du brief demande quatre lettres. Les pages qui cherchent pendant la frappe restent donc vides une lettre de plus.
- « œillet » et « oeillet » restent deux mots.
- `server/crossSearch.test.ts` échoue sur trois cas avec la base synthétique, sur `main` comme ici : il attend la France et la lavande.

## Pour Ted, après le déploiement

Cinq recherches à la main :

1. « oud » : des oud en premières lignes, aucun bouleau ;
2. « oliban » : des encens et des olibans, aucun alcool ;
3. « thé » : aucune menthe ;
4. « linalol » : le linalol en tête des molécules ;
5. « rose » : les fiches dont le nom porte « rose » d'abord.

Aucune requête SQL n'est à rejouer sur une copie de la vraie base : le lot n'écrit rien. Pour comparer aux nombres du brief, lire `correspondances` dans la réponse de `search.global`. Le brief comptait dix types de fiches, la recherche en compte onze.

## Annexe — ce que chaque clé perd et gagne

« Entrées » : les autres clés du dictionnaire que celle-ci ouvre. « Gagné » : les synonymes nouveaux. Une clé absente de la table n'a pas changé (121 sur 218).

| Clé | Entrées perdues | Entrées gardées | Gagné | Synonymes, avant → après |
|---|---|---|---|---|
| floral | œillet, concrète, floral aldéhydé | fleuri | — | 21 → 9 |
| fleuri | printanier | floral | — | 14 → 9 |
| rose | tubéreuse, romarin | — | — | 14 → 6 |
| violette | alcool | poudré | — | 13 → 9 |
| magnolia | alcool | — | — | 6 → 2 |
| gardénia | — | — | gardenia | 1 → 2 |
| néroli | alcool | — | neroli | 7 → 4 |
| agrume | yuzu | hespéridé | zeste, zesté | 11 → 10 |
| hespéridé | huile essentielle | agrume | zeste, zesté | 13 → 10 |
| citron | agrume, citron vert | cédrat | — | 20 → 9 |
| orange | néroli | — | — | 9 → 4 |
| bergamote | chypre | — | — | 7 → 4 |
| pamplemousse | mousse | — | — | 9 → 3 |
| citron vert | citron, cédrat, vert | — | — | 21 → 4 |
| boisé | framboise | — | — | 11 → 6 |
| vétiver | — | — | vetiver | 3 → 4 |
| oud | bouleau, sec, poudré | — | agar | 19 → 6 |
| gaïac | joyeux | — | — | 10 → 4 |
| pin | sapin | — | — | 10 → 5 |
| sapin | pin | — | — | 10 → 4 |
| chêne | chypré, mousse, huile essentielle, chypre | — | — | 18 → 4 |
| oriental | — | — | orientale, ambré, ambrée, capiteux | 3 → 7 |
| ambré | labdanum, ambre gris | oriental | orientale, capiteux, ambre | 15 → 10 |
| vanille | oriental | — | — | 9 → 5 |
| myrrhe | huile essentielle | — | — | 9 → 4 |
| labdanum | chypre | ambré, chypré | — | 15 → 14 |
| tolu | alcool | — | — | 7 → 3 |
| fougère | — | — | fougéré, fougérée, coumarine, mousse | 3 → 7 |
| lavande | fougère | — | — | 9 → 5 |
| romarin | aquatique, salé | — | — | 13 → 3 |
| menthe | huile essentielle | — | — | 10 → 5 |
| musc | muscade | musqué, muscs | — | 15 → 10 |
| cuir | animal | — | — | 9 → 5 |
| castoreum | CAS | — | — | 6 → 2 |
| ambre gris | ambré, labdanum | — | — | 13 → 4 |
| chypré | — | chypre | chypre | 5 → 6 |
| mousse | pamplemousse, chêne, chypré, chypre | fougère | fougéré, fougérée, coumarine | 21 → 12 |
| épicé | oriental | — | — | 9 → 5 |
| girofle | œillet | — | — | 8 → 4 |
| muscade | musqué, musc | — | — | 11 → 4 |
| pêche | huile essentielle | lactone | — | 11 → 6 |
| cassis | CAS | — | — | 7 → 3 |
| framboise | boisé | — | — | 11 → 4 |
| fraise | hespéridé, frais | — | — | 12 → 3 |
| vert | citron vert, vétiver, galbanum, thé vert, note de tête, tête, ouverture | — | — | 37 → 6 |
| frais | fraise, ozone | hespéridé | agrume, hespéridée, zeste, zesté, fraîche, fraîcheur, aquatique | 17 → 16 |
| aquatique | — | frais | entrée frais, fresh, fraîche, fraîcheur, ozonic, vivifiant, revigorant, tonique | 5 → 13 |
| ozone | cétone | — | — | 8 → 4 |
| feuille | automnal | vert | — | 15 → 10 |
| herbe | huile essentielle | vert | — | 16 → 11 |
| thé vert | vert, huile essentielle | — | — | 15 → 3 |
| chocolat | alcool | — | — | 8 → 4 |
| réglisse | soyeux, lisse | — | — | 13 → 4 |
| note de tête | tête, estival | départ, ouverture | — | 17 → 8 |
| tête | note de tête, départ, ouverture, estival | — | — | 17 → 5 |
| ouverture | vert | note de tête, tête | — | 19 → 12 |
| note de cœur | cœur | corps | — | 12 → 7 |
| cœur | note de cœur, corps | — | — | 12 → 5 |
| corps | enfleurage | note de cœur, cœur | — | 17 → 12 |
| note de fond | fond, dry down | — | — | 11 → 6 |
| fond | sombre | note de fond, dry down | — | 16 → 11 |
| dry down | sec | note de fond, fond | — | 16 → 11 |
| pyramide | pyramide olfactive | — | — | 9 → 5 |
| pyramide olfactive | pyramide, alcool | — | — | 13 → 3 |
| extraction | concrète, CO2, parfum | — | — | 15 → 5 |
| enfleurage | floral, fleuri | — | — | 14 → 4 |
| absolue | alcool | — | — | 8 → 4 |
| concrète | estival | absolue | concrete | 11 → 7 |
| parfum | eau de parfum | — | — | 8 → 4 |
| eau de parfum | parfum | — | — | 8 → 3 |
| eau de cologne | hespéridé, alcool | — | — | 12 → 4 |
| eau fraîche | huile essentielle | — | — | 8 → 3 |
| volatilité | alcool | — | — | 8 → 4 |
| facetté | complexe | — | — | 7 → 4 |
| froid | expression | hivernal | — | 14 → 9 |
| sec | dry down, mystérieux | — | — | 14 → 4 |
| poudré | oud | sec | — | 15 → 9 |
| métallique | galbanum | — | — | 8 → 4 |
| fumé | — | — | fumée | 5 → 6 |
| salé | — | — | salée | 4 → 5 |
| aldéhyde | cannelle, cumin, amande, floral aldéhydé | — | aldehyde | 22 → 4 |
| terpène | — | — | terpene | 3 → 4 |
| alcool | froid | — | — | 9 → 3 |
| lactone | cétone | pêche, noix de coco | — | 14 → 10 |
| phénol | huile essentielle, alcool | — | phenol | 11 → 3 |
| coumarine | aquatique, salé | fougère | fougéré, fougérée, mousse | 18 → 11 |
| indole | alcool | — | — | 8 → 4 |
| synthétique | huile essentielle | — | — | 9 → 4 |
| isolat | alcool | — | — | 7 → 3 |
| floral aldéhydé | floral, fleuri, aldéhyde | — | — | 18 → 3 |
| CAS | castoreum, cassis, quotidien | — | — | 15 → 3 |
| lisse | réglisse | soyeux | — | 13 → 8 |
| élégant | — | soirée | elegant | 7 → 8 |
| évolutif | alcool | — | — | 8 → 4 |
| riche | huile essentielle | complexe | — | 13 → 8 |
| réconfortant | puissant | chaud | — | 13 → 7 |
| soirée | nocturne | — | — | 8 → 4 |
