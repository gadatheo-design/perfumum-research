# Rapport du lot X2 — le graphe en corolle (31.12)

Branche `claude/lot-x2-corolle`, partie de `main` (`34a2f8f`, lot D2a compris). Pull request en brouillon « Lot X2 — le graphe en corolle ». Aucune migration, aucune table, aucune requête nouvelle, aucune dépendance nouvelle. **Rien n'est écrit dans une base : le lot ne fait que dessiner.**

## En bref

- Le rendu « Graphe » d'une fiche plante ou molécule est la corolle : l'angle est la catégorie, la distance au centre est le nombre d'articles.
- Une ligne des années sous le dessin, avec un curseur et « Rejouer les années ».
- Viser une marque (survol, flèches), la garder (clic, toucher, Entrée), chercher dans la figure, ouvrir un secteur.
- Le mouvement de continuité, qui s'éteint par le réglage du système ou par un bouton.
- « Mettre au centre » se joue en deux temps ; le second seulement quand le dessin est à l'écran à l'arrivée.
- Les anneaux restent pour un article, un énoncé, un lieu-période, et dès qu'un second saut est dessiné. Deux corrections y sont faites.
- La page « Lire une figure » dit la corolle, le plein et le creux, et les trois mouvements.

**Un changement d'usage à connaître.** Un clic sur une marque du graphe n'ouvre plus le volet « Pourquoi ce lien ? » : il garde la marque. Le volet s'ouvre par le bouton « D'où vient ce lien ? » du bandeau, sous le dessin. C'est ce que le brief demande (partie 5) ; le test du garde-fou qui cliquait une marque est repris.

## Le chemin d'essai de Ted

Sur le site d'essai, après la mise en ligne de la branche. Rien à lancer dans « Shell ».

1. **Une fiche pauvre** (une plante à quelques molécules) : onglet « Graphe ». Tous les noms sont en marge. Les catégories vides sont des loges en pointillé, en haut à gauche ; un clic sur elles les liste.
2. **Une fiche dense** (la plante aux 919 molécules des repères) : 400 marques dessinées, un segment hachuré à la fin du secteur, et la ligne du pied « Molécules : 400 dessinées sur 919… ». Un clic sur le segment ouvre la liste. Un clic sur le fond du secteur, ou sur son titre, l'ouvre à 84 % du tour ; de nouveau, il se referme.
3. **Garder une marque** : survoler (le bandeau se remplit, les marques des mêmes articles restent claires, ses articles s'allument sur la ligne des années), cliquer (le bandeau reste, avec ses boutons), « D'où vient ce lien ? », puis Échap. Un second clic relâche.
4. **Mettre au centre et revenir** : depuis `/explorer` (bouton « Plein écran »), garder une marque, « Mettre au centre ». Les deux cœurs se croisent, la page change, l'ancien centre rejoint sa place le long du cercle. Puis le bouton de retour du navigateur : pas de voyage. Refaire depuis une fiche : seul le départ se joue (voir « Ce qui s'écarte du brief », point 9).
5. **Rejouer les années** : le bouton, puis « Pause », puis le curseur à la main. La phrase suit. À la fin, la lecture entière revient.
6. **Chercher** : taper un début de nom dans « Chercher dans la figure ». Entrée garde la plus attestée ; Échap vide le champ.
7. **Clavier seul** : Tab jusqu'au dessin (un seul arrêt), ← → d'une marque à l'autre, ↑ ↓ d'une catégorie à l'autre, Entrée garde, C met au centre, Échap relâche puis referme le secteur.
8. **Téléphone** : pas de nom en marge ; des boutons de catégorie numérotés au-dessus du dessin ; un toucher garde la marque la plus proche. La page ne défile pas de côté.
9. **Mouvement éteint** : le bouton « Mouvement », ou « réduire les animations » dans le système. Tout change d'un coup, et tout ce qui se lit reste.
10. **Les anneaux** : la page d'un article, onglet « Graphe », et une fiche plante avec « Sauts : deux ». Les traits partent du bord intérieur de leur anneau.
11. **Les repères de l'essai**, à comparer sur les 22 fiches : aucune marque sur une autre ; aucune marque sous le trait d'une autre catégorie ; les marques à deux articles ou plus sur leur cercle ; les noms de marge à 15,5 px au moins.

