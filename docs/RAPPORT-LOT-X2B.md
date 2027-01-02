# Rapport du lot X2b — trois retouches de la corolle (01.01)

Branche `claude/lot-x2b-corolle`, partie de `main` (`eabaa6c`, lot X2 fusionné). Pull request en brouillon « Lot X2b — trois retouches de la corolle ». Aucune migration, aucune requête, aucune dépendance, aucune écriture. Rien n'est fusionné ni déployé.

**Depuis.** La pull request #59 a été fusionnée dans `main` le 01.01 (`0ce038d`). La section « Suite du 2 janvier », plus bas, dit ce qui a changé ensuite sur la branche `claude/lot-x2c-le-dessin-en-haut` : à l'arrivée, c'est le dessin qui vient en haut de l'écran, pas le cadre de l'explorateur. Le reste de ce rapport décrit le lot tel qu'il a été fusionné.

## En bref

1. **Un liseré autour des marques pleines.** Une marque pleine porte un trait de la couleur du fond, peint sous le plein : deux marques qui se recouvrent restent deux marques. Aucune place ne bouge.
2. **La pastille dit le même nom que la marge.** D'un énoncé « sujet — objet », l'objet ; « … » quand le nom commence par celui du centre.
3. **Depuis une fiche, « Mettre au centre » mène à l'explorateur de la fiche suivante.** Son cadre vient en haut de l'écran, le dessin prend le focus, l'attente et l'arrivée se jouent ; mouvement éteint, la page se place au même endroit.

**À regarder à l'essai, avant tout le reste** (état du 1er janvier ; corrigé depuis, voir « Suite du 2 janvier »). Le cadre de l'explorateur vient en haut de l'écran, comme demandé. Mais le dessin commence plus bas dans ce cadre, sous la question, les rendus, les catégories et les réglages. Mesuré dans Chromium, à l'arrivée sur une fiche molécule d'essai :

| Écran | Haut du cadre | Haut du dessin | Ce qui se voit du dessin |
|---|---|---|---|
| 1280 × 900 | 128 px | 672 px | ses 228 premiers pixels, sur 733 |
| 390 × 900 (téléphone) | 120 px | 1 556 px | rien : il est sous l'écran |

