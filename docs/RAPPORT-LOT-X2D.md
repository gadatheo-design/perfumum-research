# Lot X2d — le graphe d'abord, et un lien vers le dessin en haut de la fiche

Branche `claude/lot-x2d-graphe-d-abord`, partie de `main` (`d7117cd`). Aucune migration, aucune requête
nouvelle, aucune écriture, aucune dépendance.

**Où en est le lot.** Ses tests sont dans `main` depuis la pull request #63, fusionnée le 02.01 avec le
seul premier commit (`f7f3128`). Son code est dans la pull request #64, qui n'est pas fusionnée. `main`
est en échec depuis, et le reste jusqu'à la fusion de la #64 : voir « Suite du 2 janvier », en fin de
rapport. Cette session n'a rien fusionné dans `main`, rien déployé, rien annulé dans `main`.

Deux décisions de Ted du 02.01.2027 :

1. le cadre « Explorer les relations » s'ouvrait sur la liste ; la corolle demandait un clic sur
   « Graphe », et Ted a cherché le dessin sans le trouver ;
2. le cadre est loin sous le haut de la page : un lien en haut de la fiche y mène.

## Ce qui change

1. **Le rendu par défaut dépend du centre.** `renduParDefaut()` (`shared/exploration.ts`) : « graphe »
   pour une plante et une molécule, « liste » pour un article, un énoncé, un lieu-période.
   `selectionParDefaut`, l'écriture de l'adresse et `selectionDArrivee` la lisent ; plus rien d'autre
   n'écrit « liste » comme valeur par défaut (un test lit le fichier). Le codec garde sa règle : une clé
   absente vaut la valeur par défaut. Pour une plante ou une molécule, une adresse sans « rendu » rend le
   graphe, et la liste s'écrit « rendu=liste » ; « rendu=graphe », dans une adresse d'avant, se lit comme
   avant. `ecrireSelection()` d'une sélection par défaut reste vide, pour tout centre. En plein écran
   (`/explorer?centre=…`), la même règle.
2. **La lecture attend vraiment l'approche du cadre** (fiches plante et molécule). Voir « Ce qui s'écarte
   de la demande », point 1 : avant le lot, à 1280 × 900, elle partait à l'ouverture d'une fiche plante.
3. **La place du dessin est tenue pendant la lecture**, et ce que lit un lecteur arrêté sous le cadre ne
   descend plus quand la vue arrive (mesures, plus bas).
4. **Le lien « Voir ses relations »**, dans l'en-tête des fiches plante et molécule : un vrai lien,
   `href="#explorer-les-relations"`, avec l'icône du titre du cadre. Au clic, le dessin vient en haut de
   l'écran, là où « Mettre au centre » le place ; une adresse de fiche qui finit par cette ancre fait de
   même à l'ouverture.
5. **« Lire une figure »** dit où trouver la corolle, en une phrase.