## Commit par commit

| Commit | Contenu |
|---|---|
| `fb026b3` Les tests, d'abord | `server/corolle.test.ts`, les quatre cas inventés (`server/test-support/corolle-inventee.ts`), un faux document et une fausse horloge (`server/test-support/faux-dom.ts`). Poussé en échec, avant le dessin |
| `70f7085` La corolle | `shared/dessin/corolle.ts` : `sceneDeLaCorolle`, `dessinerCorolle` (vignette, figure, planche), `regleDeDisposition`. `shared/dessin/corolleVue.ts` : `interpolerLesScenes`, la visée, les phrases, le passage. `traits.ts` : les contours pleins et creux. `tailles.ts` : les tailles de texte. `etat.ts` : `lectureJusquEn`. `frise.ts` : l'option `jusque` |
| `c82a401` Le lecteur | `client/src/lib/lecteurDeLaCorolle.ts` : il ne pose que `transform`, `opacity`, `r`, `cx`, `cy` et `d`, et remplace le document à la fin |
| `bb63257` Les anneaux | Un trait part du bord intérieur de son anneau ; la légende des sigles passe à la ligne |
| `7baebd8` La règle | `server/db/sousGraphe.ts` appelle `regleDeDisposition` |
| `df77659` Le départ | Le lecteur joue la première moitié du changement de centre |
| `9a5d28c` Un seul calcul | `figureDeLaCorolle` rend la chaîne et la scène ; une corolle inventée pour « Lire une figure » |
| `ba75086` La page | `GrapheEnCorolle.tsx`, `CorolleAnimee.tsx`, `client/src/lib/passage.ts`, le branchement dans `Explorateur.tsx` ; `server/corolle-garde-fou.test.ts` ; le test du clic repris |
| `e5321f3` « Lire une figure » | La corolle, le plein et le creux, les trois mouvements |
| `6914f4f` L'inventaire | `docs/donnees/tables-lues-par-main.tsv` refait : la corolle d'exemple nomme la table d'origine d'une marque inventée |
| `fdaaa2e` Le garde-fou | Le test de « Lire une figure » compte les lignes de la liste des traits ; le test de fumée vérifie l'étiquette du groupe |

Le dernier commit porte ce rapport et `CLAUDE.md`.

## Les vérifications

| Vérification | Résultat |
|---|---|
| `server/corolle.test.ts`, avant le dessin | en échec, comme voulu (poussé seul) |
| `server/corolle.test.ts`, à la fin | 173 réussis |
| `pnpm test` | 231 fichiers, 3 048 réussis, 1 ignoré. Au premier passage, un échec : l'inventaire des tables lues, refait par `pnpm tables-lues` |
| `pnpm check` | sans erreur |
| `pnpm build:standalone` | réussi |
| `server/corolle-garde-fou.test.ts` (Chromium, base de test) | 8 réussis |
| `pnpm test:standalone`, en entier, base de test rechargée | 13 fichiers, 263 réussis. Au premier passage, 261 : le sélecteur de « Lire une figure » (plus bas) et une vérification du test de fumée lui-même, corrigés puis tout rejoué |
| `pnpm test:poids`, base à l'échelle (`POIDS_EXIGER_ECHELLE=1`) | 66 réussis, 1 ignoré. Le passage à cinq fois les couples LOTUS est laissé à l'intégration continue |
| Suites avec base qui lisent le sous-graphe ou le dessin (`lot-x1-base`, `lot-x1-suite`, `lot-x1-noms`, `lot-x1-mots`, `lot-x1-parcours`, `lot-r4-base`) | 86 réussis |
| `server/dessin-grammaire.test.ts` | vert : aucun fichier hors de `shared/dessin/` n'écrit un style |