Sur un écran de bureau, le haut de la corolle se voit et l'arrivée se joue, en grande partie sous le bas de l'écran. Sur un téléphone, le dessin reste sous l'écran : l'arrivée ne se joue pas, et il faut encore descendre. Placer en haut de l'écran le cadre du dessin plutôt que celui de l'explorateur changerait cela ; la demande nomme le cadre de l'explorateur, je l'ai suivie, et le choix revient à Ted (voir « Ce qui s'écarte », point 10).

## Le chemin d'essai de Ted

Sur le site d'essai, après la mise en ligne de la branche. Rien à lancer dans « Shell ».

1. **Le liseré** : une fiche dense, rendu « Graphe ». Reculer le curseur des années et s'arrêter en chemin : deux marques pleines qui se touchent gardent chacune leur bord. Les marques creuses et les marques sans appui sont comme avant. La légende du pied et celle de « Lire une figure » portent le même liseré sur V et L.
2. **En thème sombre** : le liseré prend la couleur du fond sombre.
3. **La pastille** : sur une plante qui a des énoncés, viser un énoncé. La pastille et la marge écrivent le même nom ; le bandeau sous le dessin garde le nom entier. Viser une variété de la plante : « … var. … ».
4. **Mettre au centre depuis une fiche** : sur une fiche plante, rendu « Graphe », garder une molécule, « Mettre au centre ». La fiche de la molécule s'ouvre sur « Explorer les relations », sous la barre du fil d'Ariane, pas en haut de page. Sur un grand écran, le point de l'ancien centre attend, puis rejoint sa place.
5. **Le clavier** : même chemin avec Tab, les flèches, Entrée, puis C. À l'arrivée, les flèches visent tout de suite une marque : le dessin a le focus.
6. **Mouvement éteint** (bouton « Mouvement », ou « réduire les animations » du système) : même geste ; la page se place au même endroit, sans attente dessinée ni voyage.
7. **Ce qui ne change pas** : « Ouvrir la fiche », un lien direct, le retour et l'avance du navigateur ouvrent la page comme avant. En plein écran, rien ne change.
8. **Reprendre la main** : juste après l'arrivée, faire défiler à la molette ou au doigt. La page suit, rien ne la ramène.
9. **Sur un téléphone et sur un écran bas** : le point dit en tête de ce rapport. Dire si le cadre de l'explorateur en haut de l'écran convient, ou si c'est le dessin qui doit y venir.

## Commit par commit

| Commit | Contenu |
|---|---|
| `5080fc7` Les tests du liseré, d'abord | `server/corolle.test.ts` : le style d'une marque pleine, d'une marque creuse, d'une marque sans appui ; quatre spécifications inventées aux trois largeurs, comparées à l'empreinte de leur scène relevée sur `main`. Poussé en échec : 15 tests. |
| `e5a91cb` Les tests de la pastille, d'abord | L'énoncé, la variété (ajoutée à la spécification inventée des énoncés), la molécule ; pour chaque nom de marge, la pastille dit le même. Poussé en échec : 4 tests. |
| `7856c08` Les tests de l'arrivée, d'abord | `server/corolle-garde-fou.test.ts`, dans Chromium : le geste mouvement allumé, puis retour et avance du navigateur ; le geste mouvement éteint ; la fiche ouverte par son adresse et par « Ouvrir la fiche ». Poussé en échec : 2 tests sur 3 (le troisième garde ce qui ne doit pas changer). |
| `c5ac5bd` Le liseré | `shared/dessin/traits.ts` : `styleDeLaMarque`, `epaisseurDuLisere`, la phrase `LISERE`. `LireUneFigure.tsx` : la phrase, sous le plein et le creux. |
| `13eab79` La pastille | `enMarge` exportée (`shared/dessin/corolle.ts`) ; `dessinerLaVisee` l'applique avant de couper à 34 signes (`SIGNES_DE_LA_PASTILLE`). |
| `10e4a9c` L'arrivée sur une fiche | `client/src/lib/passage.ts` (ce qui est retenu), `client/src/lib/arriveeSurLaFiche.ts` (placer, puis garder), `Explorateur.tsx` (lecture immédiate, placement, focus, marge), `GrapheEnCorolle.tsx` (le départ retient le centre visé même mouvement éteint), `arriveeValable` (`shared/dessin/corolleVue.ts`). |
| Le rapport | Ce fichier ; `CLAUDE.md` : la note de la corolle et le tableau des lots. |

## 1. Le liseré

`styleDeLaMarque`, pour un sigle plein (V, L) : `fill:<teinte>;stroke:<fond>;stroke-width:<e>;paint-order:stroke`, avec `e` = 0,32 × rayon, de 0,4 à 1,4 px, arrondi au centième. Un disque comme un losange. Le trait est peint sous le plein : il ne se voit que hors de la marque.

Rien d'autre ne change : une marque creuse (B, H, N, P, D) et une marque sans appui gardent leur style à la lettre ; le lecteur de transitions n'est pas touché.

Vérifié sur quatre spécifications inventées (dense, dense à 400 chargées sur 919, petite, molécule), à 320, 720 et 960 px : une fois le style des marques pleines ramené à celui d'avant, la scène a la même empreinte que sur `main` à `eabaa6c`. Aucune place, aucun rayon, aucun nom de marge ne bouge. 2 382 marques pleines changent de style dans ces douze scènes, aucune autre.

Regardé à l'œil, sur le cas saturé à 320 px (des marques qui se touchent) : chaque disque garde son bord.

## 2. La pastille

La pastille écrit `enMarge(type, nom, nom du centre)`, puis coupe à 34 signes. Le nom de la scène (`PlaceDeMarque.nom`) reste entier : le bandeau, la recherche, l'ordre du clavier et le départ vers un autre centre ne changent pas.

Un test vérifie, pour chaque nom de marge de trois spécifications, que la pastille et la marge disent le même nom, chacune à sa coupe.

## 3. L'arrivée sur une fiche

Ce qui se passe, dans l'ordre :

1. **Au départ.** « Mettre au centre » (le bouton du bandeau ou la touche C) retient en mémoire vive où l'on va et l'heure. Mouvement allumé, le passage en plus (d'où l'on vient, la place de la marque choisie), comme au lot X2. Mouvement éteint, rien d'autre.
2. **À l'arrivée.** La section lit ce qui est retenu pour son centre, s'il a moins de huit secondes. La lecture du serveur part tout de suite, sans attendre que la section approche de l'écran.
3. **Le placement.** Après deux images, le cadre de l'explorateur vient en haut de l'écran, d'un coup (`scrollIntoView`, `behavior: "instant"` : le défilement doux du site ne s'applique pas).
4. **La garde.** Pendant deux secondes et demie, si le cadre quitte sa place, il y est remis. Au premier geste du lecteur (molette, doigt, clic, clavier), la garde s'arrête et ce qui était retenu s'oublie.
5. **Le dessin.** Avec un voyage à jouer, la vue attend le placement (deux images) : l'arrivée ne se joue que si le dessin est à l'écran. Quand le dessin est là, son cadre reçoit le focus, sans défilement ; l'attente et le voyage sont oubliés.