Ce qui ne change pas : le choix du lecteur (un clic sur « Liste » s'écrit dans l'adresse ; « Ouvrir la
fiche », « Mettre au centre », le retour et l'avance du navigateur le gardent) ; les rendus offerts, leurs
noms, leur ordre (« Liste » reste le premier bouton) ; l'arrivée par « Mettre au centre », le mouvement,
le bouton « Mouvement », le mouvement réduit ; ce que montrent la liste, le dossier, la frise et le
portrait ; les fiches d'un article et d'un énoncé ; la place du cadre dans la fiche.

## Commit par commit

| Commit | Contenu |
|---|---|
| `f7f3128` Les tests, d'abord | `server/explorateur.test.ts`, `server/formes.test.ts`, `server/corolle-garde-fou.test.ts`, `server/explorateur-garde-fou.test.ts`. Poussé seul, en échec : rejoué sur le code de `main`, 7 tests unitaires sur 79 et 20 tests Chromium sur 50 échouent (18 dans le garde-fou de la corolle, 2 dans celui de l'explorateur). |
| `380143e` La règle | `shared/exploration.ts` : `renduParDefaut`, lue par `selectionParDefaut`, par l'écriture de l'adresse et par `selectionDArrivee`. `FilDEnquete.tsx` : « comparer ces deux fiches » écrit la liste. `ChercherUneGraphie.tsx` : un commentaire. |
| `62ed37e` L'approche et la place du dessin | `Explorateur.tsx` : `useApproche` ; la hauteur de la corolle gardée pendant la lecture (`data-place-du-dessin`) ; le défilement qui tient en place ce que lit un lecteur arrêté sous le cadre. |
| `c7f5570` Le lien | `LienVersLesRelations.tsx`, `client/src/lib/versLesRelations.ts` (le cadre se déclare, en mémoire vive), `arriveeSurLaFiche.ts` (`placerALArrivee` prend le nombre d'images d'attente), `Explorateur.tsx` (venir, focus, ancre), `PlantDetail.tsx`, `MoleculeDetail.tsx`. |
| `1680ea6` « Lire une figure » | Une phrase sous la règle de la corolle. |
| `b95b773` Les fiches article et énoncé ne changent pas | `Explorateur.tsx` : l'approche vérifiée et le défilement compensé ne valent que pour une fiche plante ou molécule. |
| `8d41c48` Le rapport | Ce fichier ; `CLAUDE.md` : une note, le tableau des lots (X2c dit fusionné, une ligne X2d). |
| `b4ab7ca` Fusion de `main` | `main` avait avancé : le lot N5a (#62) et la #63. Un conflit, dans le tableau des lots de `CLAUDE.md` : les lignes X2c, X2d et N5a sont gardées toutes les trois. Aucun autre fichier n'est touché des deux côtés. Les vérifications ci-dessous sont rejouées sur l'arbre fusionné. |

## Partie 3 de la demande, point par point

### a. Ce qui comptait sur la liste à l'ouverture d'une fiche

Cherché dans tout le dépôt : chaque appel de `selectionParDefaut`, `adresseDeLaSelection` et
`ecrireSelection`, chaque adresse écrite avec `rendu=` ou `/explorer?centre=`, les volets, le fil
d'enquête, `/lire-une-figure`, les visites guidées, les tests.

| Endroit | Ce qu'il écrit | Décision |
|---|---|---|
| `FilDEnquete.tsx`, « comparer ces deux fiches » | La sélection par défaut de la première fiche, plus la comparaison | **Corrigé** : `rendu: "liste"`. C'est la liste qui porte, ligne par ligne, le bouton « suivre ». Pour une plante ou une molécule, l'adresse porte maintenant « rendu=liste ». |
| `ChercherUneGraphie.tsx`, ouvrir un résultat | Le dossier pour une plante, la liste sinon, écrits en toutes lettres | Rien à changer dans le code : la liste était déjà nommée. Pour une molécule, l'adresse porte maintenant « rendu=liste » (c'est la liste qui montre ses noms, par lesquels on arrive). Un commentaire le dit. |
| `MotPage.tsx`, d'un mot vers une plante | Le dossier, écrit en toutes lettres | Inchangé. |
| `Explorateur.tsx`, « Plein écran », « Ouvrir la fiche », « Mettre au centre », le fil | La sélection du lecteur, par `adresseDeLaSelection` et `selectionDArrivee` | Inchangé : son rendu suit. Depuis une plante en graphe, « Mettre au centre » sur une molécule écrit `/molecules/<id>?fiche=plante:<id>`, sans « rendu ». |
| Les volets (« Pourquoi ce lien ? », carte d'un énoncé) | Aucune adresse de l'explorateur | Rien. |
| `shared/objets.ts`, un lieu-période | `/explorer?centre=lieu-période:<id>` | Inchangé : sa liste reste son rendu par défaut. |
| `/lire-une-figure` | Ne disait rien de l'ouverture | **Ajouté** : où trouver la corolle. |
| Visites guidées, menu, aide | Aucune mention du rendu | Rien. |
| Les rapports des lots X1, X2, X2b | Leurs chemins d'essai disent « cliquez sur Graphe » | Non réécrits : ils décrivent leur lot. Le chemin d'essai de ce rapport les remplace. |

Un effet à connaître : une comparaison lancée depuis le cadre (« Comparer avec une autre fiche »)
s'affiche au-dessus du rendu en cours. Ouverte depuis le graphe, elle montre le panneau de comparaison
au-dessus de la corolle ; les boutons « suivre » sont dans les lignes de la liste (rendu « Liste », ou
« Le même graphe, en liste » sous le dessin). Non changé.

Les tests qui comptaient sur la liste : tableau « Ce qui change dans les tests existants ».

### b. Le saut de page

Mesuré dans Chromium sur le site construit, la lecture des relations retardée de 1,2 s, sur trois fiches
synthétiques (une plante à 3 molécules, une plante à 919 molécules, une molécule). « Saut » : de combien
bouge, dans l'écran, l'élément que le lecteur a sous les yeux quand la vue arrive.

| Où le lecteur est arrêté | Avant le lot (la liste) | Le graphe par défaut, sans rien d'autre | Ce lot |
|---|---|---|---|
| Juste au-dessus du cadre, 1280 × 900 et 390 × 900 | 0 px | 0 px | 0 px |
| Sous le cadre, le bas du cadre encore à l'écran, 1280 × 900 | 855, 1 661 et 910 px | 1 084, 1 169 et 934 px | 0 px (−1 à 0) |
| Le même, 390 × 900 | 2 441, 4 399 et 2 560 px | 2 818, 2 949 et 2 162 px | 0 px |
| Sous le cadre, le cadre hors de l'écran, aux deux tailles | 0 px (Chromium compense) | 0 px | 0 px (0 à 1) |

Ce que lit un lecteur arrêté juste sous le cadre sautait donc déjà avant le lot, avec la liste. Deux
choses faites :

- **la hauteur du dessin est réservée pendant la lecture**, comme demandé : le cadre en attente passe de
  148 à 724 px à 1280 px, de 240 à 534 px à 390 px ;
- cela ne suffit pas : la vue porte, autour du dessin, la question, les rendus, les catégories, les
  réglages, la ligne des années et le pied (le cadre fait de 1 658 à 1 893 px à 1280 px, de 2 687 à
  3 483 px à 390 px). Quand la vue arrive alors que le haut du cadre est passé au-dessus de l'écran et
  que son bas y est encore, **la page défile de ce dont le cadre a grandi, d'un coup** : ce que le
  lecteur lit ne bouge pas. Rien de tel quand le cadre vient d'être placé par « Mettre au centre » ou
  par le lien.

### c. Une fiche sans aucune relation

Essayé sur une plante synthétique sans aucune ligne. Le dessin montre le nom de la fiche au centre, les
cercles vides avec leur échelle (« aucun », « 1 article », « 2 »…), un secteur hachuré « Vides · 21 »
(à 1280 px ; sous 600 px, il n'y a pas de nom en marge), et sous la figure : « Aucune marque à dessiner
dans cette lecture. », puis la liste des loges vides, une par une (« Molécules qu'elle contient (aucune
molécule) »…). Au-dessus du dessin, comme dans la liste : les boutons de catégorie (« aucune molécule ·
0 »…), la phrase « Une catégorie vide dit qu'aucune ligne n'a été lue, pas qu'il n'y a rien. », et les
comptes (« 0 groupe, 0 marque, 0 témoin ; 22 catégories vides »). Le lecteur y lit qu'il n'y a rien,
dans les mêmes mots que la liste. Rien n'a été changé.

### d. Le clavier

À l'ouverture d'une fiche, rien ne prend le focus (test : le focus est sur le corps de la page avant et
après l'arrivée du dessin). Dans l'ordre de tabulation, les cinq boutons de rendu précèdent le cadre du
dessin, qui est un arrêt (test, aux deux largeurs, sur les deux fiches).

### e. La fiche la plus chargée

La plante 330002 n'est pas dans cet environnement (règle 1). Mesuré sur une plante synthétique de même
taille : 919 molécules, dont 400 dessinées, 253 articles, 4 504 liens de littérature. Temps entre le
départ de la lecture et la vue affichée, médiane de sept ouvertures, site construit, sur cette machine ;
avant et après mesurés à la suite.

| Fiche dense | Avant le lot | Après le lot |
|---|---|---|
| 390 × 900, sans requête : la lecture part à l'approche | la liste : 278 ms (réponse 212, rendu 68) | la corolle, 400 marques : 356 ms (réponse 218, rendu 138) |
| 1280 × 900, sans requête | la liste : 408 ms (réponse 335, rendu 80) ; la lecture partait à l'ouverture, pendant que la fiche se charge | la corolle : 387 ms (réponse 243, rendu 139) ; la lecture part à l'approche |
| « rendu=graphe » dans l'adresse, 1280 et 390 px | la corolle : 611 et 647 ms ; la lecture part à l'ouverture | la corolle : 341 et 352 ms ; c'est maintenant la valeur par défaut, la lecture part à l'approche |
| « rendu=liste » dans l'adresse, 1280 et 390 px | la liste : 410 et 266 ms | la liste : 422 et 447 ms ; l'adresse porte une sélection, la lecture part à l'ouverture |

À conditions égales (390 px, lecture à l'approche), le dessin coûte environ 80 ms de plus que la liste :
c'est le rendu des 400 marques (138 ms contre 68), la demande au serveur étant la même. Deux autres
séries d'après, sur la même machine moins chargée : 295 et 332 ms à 1280 px, 291 et 288 ms à 390 px. Une
fiche à 3 molécules : 59 à 83 ms.

Un effet de la règle du codec, à connaître : un lecteur qui a choisi « Liste » sur une fiche plante a
« rendu=liste » dans son adresse ; rechargée, cette fiche lit ses relations à l'ouverture, comme toute
adresse qui porte une sélection.

## Le lien « Voir ses relations »

- **Où.** Fiche plante : dans la rangée de « Voir la famille », sous le nom latin ; la rangée existe
  maintenant quand la plante n'a pas de famille. Fiche molécule : le premier des liens de l'en-tête,
  avant « Bibliographie » et « Corrélations ».
- **Quoi.** `<a href="#explorer-les-relations">`, l'icône Waypoints, « Voir ses relations ». Il se copie,
  s'ouvre dans un nouvel onglet (un clic avec une touche reste celui du navigateur), s'active au clavier.
- **Quand.** Il ne paraît que si le cadre est dans la page : le cadre se déclare
  (`client/src/lib/versLesRelations.ts`). Pas sur une fiche masquée pour un visiteur, ni sur un article,
  ni sur un énoncé.
- **Au clic.** L'adresse prend le « # » ; la lecture part si elle n'est pas partie ; le cadre de
  l'explorateur vient en haut de l'écran dans le geste même, sans défilement animé, puis le cadre du
  dessin quand il est monté ; la garde de deux secondes et demie ; plus rien dès que le lecteur reprend
  la main. Le cadre de l'explorateur prend le focus (la tabulation repart de là), puis le dessin quand
  il est placé, sans défilement. Ni attente dessinée, ni voyage : il n'y a pas de passage. Un autre
  rendu que « Graphe » : c'est le cadre de l'explorateur qui reste en haut.
- **Par l'adresse.** Une adresse de fiche qui finit par « #explorer-les-relations » fait de même à
  l'ouverture, avec les deux images d'attente de l'arrivée.

### La place du lien à l'ouverture, et du dessin après un clic

Relevé dans Chromium sur le site construit (fiches synthétiques), la page posée.

| | 1280 × 900 | 390 × 900 (téléphone) |
|---|---|---|
| Le lien à l'ouverture, fiche plante | de 343 à 367 px | de 744 à 792 px |
| Le lien à l'ouverture, fiche molécule | de 333 à 360 px | de 616 à 664 px |
| Bas de ce qui reste collé en haut (en-tête, fil d'Ariane) | 101 px | 113 px |
| **Haut du cadre du dessin après le clic**, plante et molécule | **128 px** | **120 px** |
| Le même, à l'arrivée par « Mettre au centre » (lot X2c) | 128 px | 120 px |
| Bas du cadre du dessin : plante à 3 molécules, plante dense, molécule | 903, 931 et 847 px | 937, 993 et 711 px |
| Le cœur du dessin (`g[data-centre]`) | de 377 à 477 px | de 254 à 318 px (plante), de 239 à 303 px (molécule) |
| Le disque | de 154 à 701 px | de 146 à 427 px (plante), de 146 à 397 px (molécule) |
| Haut du cadre de l'explorateur | −481 px (plante), −385 px (molécule) | −1 784 px (plante), −1 256 px (molécule) |
| Le focus | sur le cadre du dessin | sur le cadre du dessin |
| Délai entre le clic et le dessin : 3 molécules, plante dense, molécule | 271, 550 et 159 ms | 220, 562 et 189 ms |

Le cadre du dessin d'une plante dépasse le bas de l'écran (903 px pour 900 à 1280 px ; 937 px à 390 px) :
ce qui dépasse est le pied de la figure, sous le disque. Le disque est entier à l'écran aux deux tailles.

## Les tests

Tous écrits avant le code, et poussés en échec (`f7f3128`).

- **`server/explorateur.test.ts`** (4 tests nouveaux) : le rendu par défaut de chaque type de centre, et
  `ecrireSelection` vide pour chacun ; l'aller-retour du codec (une plante en liste s'écrit
  « rendu=liste » et se relit en liste ; en graphe elle ne s'écrit pas et se relit en graphe ; une adresse
  d'avant, « rendu=graphe », se lit en graphe ; un rendu inconnu vaut le rendu par défaut ; un article, un
  énoncé, un lieu-période ne changent pas) ; `selectionDArrivee` d'une plante en dossier vers une molécule
  (graphe) et vers un article (liste), d'un portrait vers un énoncé (liste), le choix du lecteur qui suit ;
  une seule fonction dit le rendu par défaut (le test lit `shared/exploration.ts` sans ses commentaires :
  « liste » n'y est écrit que dans la liste des rendus et dans `renduParDefaut`).
- **`server/corolle-garde-fou.test.ts`**, dans Chromium (18 tests nouveaux) :
  - une fiche plante et une fiche molécule ouvertes sans requête, à 1280 et à 390 px : aucune lecture des
    relations pendant 2,5 s, la page en haut, rien n'a le focus ; à l'approche du cadre, une lecture, la
    corolle et ses marques, rien dans l'adresse, « Graphe » enfoncé, « Liste » premier bouton, les rendus
    avant le dessin dans l'ordre de tabulation, aucune attente dessinée ;
  - un clic sur « Liste » : « rendu=liste » dans l'adresse ; après un rechargement, la liste ; « Graphe »
    de nouveau : l'adresse redevient vide ; « rendu=graphe » se lit comme avant ;
  - une fiche article : la liste, rien dans l'adresse, pas de lien « Voir ses relations » ;
  - le lien, à 1280 × 900 et à 390 × 900, sur une fiche plante et sur une fiche molécule (douze tests) :
    à l'écran à l'ouverture, à découvert, la page en haut, aucune lecture avant le clic ; au clic, une
    lecture, le « # » dans l'adresse, le haut du cadre du dessin au repère de « Mettre au centre » à un
    pixel près (le repère est relevé dans le même fichier, par le geste lui-même), le cœur à l'écran, le
    disque entier sur un téléphone, le focus sur le dessin, aucune attente, aucune marque qui voyage ;
    mouvement éteint, depuis le haut de la page : la même place, sans seconde lecture ; la lecture
    retardée de trois secondes : le cadre de l'explorateur en haut dans le geste, un cran de molette, et
    plus rien ne ramène la page ni ne prend le focus ; au clavier, Entrée sur le lien puis Tab : le
    focus est dans le cadre ; la même adresse avec « #explorer-les-relations », ouverte directement : la
    même place ; avec « rendu=liste » : le cadre de l'explorateur en haut, par l'adresse puis par le lien.

### Ce qui change dans les tests existants

Aucun nombre d'objets, de marques ou de lignes ne change. Ce qui change est le rendu attendu ou l'adresse
ouverte.

| Test | Avant | Après | Raison |
|---|---|---|---|
| `explorateur.test.ts`, « une adresse vide est la sélection par défaut… » | la sélection par défaut d'une plante : `rendu: "liste"` | `rendu: "graphe"` | La règle. |
| `explorateur.test.ts`, la sélection complète et son adresse de référence | `rendu: "graphe"`, `…&rendu=graphe&ex=t91…` | `rendu: "frise"`, `…&rendu=frise&ex=t91…` | Pour une plante, le graphe ne s'écrit plus : le test garde une adresse où chaque clé est écrite. |
| `explorateur.test.ts`, « ouvrir un objet… » | d'un portrait vers une molécule : `rendu: "liste"` | `rendu: "graphe"` | Le rendu par défaut du centre d'arrivée. |
| `formes.test.ts`, deux attentes | d'un dossier vers une molécule, et `rendu=dossier` lu pour une molécule : « liste » | « graphe » | Le rendu par défaut d'une molécule. |
| `explorateur-garde-fou.test.ts`, « liste, graphe, frise, portrait… » | ouvre la fiche, lit 2 lignes dans la liste, puis graphe, frise, portrait, deux retours | ouvre la fiche, lit 2 marques dans le graphe, puis liste (2 lignes, « ?rendu=liste »), frise, portrait, trois retours | La fiche s'ouvre sur le graphe. Mêmes nombres (2, 2, 2), un pas d'historique de plus. |
| `explorateur-garde-fou.test.ts`, « ouvrir une molécule puis retour… » | `/plantes/<id>?sig=…&prof=2&dev=…` | la même, avec `rendu=liste` | « ouvrir » est le bouton d'une ligne de la liste. |
| `explorateur-garde-fou.test.ts`, « l'énoncé non public… » | `/plantes/<id>`, deux fois | `/plantes/<id>?rendu=liste` | Les lignes se comptent dans la liste. |
| `explorateur-garde-fou.test.ts`, parcours 1, visiteur et administrateur | `/plantes/<id>` | `/plantes/<id>?rendu=liste` | Le parcours se lit dans la liste (phrases, « suivre »). |
| `explorateur-garde-fou.test.ts`, « une donnée changée… » | `/plantes/<id>`, deux fois | `/plantes/<id>?rendu=liste` | « ouvrir » est le bouton d'une ligne de la liste ; la seconde visite rend la même vue. |
| `corolle-garde-fou.test.ts`, « le rendu Graphe d'une plante est la corolle… » | après un rechargement de `?rendu=graphe`, attend la corolle | approche d'abord du cadre | « rendu=graphe » est la valeur par défaut d'une plante : la lecture attend l'approche. |
| `corolle-garde-fou.test.ts`, « la même fiche ouverte par son adresse… » | `/molecules/<id>?rendu=graphe` | `/molecules/<id>?fiche=plante:<id>` | C'est l'adresse qu'écrit maintenant « Mettre au centre » ; elle porte une sélection, la lecture part à l'ouverture comme avant. Mêmes attentes. |

Les autres garde-fous qui ouvrent l'explorateur (noms, mots, suite, lexique, première visite, lot V1, lot
D2a, lot I1) passent sans changement : ils écrivaient déjà leur rendu, ou n'attendent que les comptes.

## Vérifications

Toutes rejouées sur l'arbre fusionné avec `main` (`b4ab7ca`), base de test MySQL 8 locale.

| Vérification | Résultat |
|---|---|
| `pnpm check` | vert |
| `pnpm test` | 233 fichiers, 3 103 tests verts, 1 ignoré (231 fichiers et 3 096 tests avant la fusion de `main`, qui apporte ceux du lot N5a) |
| `pnpm build:standalone` | vert |
| `pnpm test:standalone` | 13 fichiers, 292 tests verts, dont 35 dans le garde-fou de la corolle et 15 dans celui de l'explorateur (290 avant la fusion de `main`) |
| `pnpm test:smoke` | 17 fichiers, 161 tests verts |
| Les tests du lot, rejoués sur le code de `main` | 7 tests unitaires et 20 tests Chromium échouent, comme attendu |
| La grammaire des figures (`server/dessin-grammaire.test.ts`) | verte (dans `pnpm test`) ; le lot n'écrit ni `fill=`, ni `font-size=`, ni `stroke-dasharray` |
| `pnpm check` sur le commit intermédiaire `62ed37e` | vert |

## Ce qui s'écarte de la demande

1. **`useApproche` change.** La demande dit que la lecture « continue d'attendre que le cadre approche
   de l'écran ». Mesuré avant tout changement : à 1280 × 900, la lecture d'une fiche plante partait à
   l'ouverture. La fiche qui se charge est courte, son cadre est d'abord à 731 px du haut, donc à
   l'écran ; puis le portrait et les mots le repoussent vers 2 000 px. Le test demandé (« aucune lecture
   des relations ne part avant ») ne pouvait pas passer. L'approche ne compte maintenant que si le
   lecteur a fait défiler la page, ou si la page ne lit plus rien ; ce second cas se vérifie deux images
   plus tard, sur la place réelle du cadre. À 390 px et sur une fiche molécule, rien ne change : le cadre
   y est toujours sous l'écran.
2. **Réserver la hauteur ne suffit pas**, et la page défile pour tenir en place ce que lit un lecteur
   arrêté sous le cadre (point b). C'est un défilement que la page fait d'elle-même, d'un coup, du
   montant dont le cadre grandit ; il ne se produit que si le haut du cadre est au-dessus de l'écran et
   son bas à l'écran au moment où la vue arrive.
3. **Ces deux corrections ne valent que pour les fiches plante et molécule.** La demande met les fiches
   d'un article et d'un énoncé hors du lot : elles gardent l'approche d'avant, et le saut d'avant quand
   leur liste arrive sous les yeux d'un lecteur arrêté sous le cadre. Relevé, non corrigé.
4. **La place du lien sur un téléphone.** Sur la fiche plante, placé après « Voir la famille », le lien
   passait à la ligne et sous la barre du bas (de 827 à 875 px, la barre commence vers 838 px). Sur un
   écran de moins de 640 px, il ouvre donc la rangée : sous le nom latin, avant « Famille : … ». À partir
   de 640 px, il est entre « Voir la famille » et « Classification ». Sur la fiche molécule, il est le
   premier des liens, pas le dernier : sur un téléphone chaque lien prend une ligne, et le dernier est
   à 728–776 px sur une fiche aux badges nombreux, près de la barre du bas (838 px).
5. **Le lien fait 44 px de haut sur un écran tactile** (la règle de `mobile-touch.css` pour un lien),
   24 px ailleurs.
6. **Le cadre de l'explorateur porte `tabindex="-1"`**, sans contour : il reçoit le focus au clic sur le
   lien, pour que la tabulation reparte de là. Il n'est pas un arrêt de tabulation.
7. **L'ancre dans l'adresse vaut à chaque ouverture** : une fiche rechargée, ou retrouvée par le retour
   du navigateur depuis une autre page, avec « #explorer-les-relations » dans son adresse, place de
   nouveau le cadre. La demande dit « à l'ouverture de la page » ; le retour du navigateur en est une
   (lu dans le code, non essayé dans Chromium).
   Un clic sur le lien ajoute un pas d'historique (l'adresse avec le « # ») ; un second clic n'en ajoute
   pas.
8. **Dans le test du lien, la remontée en haut de la page commence par un cran de molette** : un
   défilement seul ne dit pas que le lecteur a repris la main (lot X2b), et la garde ramènerait la page.
9. **Le cadre du dessin d'une plante dépasse l'écran de 3 px à 1280 × 900** : les tests du lien vérifient
   le haut du cadre, le cœur et le disque, pas que le cadre entier tienne dans l'écran (les tests du lot
   X2c le vérifient pour la molécule, et ne changent pas).
10. **Le message du commit `f7f3128`** dit que deux tests du garde-fou de la corolle « comptaient sur la
    liste » : ils comptaient sur une lecture à l'ouverture avec « rendu=graphe ». Le tableau ci-dessus
    dit juste.

## Ce qui n'est pas vérifié

- **La vraie base.** Ni la plante 330002, ni aucune fiche réelle : les mesures sont faites sur des fiches
  synthétiques de même taille. À rejouer sur une copie (plus bas).
- **Un vrai téléphone, Safari, Firefox.** Tout est mesuré dans Chromium, écran tactile émulé. Le
  défilement qui tient le texte en place (point b) et le placement d'un coup reposent sur
  `behavior: "instant"` ; Safari sur iPhone, pendant un défilement lancé au doigt, n'a pas été essayé.
- **Un nom long sur un téléphone.** Le lien de la fiche plante est à 744–792 px avec un nom sur une
  ligne. Chaque ligne de plus du nom ou du nom latin le descend d'environ 36 px : avec deux lignes de
  plus, il passe sous la barre du bas (838 px). Non mesuré sur un nom réel.
- **Le délai du site en production** : les temps dépendent de la machine et de la base.
- **Un lecteur d'écran** : le focus est vérifié, pas ce qui est annoncé.

## Ce qui reste ouvert

- Le saut de la page sur les fiches d'un article et d'un énoncé (écart 3).
- La comparaison ouverte depuis le graphe n'offre « suivre » que dans la liste (point a).
- Relevé hors périmètre, non corrigé : sur une fiche plante rechargée, Chromium ne rend pas toujours au
  lecteur l'endroit où il était, parce que la page est courte au moment où il essaie ; c'était déjà le
  cas.

Trois points relevés par Cowork à la relecture du 02.01, lus dans le code. Le code n'est pas changé.
Les deux derniers ont été essayés dans Chromium après la relecture, sur le site construit (base de
test, fiches 1) ; les résultats sont ci-dessous.

1. **Une adresse de fiche plante ou molécule sans « rendu », gardée avant le lot, voulait dire la
   liste ; elle rend maintenant le graphe.** C'est l'effet de la règle, et il n'y a pas de moyen de
   reconnaître une adresse d'avant. Où de telles adresses vivent : un lien copié, un favori ; une étape
   du fil d'enquête, qui garde l'adresse entière (`adresse`, `shared/enquete.ts`) dans `sessionStorage`,
   donc le temps d'un onglet resté ouvert pendant la mise en ligne, et plus longtemps dans un fil
   exporté puis réimporté. Ce qui ne bouge pas : l'étape mène à la même fiche, avec les mêmes
   catégories, sigles et exclusions ; seule la forme change, et « Liste » est à un clic. L'empreinte
   d'une étape ne dépend pas du rendu (le garde-fou de l'explorateur le vérifie en passant du graphe à
   la liste) : le fil ne signalera pas à tort une donnée changée. Les adresses qui portent « rendu=… »
   se lisent comme avant. Non essayé sur un fil réel.