Les douze tests du brief, et où ils sont :

| Test | Où | Résultat |
|---|---|---|
| 1. Même entrée, même chaîne | `corolle.test.ts`, quatre cas, trois largeurs, trois tailles | vert |
| 2. Une marque par objet lu, les clés de la liste | idem | vert |
| 3. La distance | idem ; à 0,01 près pour deux articles ou plus | vert |
| 4. L'angle | idem ; exclure un témoin, un sigle, ou reculer dans les années ne change aucun angle | vert |
| 5. Aucun recouvrement de plus d'un pixel | idem, lecture entière | vert, avec une limite (plus bas) |
| 6. Aucun trait sous la marque d'une autre catégorie | corolle et anneaux corrigés | vert |
| 7. Les noms de marge | 15 px au moins, dans le cadre, aucun sous 600 px | vert |
| 8. `interpolerLesScenes` | t = 0, t = 1, le plus court, les opacités | vert |
| 9. `lectureJusquEn` | dernière année, avant la première, jamais décroissant, historique et empreinte intacts | vert |
| 10. Le lecteur | mouvement éteint, puis allumé avec une horloge simulée | vert, sur un faux document (plus bas) |
| 11. Grammaire, 2 Mo | `dessin-grammaire.test.ts`, `pnpm test:poids` | verts |
| 12. Fumée | `corolle-garde-fou.test.ts` | vert |

Ce que joue le test de fumée, sur une plante d'essai à six molécules et quatre articles de 1990 à 2020 :

- le chemin « viser, garder, chercher, rejouer », mouvement allumé ;
- le même chemin avec `prefers-reduced-motion` ;
- après chaque étape, le document au repos est celui de la fonction pure, à la lettre ;
- un secteur s'ouvre et se referme ; exclure les lignes L recule la marque sans changer son angle ;
- le clavier seul, jusqu'à « C », puis le retour du navigateur ;
- en plein écran, le départ puis l'arrivée ;
- un téléphone de 390 px, tactile ;
- un article garde les anneaux ;
- la page « Lire une figure ».

## Les nombres changés dans les tests

- `server/explorateur-garde-fou.test.ts` : le test « une marque du graphe ouvre « Pourquoi ce lien ? » » clique la marque, attend le bandeau gardé, vérifie qu'aucun volet n'est ouvert, puis clique « D'où vient ce lien ? ». Aucun nombre changé.
- `server/standalone-garde-fou.test.ts`, page « Lire une figure » : le sélecteur des huit lignes de la liste des traits passe de `[data-trait]` à `li[data-trait]`. Le nombre reste 8. La corolle d'exemple porte aussi `data-trait`, sur ses traits dessinés : l'ancien sélecteur en comptait 21.
- `docs/donnees/tables-lues-par-main.tsv` : une ligne, `enonces`, un fichier de plus qui nomme la table (`shared/dessin/exemple.ts`). Les comptes de l'en-tête ne changent pas : 325 tables, 202 lues, 31 nommées, 92 jamais lues.
- `package.json` et `vitest.config.ts` : `server/corolle-garde-fou.test.ts` s'ajoute à `pnpm test:standalone` et à `DB_DEPENDENT_TESTS`.
- Aucun autre test existant n'est modifié. `server/explorateur.test.ts` garde `REGLE_DU_GRAPHE`, qui reste la règle des anneaux.

Dans les cas inventés du brief, deux précisions :

- le cas dense au-delà de 400 marques (`casDense(919)`) : les marques ajoutées ont zéro ou un article, comme le dit la phrase « les moins attestées » ;
- un cas de plus, `casSature(150)` : 150 marques au même nombre d'articles dans un secteur, pour le cercle saturé.

## Ce qui n'est pas vérifié