En plein écran, rien ne change : ce qui est retenu s'oublie dès l'arrivée, rien n'est placé, le focus n'est pas donné.

## Les vérifications

| Vérification | Résultat |
|---|---|
| `server/corolle.test.ts`, avant le code | 15 échecs (liseré), puis 19 avec la pastille : attendus |
| `server/corolle-garde-fou.test.ts -t "lot X2b"`, avant le code | 2 échecs sur 3 : le cadre à 1 920 px du haut de l'écran |
| `server/corolle.test.ts` et `server/dessin-grammaire.test.ts`, après le code | 241 réussis |
| `pnpm check` | sans erreur |
| `pnpm test` | 231 fichiers, 3 092 réussis, 1 ignoré |
| `pnpm build:standalone` | sans erreur |
| `server/corolle-garde-fou.test.ts` (Chromium, base de test) | 13 réussis ; les quatre tests de l'arrivée rejoués trois fois de suite |
| `pnpm test:standalone`, en entier | 13 fichiers, 268 réussis (264 sur `main` après le lot X2) |

Base de test : MySQL 8 jetable, `pnpm test:db:load`, données synthétiques. Aucune base réelle.

## Les nombres changés dans les tests

- `server/corolle.test.ts` : 193 tests sur `main`, 241 ici. Une attente du 1er janvier est reprise : la pastille d'un énoncé écrivait le début de sa phrase (« Herbe d'essai — pousse au bord »), elle écrit l'objet (« pousse au bord des routes »).
- `server/corolle-garde-fou.test.ts` : 9 tests sur `main`, 13 ici. Le test de la retouche 1 attendait le nom de la fiche dans la pastille de l'énoncé ; il attend l'objet, et l'absence du nom de la fiche. Le test de « Lire une figure » lit en plus la phrase du liseré et le style de la marque d'exemple V.
- `server/test-support/corolle-inventee.ts` : une variété de plus dans la spécification des énoncés (7 marques au lieu de 6). Les autres spécifications ne changent pas.

## Ce qui n'est pas vérifié

- **Les 22 fiches des repères** : je n'ai pas la base du 30.12. Le « aucune place ne bouge » est prouvé sur douze scènes inventées, pas sur les 308 de l'essai.
- **Le composant monté** n'est couvert que par Chromium. `placerALArrivee` (le placement et sa garde) n'a pas de test unitaire : le dépôt n'a pas de quoi simuler le défilement d'une page.
- **Safari et Firefox.** La garde existe surtout pour un navigateur qui ne compense pas lui-même les changements de hauteur (Safari) : elle n'y a pas été essayée.
- **Un vrai téléphone.** Le cas du téléphone est joué dans Chromium (390 px, tactile), pas sur un appareil.
- **Un lecteur d'écran.** Le focus va au groupe du dessin, étiqueté par la description de la figure : ce qui est annoncé à l'arrivée n'a pas été écouté.
- **Le liseré hors d'un navigateur.** `paint-order` est une propriété de SVG 2. Un logiciel qui ouvre le SVG exporté sans la connaître peindrait le trait par-dessus le bord : la marque paraîtrait plus petite d'un demi-trait (0,2 à 0,7 px). Non essayé.
- **La barre de défilement.** Les gestes reconnus sont la molette, le doigt, le clic et le clavier. Un lecteur qui tire la barre de défilement dans les deux secondes et demie n'est reconnu que si le navigateur signale ce clic à la page : non vérifié. Sinon, le cadre lui est ramené jusqu'à la fin de la garde.