2. **Dans `useApproche`, tout défilement compte comme celui du lecteur.** Essayé : depuis la liste des
   plantes ou des molécules, défilée de 1 600 px à la molette, puis la fiche ouverte sans recharger
   (comme un clic sur une carte), cinq secondes sans geste.
   - Rien dans le site ne remet la page en haut à un changement de page : la page courte de la fiche qui
     se charge ramène seule le défilement à 0 px (1280 × 900) ou à 135 px (390 × 900), et c'est un
     événement de défilement. Le point est donc réel : il se produit à chaque arrivée depuis une page
     défilée.
   - À 1280 × 900, plante et molécule, 10 essais sur 10 : aucune lecture à l'ouverture, la page en haut.
     Avant le lot (`d7117cd`), la fiche plante lisait ses relations à l'ouverture dans ce cas (2 essais
     sur 2, vers 325 ms).
   - À 390 × 900, fiche molécule : la lecture part à l'ouverture dans 3 essais sur 7 (vers 340 à
     440 ms). Dans ces trois essais la page finit défilée de 8 824 px, le cadre au-dessus de l'écran.
     Fiche plante : aucune lecture à l'ouverture en 5 essais ; la page finit deux fois sur cinq défilée
     de 5 300 à 5 800 px, sans que la lecture soit partie.
   - Ce défilement n'est pas celui du lot : `window.scrollBy` (la compensation du point b) et
     `scrollIntoView` n'ont été appelés dans aucun essai. C'est Chromium qui suit un élément pendant
     que la fiche se charge, parce que la page n'a pas été remise en haut. Il existait avant le lot :
     sur `d7117cd`, la fiche plante à 390 × 900 finit défilée de 4 967 px une fois sur deux, et lit
     ses relations à l'ouverture l'autre fois. Sur la fiche molécule à 390 × 900, il n'a pas été vu
     avant le lot (3 essais, la page vers 65 px) : le lot peut l'avoir rendu plus fréquent là, ou c'est
     le hasard de sept essais ; je ne sais pas trancher.
   - Ce qu'il faudrait pour fermer le point : ne compter comme défilement du lecteur que ce qui suit un
     de ses gestes (molette, doigt, clavier, barre de défilement), comme le fait déjà la garde de
     l'arrivée. Et, hors de ce lot : remettre la page en haut à un changement de page.