- **La vraie base.** Les 22 fiches des repères, leurs 3 402 marques et leurs 757 et 784 noms de marge ne sont pas rejoués : je n'ai que des spécifications inventées. Les mêmes propriétés sont vérifiées sur elles. Ted comparera sur le site d'essai (point 11 du chemin).
- **Le composant monté, hors de Chromium.** Le dépôt n'a ni jsdom ni bibliothèque de montage. Le test 10 joue le lecteur sur un faux document écrit à la main, avec une fausse horloge : il couvre ce que le lecteur pose et le remplacement final. `GrapheEnCorolle` et `CorolleAnimee` montés ne sont couverts que par le test de fumée.
- **Un vrai téléphone, un vrai lecteur d'écran.** Le toucher est émulé par Chromium (390 px, tactile). La zone `aria-live` et l'étiquette du groupe sont vérifiées dans le document, pas à l'oreille.
- **La durée perçue des mouvements.** Le test vérifie l'état d'arrivée et, en plein écran, que le départ et l'arrivée ont lieu ; pas qu'ils sont agréables. Relevé image par image sur une plante d'essai : départ de 600 ms, cadre d'attente, arrivée de 540 ms.
- **Firefox et Safari.** Chromium seulement.
- **Le reste de `pnpm test:integration`.** Seules les suites avec base qui lisent le sous-graphe ou le dessin ont tourné, avec le garde-fou et le poids. Le lot ne touche aucune autre lecture.

## Une limite physique, dite

Sur un téléphone de 320 px, 200 marques au même nombre d'articles dans un seul secteur ne tiennent pas sur leur cercle, même sur trois rangs : il faudrait 1 352 px d'arc, il y en a 475. Une marque en recouvre alors une autre de 5,4 px. À 150 marques, rien ne se recouvre, aux trois largeurs. Dans les repères, le cas le plus dense (400 marques chargées, la plupart à zéro ou un article) passe. Je n'ai pas ajouté un quatrième rang : il ferait sortir la marque de son cercle, et la distance cesserait d'être exacte.

## Ce qui s'écarte du brief, et pourquoi

1. **Trois lignes du serveur, pas une.** `sousGraphe.ts` appelle `regleDeDisposition(type, false)` à l'assemblage, puis la rappelle avec `true` quand le second saut a des objets : il n'est connu qu'après l'assemblage. Plus l'import. L'empreinte ne lit pas cette règle.
2. **Les cercles voisins s'écartent aussi.** Le brief écarte en angle les marques d'un même cercle. Deux cercles voisins sont parfois plus proches que deux rayons de marque (4 et 5 articles) : la place libre la plus proche est cherchée sur le rang, puis sur les autres rangs. La distance reste exacte.
3. **Les 3,5° sont une part garantie.** Quand la place ne manque pas, une petite catégorie reçoit le même pas qu'une grande, comme dans l'annexe.
4. **À partir de 32 articles, un seul cercle**, « 32 et + », comme le dit R2 (`min(5, log2 n)`). Le nom du cercle se raccourcit (« 32+ ») quand le vide du haut est trop étroit pour lui.
5. **Sous 600 px, un numéro au bord de chaque secteur**, repris sur son bouton (« 1 · Molécules · 6 ») et dans le pied. Sans nom en marge, rien ne disait quel secteur est quelle catégorie. Un bouton « Vides » ouvre la liste des loges.
6. **Le pied dit aussi les catégories d'articles** : « … : 12, sur la ligne des années et dans la liste ; un article n'est pas une marque du dessin. » Elles ne sont pas des secteurs ; sans cette ligne, elles disparaissaient du dessin sans le dire.
7. **Pas de `<title>` sur une marque de la corolle.** Le bandeau, la pastille et la zone `aria-live` disent le nom ; une infobulle du navigateur par-dessus les masquait. Les anneaux gardent leurs `<title>`.
8. **Les articles sans date** ne comptent qu'au bout du curseur (« toutes les années »), et la phrase le dit. `lectureJusquEn` les exclut avant, comme le demande la partie 4.
9. **Le second temps du changement de centre ne se joue que si le dessin est à l'écran à l'arrivée.** C'est la condition du brief. Sur une fiche, la page remonte en haut à chaque navigation et l'adresse ne porte pas d'ancre : la section est presque toujours sous l'écran, et seul le départ se joue. En plein écran (`/explorer`), les deux temps se jouent. Faire défiler la page jusqu'à la section à l'arrivée serait un changement de navigation, hors du lot.
10. **Le lecteur écrit aussi le contenu de la couche de visée** (`g[data-visee]`), avec des fragments rendus par `shared/dessin/` : l'anneau, la pastille, les deux cœurs du départ, le point de l'ancien centre. Il n'écrit aucun style lui-même ; la grammaire reste verte. Les classes « pâle » sont retirées sans laisser d'attribut vide : au repos, le document est celui de la fonction pure.
11. **Trois ajouts au bandeau** : un bouton « Relâcher » (un second clic sur une marque de 3 px est difficile au doigt) ; une phrase d'aide quand rien n'est visé ; une hauteur réservée, pour que la page ne saute pas au survol.
12. **L'opacité des traits** a un plancher de 0,3, comme le dit R6 ; elle part de l'opacité propre du style (un trait P ou D est déjà atténué).
13. **La visée ne se dessine qu'au repos.** Pendant un mouvement ou un rejeu, l'anneau et la pastille attendent ; pâlir, lui, suit tout de suite.
14. **La planche exportée** suit le dessin : corolle à 760 px pour une plante ou une molécule sans second saut, anneaux sinon (`dessinerLeGraphe`).