## Ce qui s'écarte de la demande, et pourquoi

**Point 1.**

1. La légende change aussi. Les pastilles V et L de la légende du pied, et les marques d'exemple de « Lire une figure », passent par `styleDeLaMarque` : elles portent le liseré. La demande comptait les marques ; ces pastilles en sont des images.
2. Le test « la scène est la même qu'avant » compare une empreinte (SHA-256 de la scène, relevée sur `main` à `eabaa6c`) plutôt que deux scènes côte à côte : le code d'avant n'existe plus dans la branche. Quatre spécifications au lieu de la seule dense.

**Point 2.** Rien ne s'écarte. La règle d'`enMarge` s'applique telle qu'elle est : un énoncé dont la phrase n'a pas de « — » et commence par le nom du centre s'écrit « … » et la suite, en marge comme dans la pastille.

**Point 3.**

3. **`ScrollToTop` ne remonte pas la page.** Ce composant n'est qu'un bouton « Retour en haut ». Rien, dans le client, ne fait défiler la page à un changement d'adresse : elle se retrouve en haut parce que la fiche suivante affiche un écran de chargement, plus court que la page quittée. Ce n'est donc pas exactement le haut : « Ouvrir la fiche » laisse la page à 43 px dans le test. Les deux images d'attente sont gardées ; le test de « Ouvrir la fiche » vérifie que rien ne place le cadre et que le dessin ne prend pas le focus, pas que la page est à zéro. Relevé, non corrigé.
4. **Une garde, qui n'était pas demandée.** Deux images ne suffisent pas. Mesuré dans Chromium : après le placement, le contenu de la fiche finit d'entrer en glissant et ses sections finissent de se charger ; le cadre finissait de 7 à 13 px trop haut, sous la barre du fil d'Ariane, et pas au même endroit selon que le mouvement était allumé ou éteint. La garde le remet à sa place pendant deux secondes et demie au plus, et s'arrête au premier geste. Sans elle, « le réglage du mouvement ne doit pas changer l'endroit où l'on arrive » ne tenait pas.
5. **La marge passe de 5 à 8 rem.** Une marge existait déjà (`scroll-mt-20`, 80 px). Elle gardait le cadre sous l'en-tête, pas sous la barre du fil d'Ariane, qui reste collée dessous : son bas est à 101 px sur un écran large, à 113 px sur un téléphone. À 8 rem, le cadre arrive à 128 px (120 sur un téléphone). Un fil d'Ariane sur trois lignes le recouvrirait encore.
6. **« Sert une fois » : une fois par arrivée, pas une fois par lecture.** La fiche d'une molécule monte la section de l'explorateur, la démonte et la remonte en se chargeant, à un dixième de seconde d'écart. Oubliée à la première lecture, comme au lot X2, la mémoire était déjà vide au second montage : ni placement tenu, ni focus. Elle est donc gardée jusqu'à ce que le dessin soit là. Ensuite l'attente et le voyage sont oubliés ; le centre visé reste, pour replacer le cadre et lui rendre le focus si la section se remonte encore. Il s'oublie à l'ouverture d'un autre centre, au premier geste, ou après huit secondes. Le test du retour et de l'avance du navigateur vérifie qu'elle ne ressert pas. Pourquoi la fiche remonte sa section : relevé, non cherché.
7. **La vue attend le placement** quand un voyage est à jouer (deux images), pour que le lecteur de transitions voie le dessin là où il sera. Sans voyage, rien n'attend.
8. **Le focus n'est pas pris à un lecteur qui a repris la main** entre l'arrivée et l'affichage du dessin.
9. **Un centre dessiné en anneaux** (si « Mettre au centre » y mène) est placé de même, sans focus : les anneaux n'ont pas de cadre qui le reçoive.
10. **Le dessin n'était pas en haut de l'écran**, le cadre de l'explorateur y était. La demande nommait le cadre de l'explorateur ; je l'avais suivie, et sur un téléphone « mène au dessin » n'était vrai qu'à moitié. **Mis à jour le 2 janvier :** Ted a tranché, la demande se trompait de cadre. C'est maintenant le cadre du dessin qui vient en haut de l'écran : 128 px sur un écran de 1280 × 900, 120 px sur un téléphone, le dessin entier dans l'écran aux deux tailles, et l'arrivée se joue sur un téléphone aussi. Détail et mesures : « Suite du 2 janvier ».
11. **Deux tests ajoutés avec le code**, et non avant : le cas du téléphone, et la mesure du bas de l'en-tête (le cadre arrive sous tout ce qui reste collé en haut de l'écran). Ils sont nés des mesures faites en écrivant le code.