3. **Sur une fiche qui ne peut pas défiler, la lecture attend que plus rien ne se lise dans toute
   l'application.** Essayé avec un écran de 9 000 px de haut, où la fiche plante tient entière. Sans
   rien retenir : la lecture part 575 ms après l'ouverture et la corolle s'affiche. Avec une lecture de
   la fiche retenue sans fin (`figures.portrait`) : aucune lecture des relations en huit secondes, et
   le cadre affiche « Lecture des relations… » alors que rien n'est demandé. Ce que j'en sais de plus :
   le compte est celui de toutes les lectures du client (`useIsFetching()` sans filtre), pas de celles
   de la fiche ; une lecture en échec finit et libère l'attente, une lecture sans réponse la retient
   jusqu'au délai du navigateur. Le lien « Voir ses relations » lance la lecture sans attendre, et un
   défilement aussi dès que la page en a la place. Pour fermer le point : une attente bornée (deux ou
   trois secondes), ou ne compter que les lectures de la fiche.

## À rejouer sur une copie de la vraie base

Le lot n'écrit rien. Trois lectures, pour choisir les fiches de l'essai :

```sql
-- Les fiches les plus chargées (la plante 330002 doit venir en tête).
SELECT plant_id, COUNT(*) AS molecules FROM plant_molecules GROUP BY plant_id ORDER BY molecules DESC LIMIT 5;
SELECT molecule_id, COUNT(*) AS plantes FROM plant_molecules GROUP BY molecule_id ORDER BY plantes DESC LIMIT 5;
-- Des plantes sans molécule, pour regarder ce que montre un dessin presque vide.
SELECT p.id, p.name FROM plants p LEFT JOIN plant_molecules pm ON pm.plant_id = p.id WHERE pm.plant_id IS NULL ORDER BY p.id LIMIT 5;
```