## Retouches du 1er janvier

Trois retouches demandées après la relecture, avant l'essai. Même branche, même pull request, toujours en brouillon. Aucun changement de placement : ni angle, ni distance, ni rang.

### Commit par commit

| Commit | Ce qui est fait |
|---|---|
| `30013dd` | **Les tests, d'abord.** `server/corolle.test.ts` : 20 tests de plus, dont 18 échouaient sur la tête `2860caa`. `server/corolle-garde-fou.test.ts` : la phrase des années pendant le rejeu. Deux cas inventés de plus (`casEnonces`, `casTitresLongs`, `server/test-support/corolle-inventee.ts`). |
| `8b45766` | **Le code des trois retouches**, et une fiche à énoncé dans le garde-fou Chromium. |
| celui-ci | Cette section, et trois phrases dans `CLAUDE.md`. |

### 1. Un énoncé se nomme par sa phrase

- `nomDeLaMarque(marque)` (`shared/dessin/corolle.ts`, exportée) : pour un énoncé, la valeur du détail « affirmation », sans ses espaces de bord, si elle n'est pas vide ; sinon `nom`. Pour tout autre type, `nom`, même si la marque porte un détail du même nom.
- Elle est lue à quatre endroits : `PlaceDeMarque.nom` dans la scène ; les deux écritures des noms de marge, avant `enMarge`, qui n'a pas changé ; le titre du bandeau et l'annonce de `GrapheEnCorolle.tsx`. La pastille, la recherche, l'ordre du clavier et le départ vers un autre centre lisent `PlaceDeMarque.nom` : ils suivent sans autre changement. La planche dessine la même scène : ses noms de marge suivent aussi.
- La clé reste dans `phrase`, sous le titre du bandeau, et dans « Lire l'énoncé ».
- Rien d'autre ne lit cette fonction : la spécification, le serveur, la liste, les anneaux, l'export JSON et l'empreinte gardent la clé. Un test le tient (`JSON.stringify(spec)` inchangé, la liste et les anneaux écrivent la clé).

### 2. Le titre d'une catégorie garde son nombre

`nomsDeMarge` sépare le nom (« Recettes de cigarillos ») et sa fin (« · 12 »). Le nom est coupé au nombre de lettres permis moins la longueur de la fin ; la fin est ajoutée entière. De même pour « Vides · N ». Le nombre de lettres permis est le même qu'avant.