## Suite du 2 janvier : c'est le dessin qui vient en haut de l'écran

Branche `claude/lot-x2c-le-dessin-en-haut`, partie de `main` (`0ce038d`, lot X2b fusionné). Pull request en brouillon « Lot X2c — le dessin en haut de l'écran (suite du lot X2b) ». Aucune migration, aucune requête, aucune dépendance, aucune écriture. Aucun fichier de recherche n'est touché. Rien n'est fusionné.

Le liseré et la pastille ne changent pas. Seule l'arrivée sur une fiche change.

### Ce qui change

Quand on arrive sur une fiche par « Mettre au centre », ce qui vient en haut de l'écran, sous l'en-tête et la barre du fil d'Ariane, est le cadre du dessin (`[data-cadre-de-la-corolle]`).

1. **Pendant la lecture.** Mouvement allumé, le dessin d'attente tient la place du dessin : c'est lui qui vient en haut de l'écran, et la garde le suit. Mouvement éteint, rien n'est dessiné : le cadre de l'explorateur, comme avant.
2. **Quand la lecture arrive.** La vue se monte avec ce qu'elle a au-dessus du dessin. Le cadre du dessin vient alors en haut de l'écran, d'un coup ; le reste passe au-dessus, à portée d'un défilement.
3. **Le voyage ne part qu'ensuite.** Le dessin se place lui-même quand il est monté, avant que le lecteur de transitions ne décide si l'arrivée se joue (`auMontage`, `CorolleAnimee.tsx`).
4. **La garde repart de ce placement** pour deux secondes et demie, et s'arrête au premier geste.
5. **Le focus** va au cadre du dessin, sans défilement.
6. **Mouvement éteint** : le cadre du dessin au même endroit ; ni attente, ni voyage.
7. **Un centre dessiné en anneaux** : le cadre de sa figure (`[data-cadre-des-anneaux]`) vient en haut de l'écran de la même façon, sans focus.

La marge suit ce qui est placé : le cadre du dessin, celui des anneaux et le dessin d'attente portent `scroll-mt-32`, comme le cadre de l'explorateur. Un lien direct, le retour et l'avance du navigateur, « Ouvrir la fiche » et le plein écran ne changent pas : leurs tests passent sans qu'un nombre y soit changé.

### Les mesures, aux deux tailles d'écran

Mesuré dans Chromium, à l'arrivée sur une fiche molécule d'essai, la page posée. Les valeurs sont les mêmes mouvement allumé et mouvement éteint.