Puis, sur le site relié à cette copie, dans Chromium, onglet « Réseau » : ouvrir `/plantes/330002`, ne
pas défiler, vérifier qu'aucune demande `relations.sousGraphe` ne part ; cliquer « Voir ses relations »
et relever le temps de cette demande et l'arrivée du dessin.

## Le chemin d'essai

1. Ouvrir la fiche d'une plante bien reliée. Sans défiler : le lien « Voir ses relations » est sous le
   nom, près de « Voir la famille ».
2. Cliquer le lien. Le dessin vient en haut de l'écran, sous l'en-tête ; l'adresse finit par
   « #explorer-les-relations ». Rien ne voyage. Tab : le focus est dans le cadre.
3. Remonter, recommencer en défilant à la main jusqu'au cadre : la corolle est là, sans clic sur
   « Graphe ». L'adresse n'a pas de « rendu ».
4. Cliquer « Liste » : l'adresse porte « rendu=liste ». Recharger : la liste. Cliquer « Graphe » :
   l'adresse redevient celle de la fiche.
5. Garder une marque, « Mettre au centre » : la fiche de la molécule, son dessin en haut de l'écran,
   comme au lot X2c. Retour du navigateur : la plante, en graphe.
6. Sur la fiche d'une molécule : le lien est le premier des liens de l'en-tête ; même geste, même place.
7. Copier l'adresse d'une fiche avec son « #explorer-les-relations », l'ouvrir dans un nouvel onglet : le
   dessin est en haut de l'écran.