### 3. La phrase des années ne s'annonce pas à chaque pas

Tant que le rejeu tourne, `[data-phrase-des-annees]` porte `aria-live="off"` et n'a pas `role="status"`. À « Pause » ou à la fin, elle reprend `role="status"`, et son texte est reposé 60 ms plus tard : une région qui redevient vivante n'annonce que ce qui change après.

### Les vérifications

| Vérification | Résultat |
|---|---|
| `server/corolle.test.ts` sur `30013dd`, avant le code | 18 échecs, 175 réussis : les 18 tests des retouches 1 et 2 qui devaient échouer |
| `server/corolle.test.ts` sur `8b45766` | 193 réussis (173 avant les retouches) |
| `server/dessin-grammaire.test.ts` | vert |
| `pnpm check` | sans erreur |
| `pnpm test` | 231 fichiers, 3 068 réussis, 1 ignoré (3 048 avant) |
| `pnpm build:standalone` | sans erreur |
| `server/corolle-garde-fou.test.ts` (Chromium, base d'essai) | 9 réussis (8 avant) |
| `pnpm test:standalone`, en entier | 13 fichiers, 264 réussis (263 avant) |

Ce que les tests tiennent, sur des spécifications inventées :

- un énoncé dont le `nom` est une clé et dont le détail porte « Herbe d'essai — pousse au bord des routes » : la marge écrit « pousse au bord des routes » ; un autre, « Herbe d'essai sent le foin coupé » : « … sent le foin coupé » ;
- chercher « routes » le trouve ;
- sa clé n'est dans aucun texte des couches `.noms` et `[data-visee]`, ni dans le départ vers un autre centre, ni dans les noms de la planche ;
- un énoncé sans ce détail, ou dont le détail n'est fait que d'espaces, garde son `nom` ;
- le nom d'une molécule ne change pas ;
- sur la spécification dense (400 marques, puis 919), sur la petite et sur une spécification aux titres longs, à 600, 720 et 960 px, secteur ouvert ou non : chaque titre finit par « · » et le total de sa catégorie, et tient dans le nombre de lettres permis ;
- dans Chromium : pendant le rejeu, `aria-live` vaut « off » et `role` est absent ; après « Pause », `role="status"` ; à la fin aussi. Et, sur une fiche d'essai à un énoncé public : la marge, la pastille, le titre du bandeau, la recherche par un mot de la phrase, la clé sous le titre, et « Le même graphe, en liste » qui garde la clé.

### Ce qui n'est pas vérifié

- **Un lecteur d'écran.** Les attributs sont vérifiés dans Chromium ; qu'une phrase soit dite une fois à « Pause », et aucune pendant le rejeu, ne l'est pas. À écouter à l'essai (VoiceOver ou NVDA).
- **Les 46 marques d'énoncé des 22 fiches.** Je n'ai pas la base du 30.12 : la forme des marques d'énoncé est celle que `server/db/sousGraphe.ts` écrit, rejouée sur une fiche d'essai.
- **Le test Chromium de la retouche 3 n'a pas été vu échouer.** Il a été poussé avant le code (`30013dd`), mais joué seulement après : le site n'était pas construit à ce commit. Sur `2860caa`, l'élément porte `role="status"` et pas d'`aria-live` : le test y échoue à la lecture.

### Ce qui s'écarte de la demande

1. **Le test Chromium de l'énoncé est arrivé avec le code**, pas avant. Les cinq tests demandés, sans navigateur, ont été poussés d'abord.
2. **La pastille écrit la phrase depuis son début**, coupée à 34 signes, comme pour tout autre nom. La demande applique `enMarge` aux noms de marge ; la pastille lit `PlaceDeMarque.nom`, donc la phrase entière. Quand la phrase commence par le nom du centre, la pastille montre surtout ce nom (« Herbe d'essai — pousse au bord… »). Le bandeau, dessous, donne la phrase entière. À regarder à l'essai ; appliquer `enMarge` à la pastille serait une ligne.
3. **Un énoncé qui a une phrase ne se trouve plus par sa clé** dans « Chercher dans la figure » : la recherche compare le nom de la corolle. La clé reste lisible dans le bandeau et dans la liste.
4. **L'ordre du clavier range les énoncés par leur phrase** (à nombre d'articles égal), puisqu'il compare le même nom.
5. **Le texte de la phrase est reposé après le rejeu** (un `key` qui change, 60 ms après). La demande disait « la phrase du moment s'annonce une fois » : changer les seuls attributs ne suffit pas toujours à le faire dire.
6. **Un attribut de plus**, `data-nom-de-la-marque`, sur le titre du bandeau : le garde-fou le lit.
7. **Le test des titres va plus loin que la demande** : quatre spécifications au lieu d'une, et le secteur ouvert.
8. **Quatre attentes des tests poussés d'abord ont été corrigées avec le code** : elles demandaient la phrase entière là où la place la coupe (marge à 720 px, planche, pastille à 34 signes), et aucun titre coupé à 960 px, ce qui est faux pour un nom de vingt-cinq lettres. Ce que chaque test vérifie n'a pas changé.

### Ce qui reste tel quel

La limite dite dans la demande : quand le curseur des années s'arrête en chemin, deux disques peuvent se recouvrir, parce qu'une marque garde sa direction. Non touché.

### Au chemin d'essai, un point de plus

12. Une fiche qui porte un énoncé public : son nom en marge est la fin de sa phrase ; chercher un mot de la phrase le cercle ; le garder montre la phrase en titre, la clé dessous, et « Lire l'énoncé ». Puis « Rejouer les années » avec un lecteur d'écran : silence pendant le rejeu, une phrase à « Pause ».

## Où la #54 se heurtera à ce lot

La #54 (brouillon, « Essai SKOS — autres vocabulaires dans l'explorateur ») n'est pas reprise. Elle touche cinq fichiers ; trois croisent ce lot :

- `client/src/components/Explorateur.tsx` : le bloc des imports (ce lot y ajoute les siens) ; `ouvrir(o, par?, depuis = selection)`, dont ce lot ne change pas la signature mais qu'il appelle depuis « Mettre au centre » ; et `<AutresVocabulaires …>` placé juste après « Le même graphe, en liste », à quelques lignes de l'endroit où ce lot monte `<GrapheEnCorolle …>`. Conflit de texte probable, sans conflit de sens.
- `package.json` et `vitest.config.ts` : chacune ajoute un fichier à `test:standalone` et à `DB_DEPENDENT_TESTS`, sur la même ligne. À réunir à la main.
- `CLAUDE.md` : le tableau des lots.

`shared/exploration.ts` (la clé `voc`) n'est pas touché par ce lot. La corolle ne lit pas `voc` : l'année du curseur, le secteur ouvert et la marque gardée sont hors de l'adresse.

## Hors du lot, relevé sans faire

- Le second saut dans la corolle. La corolle pour un article ou un énoncé.
- L'année du curseur dans l'adresse et dans l'export.
- Glisser le doigt sur le dessin pour viser.
- Suivre d'un centre à l'autre les objets que les deux figures partagent.
- Unifier le plein et le creux entre la corolle et le portrait : une décision de Ted. La page « Lire une figure » dit aujourd'hui les deux règles, côte à côte.
- Une ancre vers la section dans l'adresse d'une fiche, qui permettrait le second temps du changement de centre (point 9).
- La liste d'onglets par défaut qui fait défiler la page de côté sur téléphone (`docs/RAPPORT-LOT-E.md`, point 24) : toujours ouverte, non touchée.

## Requêtes à rejouer sur une copie de la vraie base

Aucune : le lot n'écrit rien et n'ajoute aucune lecture. La comparaison se fait à l'écran, sur les 22 fiches des repères.