| | 1280 × 900 | 390 × 900 (téléphone) |
|---|---|---|
| Bas de ce qui reste collé en haut (en-tête, fil d'Ariane) | 101 px | 113 px |
| Haut du cadre du dessin, au lot X2b | 672 px | 1 556 px (sous l'écran) |
| **Haut du cadre du dessin, maintenant** | **128 px** | **120 px** |
| Bas du cadre du dessin | 861 px | 753 px |
| Le cœur du dessin (`g[data-centre]`) | de 378 à 478 px | de 239 à 303 px |
| Le disque | de 154 à 701 px | de 146 à 397 px |
| Haut de ce qui reste collé en bas | rien (900 px) | 839 px (la barre du bas) |
| Haut du cadre de l'explorateur | −417 px | −1 316 px |
| Pendant le voyage, le cadre du dessin | à 128 px, à 1 px près | à 120 px, à 1 px près |

Un centre en anneaux (un énoncé, à 1280 × 900) : le cadre de sa figure à 128 px.

Aux deux tailles, le dessin tient entier dans l'écran, pied compris. Sur un téléphone, l'attente puis le voyage se jouent : ils ne se jouaient pas au lot X2b.

### Commit par commit

| Commit | Contenu |
|---|---|
| `607e59a` Les tests du dessin en haut de l'écran, d'abord | `server/corolle-garde-fou.test.ts`. Poussé en échec : 6 tests sur 8. Les deux qui passent gardent ce qui ne doit pas changer (le geste du lecteur ; le lien direct et « Ouvrir la fiche »). |
| `9d8da21` C'est le dessin qui vient en haut de l'écran | `client/src/lib/arriveeSurLaFiche.ts` : la cible (`cibleDeLArrivee`), `replacer`, la garde qui repart. `CorolleAnimee.tsx` : `auMontage`. `Explorateur.tsx`, `GrapheEnCorolle.tsx` : le passage de l'un à l'autre, le cadre des anneaux, les marges. |
| Le rapport | Cette section, le point 10 mis à jour ; `CLAUDE.md` : la note de la corolle et le tableau des lots. |

### Les tests

`server/corolle-garde-fou.test.ts` passe de 13 à 17 tests. Dans Chromium, depuis une fiche :

- à 1280 × 900 et à 390 × 900, mouvement allumé puis éteint (quatre tests) : le haut du cadre du dessin sous ce qui reste collé en haut et dans le premier tiers de l'écran ; rien ne couvre son bord ; le dessin entier dans l'écran ; le cœur à l'écran ; à 390 × 900, le disque entier, au-dessus de la barre du bas ;
- mouvement allumé : l'attente a été dessinée, puis les marques ont voyagé, le cadre du dessin déjà à sa place à chaque image relevée (2 px de tolérance, 1 px mesuré) ;
- mouvement éteint : le haut du cadre du dessin est le même, à un pixel près ; ni attente, ni voyage ;
- la lecture retardée de trois secondes, mouvement allumé puis éteint : le cadre du dessin est placé quand elle arrive, après la fin de la première garde ; mouvement allumé, le dessin d'attente est resté à la place du dessin plus de trente images ;
- un geste avant l'arrivée de la lecture (un cran de molette) : le dessin se monte là où la page est, rien ne le ramène, il ne prend pas le focus ;
- un centre en anneaux : le cadre de sa figure à la même place que celui de la corolle, à découvert, sans focus.

### Les vérifications

| Vérification | Résultat |
|---|---|
| `server/corolle-garde-fou.test.ts -t "lot X2b"`, sur le code de `main` | 6 échecs sur 8, attendus : le dessin à 672 px et à 1 556 px ; le cadre des anneaux absent |
| `pnpm check` | sans erreur |
| `pnpm test` | 231 fichiers, 3 092 réussis, 1 ignoré |
| `pnpm build:standalone` | sans erreur |
| `server/corolle-garde-fou.test.ts` (Chromium, base de test) | 17 réussis, trois fois de suite ; les huit tests de l'arrivée, deux fois de plus |
| `pnpm test:standalone`, en entier | 13 fichiers, 272 réussis (268 au lot X2b) |

Base de test : MySQL 8 jetable, données synthétiques. Aucune base réelle.

### Ce qui n'est pas vérifié

- **Un vrai téléphone, Safari, Firefox, un lecteur d'écran** : comme au lot X2b. Le téléphone est Chromium à 390 px, tactile.
- **Une lecture qui arrive après huit secondes** (voir ci-dessous) : non simulée.
- **Un fil d'Ariane sur trois lignes** recouvrirait le haut du dessin : la marge est fixe (8 rem).
- **Ce que le lecteur voit image par image** : le test lit la place du cadre au moment où une marque bouge, pas une capture de chaque image.

### Ce qui s'écarte de la demande, et pourquoi

1. **Huit secondes au plus.** La garde repart de chaque placement, mais passé huit secondes depuis l'arrivée plus rien ne se place : c'est l'âge d'un passage, celui que la mémoire du geste a déjà. Une lecture qui tarderait davantage laisse le lecteur où il est.
2. **Le dessin se place à chaque montage, pas une seule fois.** Le test du téléphone l'a montré : la corolle est d'abord dessinée à la largeur par défaut (720 px), puis refaite à la largeur mesurée ; sur un écran étroit, ses boutons de catégorie apparaissent alors au-dessus d'elle et la poussaient de 55 px pendant une image du voyage. Replacé à chaque montage, le cadre ne quitte plus sa place. Sans effet après un geste ou passé huit secondes.
3. **« L'attente est vue à l'écran » n'est affirmé à sa place que dans le test de la lecture retardée.** Sur la base de test, la lecture arrive en moins de deux images : l'attente est dessinée (les tests le comptent), mais trop peu de temps pour relever sa place.
4. **Les tests retardés tournent sans le service worker du site** : une route interceptée ne voit pas une demande qu'il sert. Le site dit alors que son enregistrement échoue ; ces deux tests écartent cette erreur-là, et aucune autre.
5. **Les titres des tests gardent « lot X2b »**, pour que `-t "lot X2b"` les joue tous.
6. **Un centre en anneaux, mouvement allumé** : en attendant la lecture, c'est le dessin d'attente de la corolle qui est montré, comme depuis le lot X2 ; les anneaux le remplacent. Non changé.
7. **Un autre rendu que « Graphe » à l'arrivée** : le cadre de l'explorateur vient en haut de l'écran, comme au lot X2b. « Mettre au centre » depuis la corolle garde le rendu « Graphe » ; le cas ne se présente que si le type du centre ne l'a pas.
8. **Au-dessus du dessin.** Le champ « Chercher dans la figure » et le bouton « Mouvement » arrivent sous la barre du fil d'Ariane : on en voit le bas. Pour changer de rendu ou de catégories, il faut remonter.

### Relevé sans faire

- `useLargeur` (`client/src/components/DessinSvg.tsx`) part de 720 px avant de mesurer : sur un écran étroit, tout dessin est fait deux fois, et le lecteur de transitions décide de l'arrivée sur le premier.
- Un commit de tests (`39f8bf4`, « 3 bis ») a été poussé sur `claude/lot-x2b-corolle` après la fusion de la #59. Il n'est pas dans `main` ; ses tests sont repris ici. Cette branche peut être supprimée.

### Le chemin d'essai, pour cette suite

1. Sur une fiche plante, rendu « Graphe », garder une molécule, « Mettre au centre » : le dessin de la molécule arrive sous le fil d'Ariane, entier dans l'écran ; le point de l'ancien centre attend, puis rejoint sa place.
2. Le même geste sur un téléphone : le disque entier se voit, au-dessus de la barre du bas, et l'arrivée se joue.
3. Mouvement éteint, aux deux tailles : le dessin au même endroit, d'un coup.
4. Sur une connexion lente : l'attente (ou « Lecture des relations… ») tient la place, puis le dessin la prend.
5. Faire défiler avant que le dessin n'arrive : rien ne ramène la page.
6. Garder un énoncé, « Mettre au centre » : les anneaux de l'énoncé arrivent à la même place.
7. Dire si ce qui est passé au-dessus de l'écran (rendus, catégories, recherche, bouton « Mouvement ») manque à l'arrivée.

## Hors du lot, relevé sans faire

- La fiche d'une molécule monte deux fois la section « Explorer les relations » en se chargeant. Toute section de cette fiche qui garde un état le perd une fois.
- Aucun retour en haut de page à un changement d'adresse (point 3 ci-dessus) : selon la hauteur de la page quittée et de l'écran de chargement, la page suivante peut s'ouvrir un peu sous son haut.
- La ligne du lot X2 au tableau de `CLAUDE.md` disait encore « Pull request en brouillon » : corrigée ici en « Fusionné dans `main` (pull request #58, le 01.01) ».

## Requêtes à rejouer sur une copie de la vraie base

Aucune : le lot ne lit ni n'écrit rien de plus. La comparaison à refaire est visuelle, sur les 22 fiches des repères, à une année où des marques se recouvrent.