8. Ouvrir une fiche plante avec « ?rendu=liste#explorer-les-relations » : c'est le cadre de
   l'explorateur qui est en haut, avec la liste.
9. Pendant que le dessin se charge, rester arrêté juste sous le cadre (sur les onglets de la fiche) : ce
   que vous lisez ne bouge pas quand le dessin arrive.
10. Sur un téléphone : le lien se voit sans défiler, au-dessus de la barre du bas ; un toucher amène le
    disque entier à l'écran.
11. Une fiche d'article et une fiche d'énoncé : la liste à l'ouverture, pas de lien, comme avant.
12. Dans le fil d'enquête, « comparer ces deux fiches » : la comparaison s'ouvre sur la liste.
13. `/lire-une-figure` : la phrase qui dit où trouver la corolle.

## Suite du 2 janvier

### Ce qui s'est passé

- La pull request #63 a été ouverte et fusionnée dans `main` le 02.01 à 12:45 UTC, hors de cette
  session, alors qu'elle ne portait que le premier commit de la branche, `f7f3128` : les quatre fichiers
  de tests, poussés en échec (règle 9). Le code du lot n'est pas dans `main`.
- Sur `main` (`e644d4f`), relevé sur GitHub : « pnpm test » a échoué à 12:48 UTC (7 tests), le
  garde-fou à 13:13 UTC, et « Déployer sur Render » à 13:14 UTC. Les huit autres contrôles sont verts.
  Le site n'a donc pas été mis à jour par ce commit, et le lot N5a (#62), fusionné juste avant, n'est
  pas en ligne non plus.
- D'après Cowork : aucune écriture en base et aucune mise en ligne entre-temps. Ce lot n'écrit rien en
  base ; je n'ai aucun moyen de vérifier d'ici ce qui a été lancé sur la vraie base.
- `main` reste en échec jusqu'à la fusion de la #64, qui porte le code : les six commits de `380143e`
  à `8d41c48`, puis ceux de cette suite.

### `main` dans la branche

`main` (`e644d4f`) est entré dans la branche par une fusion, `b4ab7ca` ; pas de rebasage, `f7f3128`
garde son empreinte. Un seul conflit, dans le tableau des lots de `CLAUDE.md` : la ligne X2c de la
branche, la ligne X2d et la ligne N5a de `main` sont gardées. Les notes des lots N5a et X2d, plus haut,
se sont fusionnées seules. Aucun fichier venu de `main` n'est touché.

L'écart entre `main` et la branche porte sur douze fichiers, tous du lot X2d :

- `shared/exploration.ts`
- `client/src/components/Explorateur.tsx`, `FilDEnquete.tsx`, `ChercherUneGraphie.tsx`,
  `LienVersLesRelations.tsx` (nouveau)
- `client/src/lib/arriveeSurLaFiche.ts`, `client/src/lib/versLesRelations.ts` (nouveau)
- `client/src/pages/PlantDetail.tsx`, `MoleculeDetail.tsx`, `LireUneFigure.tsx`
- `docs/RAPPORT-LOT-X2D.md` (nouveau), `CLAUDE.md`

Les quatre fichiers de tests n'y sont plus : ils sont identiques dans `main`.

### Rejoué après l'entrée de `main`

Sur l'arbre fusionné (`b4ab7ca`), base de test MySQL 8 locale. Les commits suivants ne touchent que ce
rapport et `CLAUDE.md`.

| Contrôle | Résultat |
|---|---|
| `pnpm check` | vert |
| `pnpm test` | 233 fichiers, 3 103 tests verts, 1 ignoré |
| `pnpm build:standalone` | vert |
| `pnpm test:standalone` | 13 fichiers, 292 tests verts (174 dans le garde-fou du site, 35 dans celui de la corolle, 15 dans celui de l'explorateur, 14 dans celui du lot D2a, qui en gagne 2 avec le lot N5a) |
| `pnpm test:smoke` | 17 fichiers, 161 tests verts |

Aucun contrôle n'a échoué après l'entrée de `main` : rien n'a été corrigé dans le code.

### La relecture de Cowork

Lu à la tête `8d41c48` : `shared/exploration.ts`, `FilDEnquete.tsx`, `ChercherUneGraphie.tsx`, tout
l'écart d'`Explorateur.tsx`, `LienVersLesRelations.tsx`, `versLesRelations.ts`, `arriveeSurLaFiche.ts`,
l'en-tête de `PlantDetail.tsx` et de `MoleculeDetail.tsx`, `CLAUDE.md`, le rapport. Rien à corriger avant
la fusion.

Non lu : les tests (leurs titres seulement), la phrase ajoutée à « Lire une figure », la vue et la
corolle (`auMontageDuDessin` leur est maintenant toujours passé).

Trois points lus dans le code et non essayés à la relecture : ils sont dans « Ce qui reste ouvert »,
avec ce que l'essai fait ensuite en dit. Le deuxième est réel.

