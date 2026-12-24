# Rapport du lot R4 — le portrait aux cinq échelles : la grammaire des figures, la convention relation → échelle, le portrait sur les fiches plante (24.12)

Branche `claude/magical-galileo-q4h7yt`, repartie de `main` le 24.12.2026 après la fusion du lot R1 (pull request #38, commit `d8efc41`). Pull request en brouillon #39, « Lot R4 — portrait aux cinq échelles ».

**Aucune migration, aucune écriture dans la base.** Le lot ne fait que lire : les tables existantes et la vue `relations`. Aucun script dans `deploy/`. Ted n'a rien à jouer sur TiDB : relecture, fusion, déploiement, puis les vérifications à l'écran (fin du rapport).

**Rien n'a été lancé sur la vraie base.** Les tests ont tourné sur la base de test locale (MySQL 8, conteneur), avec des données synthétiques aux noms inventés (« Herbe lotr4 », « Exemplaria inventa »…). Rien des notes de Ted n'entre dans le dépôt, le rapport ou les tests. Les chiffres « attendus » sont ceux du brief (copie du 20.12) : ce rapport ne les a pas mesurés. Les requêtes qui les recomptent sont à la fin.

## En bref

- **La grammaire des figures** (`shared/dessin/`, partie 1). Un module sans dépendance, lu par le serveur et par le client, testé sans navigateur.
  - Les sept traits de provenance (`traits.ts`), les teintes des cinq échelles, prises dans les variables du thème (`teintes.ts`), les trois tailles (`tailles.ts`).
  - Le générateur du portrait (`portrait.ts`), de la frise (`frise.ts`) et de la légende (`legende.ts`) : des fonctions pures qui rendent une chaîne SVG, la même pour la même spécification et le même état.
  - L'état de lecture et ses trois commandes (`etat.ts`), les exports (`export.ts`).
  - Aucune figure n'écrit une couleur, un trait ou une taille hors de `shared/dessin/` : un test lit le code (`server/dessin-grammaire.test.ts`).
- **La convention « relation → échelle »** (`shared/echelles.ts`, partie 2). Vingt-huit lignes pour une fiche plante, chacune avec son origine, son sigle et sa règle en une phrase. Chaque table de la vue `relations` et chaque table qui désigne une plante (`deploy/nettoyage/references.json`) est soit rangée, soit écartée avec sa raison (`server/echelles.test.ts`).
- **`figures.portrait`** (partie 2). Une procédure publique rend la spécification de la figure : le centre, les cinq couronnes, leurs groupes et leurs marques, les lacunes, les témoins, les règles, et la table jumelle des lignes dessinées. Mêmes règles de visibilité que `relations.voisins`.
- **Le portrait sur les fiches plante** (partie 3). Première section de `/plantes/:id`, avant les sections existantes, qui ne changent pas.
  - La vignette, la figure et la frise des témoins.
  - Un clic sur une marque ouvre « Pourquoi ce lien ? » (lot R1) ou, hors de la vue, « D'où vient-elle ? ».
  - Les listes par couronne, avec un filtre.
  - Les trois commandes, le panneau « après retrait », les exports SVG et JSON.
- **« Lire une figure »** (`/lire-une-figure`, partie 4). Une page publique, rendue depuis `shared/dessin` et `shared/echelles`, sans texte recopié. Une ligne au plan du site (493 lignes).
- **L'administration** (partie 5). Les énoncés de Ted entrent dans la couronne de leur échelle, en trait N, et ouvrent leur carte. Ceux sans échelle sont listés « au bord ». Le centre porte « masquée » pour une plante masquée.
- **Qui voit quoi** : la table du brief est tenue.
  - Un visiteur ne reçoit ni lien P, ni lien N, ni fiche de bibliographie masquée parmi les témoins, ni plante masquée dans une marque.
  - Une plante masquée répond NOT_FOUND, et sa page 404 ne porte pas la section.
  - Les couches calculées (D) sont dans la réponse, marquées `calculee: true`, éteintes à l'ouverture.
- **Rien ne disparaît.** Les onglets de la fiche plante, « Liens et provenance », l'onglet « Littérature » restent tels quels. Les graphes de forces hérités ne sont ni touchés ni étendus.

## Commit par commit

Le lot ajoute des fonctions nouvelles, pas des correctifs. Chaque commit porte ses tests avec son code, sauf l'italique d'Inter : son test est dans le premier commit, où il échouait, et le commit suivant le fait passer (règle 9). La branche n'a été poussée qu'une fois, à la fin.

### `a985fab` — la grammaire des figures (`shared/dessin/`), avec ses tests

- `traits.ts` : les sept traits du brief.

  | Sigle | Trait |
  |---|---|
  | V | plein, 2,4 |
  | L | plein, 1,1 |
  | B | tirets « 4 3 », 1,1 |
  | H | tirets « 9 4 », 1 |
  | P | pointillé « 1,5 3 », 1, atténué (opacité 0,55) |
  | D | pointillé « 1 3,5 », 1, atténué (opacité 0,55) |
  | N | plein, 1,6, dans la couleur d'action |

  Plus un trait « sans appui » (gris, atténué). Le sigle s'écrit en toutes lettres au survol (« validé (V) »…).
- `teintes.ts` : moléculaire `--foreground`, matière `--gamme-civilisations`, objet `--gamme-volcanique`, corps `--gamme-biolab`, espace `--gamme-petrichor` ; neutre `--border` et `--muted-foreground` ; actif `--primary`. Les SVG de la page écrivent `var(--…)`.
- `tailles.ts` : la vignette (36 px, sans texte), la figure (largeur du conteneur, 720 au plus) et la planche (760 px). Les tailles de texte, Inter, et l'italique pour les noms latins.
- `portrait.ts` : `dessinerPortrait(spec, taille, etat)`.
  - Cinq anneaux, le rayon est l'échelle. Une marque par objet lié, un trait radial dont la forme dit la provenance et la longueur le nombre de témoins (de 1 à 7 et plus, légende écrite).
  - Les douze marques les plus attestées de chaque couronne portent leur nom, quand la place le permet ; les autres le donnent au survol (`title`) et dans la liste.
  - Une couronne vide est hachurée sur tout son tour, avec sa phrase de lacune.
  - Pas minimal de 1,2 px : au-delà, les marques les moins attestées sont fondues en « et N autres », cliquable.
  - La phrase de disposition est écrite en pied : « Le rayon est l'échelle ; l'angle ne veut rien dire : les marques sont rangées par nombre de témoins puis par nom. »
  - La planche ajoute le titre, la date de l'instantané, les comptes, la légende des seuls sigles présents et, en annexe, la liste des lignes dessinées.
- `frise.ts` : la ligne du temps des témoins, graduée tous les 5 ans. Un point par article, d'aire proportionnelle au nombre de marques qu'il soutient. « N sans date » à part.
- `etat.ts` : l'état de lecture et les trois commandes (détail plus bas, partie 3).
- `export.ts` : `exporterSvg` remplace chaque `var(--…)` par sa valeur résolue (un fichier exporté ne contient aucun « var( »). `exporterJson` et `lireExportJson`, au format `perfumum-figure/1` : la spécification et l'état.
- `assembler.ts` (de la lecture à la spécification), `legende.ts`, `exemple.ts` (la spécification synthétique de la page « Lire une figure »), `svg.ts`, `spec.ts`, `index.ts`.
- Tests (`server/dessin-grammaire.test.ts`, 24 cas) :
  - les traits et les teintes, ces dernières comparées à `:root` d'`index.css` ;
  - les trois tailles rendent un SVG bien formé ; le rendu est déterministe ; la vignette n'a aucun texte ; la planche porte la date et autant de lignes d'annexe que la spécification ;
  - la phrase de lacune et la mention d'une couche calculée éteinte ;
  - 919 marques à 720 px ; à 300 px, « et N autres » ;
  - la machine d'état ;
  - les exports, sans « var( » ; un JSON exporté, relu, redessine la même chaîne ;
  - **la règle du grep**.
- **La règle du grep.** Aucun fichier de `client/src`, `server` ou `shared` n'écrit `stroke-dasharray`, `fill=` ou `font-size=` hors de `shared/dessin/`, sauf les fichiers hérités. Ceux-ci sont listés, figés, dans `server/test-support/dessin-heritage.ts` (134 fichiers : graphiques Recharts, icônes, cartes). La liste ne peut que diminuer : un fichier nouveau qui écrit l'un de ces attributs fait échouer le test.

### `210082b` — l'italique 400 d'Inter

Une ligne d'`index.css` : `Inter:ital,wght@0,400;0,500;0,600;0,700;1,400`. Le test de l'italique, posé au commit précédent, échouait avant ; il passe depuis.

### `222d406` — retouches du rendu, vues dans Chromium

Rendu vu dans Chromium sur une base synthétique, puis quatre retouches :
- un nom déplacé de plus de 0,35 radian de sa marque n'est pas écrit (il reste au survol et dans la liste) ;
- la règle de longueur passe sous la légende des traits ;
- le nom latin du centre tient sur deux lignes ;
- une lacune sans absence connue dit « aucune marque à cette échelle ».

### `b4ea305` — la convention « relation → échelle » (`shared/echelles.ts`)

- `CONVENTION` : les 28 lignes de la table du brief, dans l'ordre moléculaire, matière, objet, corps, espace, puis les témoins et l'administration. Chacune porte sa clé, son origine (branche de la vue ou table), son sigle, sa règle, et, pour une couche calculée, `calculee: true`.
- `ECARTEES` (17 tables) : celles que le brief écarte, avec la raison qu'il donne, plus les branches de la vue qui ne relient pas une plante (`molecules_recettes`, `tabac_molecule_links`, `bibliography_cross_citations`, `molecule_synergies`, `molecular_interactions`, `molecular_transformations`, `pyrolysis_transformations`, `lieux_periodes`, `rarete_molecules`).
- `HORS_CONVENTION_V1` (25 tables) : les tables de `references.json` qui désignent une plante sans être dans la table du brief, chacune avec sa raison.
  - Onze ne sont pas des relations : journaux, contributions en attente, identifiants écrits en texte, masquage, une table réservée, une table vidée au lot N4a.
  - Quatorze sont marquées « à examiner ». Ce sont des candidates à une couronne, ou des doublons probables : `genomic_plant_links`, `plant_extractions`, `perfumum_plant_molecules`, `material_sources`… (liste dans « Ce qui reste ouvert »).
- `nommeDansLeTexte(texte, noms)` : la règle des couches D. Le nom ou le nom latin de la fiche, en mots entiers, sans casse ni accents, trois caractères au moins.
- `avecEnonces(spec, enonces)` : la partie 5 (plus bas).
- `shared/relations.ts` : `adresseDe` est étendu.

  | Type | Adresse |
  |---|---|
  | terroir | `/terroirs/<id>` |
  | tradition | `/traditions-olfactives/<id>` |
  | fil narratif | `/fils-narratifs/<slug>` |
  | parcours | `/parcours-olfactif/<code>` |
  | recette de cigarillo | `/recettes-cigarillos/<slug>` |

  Une variété ou une matière rattachée est une fiche plante : `/plantes/<id>`. Un identifiant vide rend `null`.
- Tests (`server/echelles.test.ts`, 14 cas) :
  - **les branches de la vue sont relues dans la migration du lot N4d**, qui définit la vue `relations` en dernier, puis comparées à la liste constante ;
  - chaque table de la vue, chaque table hors vue et chaque table de `references.json` qui désigne une plante est rangée ou écartée, et aucune ne l'est deux fois ;
  - l'ordre des couronnes, les libellés repris du lot R1, les couches D et les phrases d'absence ;
  - `nommeDansLeTexte` ;
  - `adresseDe` : chaque adresse rendue est une route déclarée dans `App.tsx`.

### `48fa6b2` — la procédure publique `figures.portrait` et sa suite sur base

- `server/db/portrait.ts` lit, pour une plante, une requête par groupe de la convention (EXPLAIN plus bas). Points à noter :
  - les couples de `litterature_liens` au statut automatique ou validé : V si validé, sinon L, le témoin étant l'article ;
  - les rattachements dans les deux sens ;
  - les recettes par une matière, au sigle du plus faible des deux sauts ;
  - les deux couches calculées (recettes et traditions qui nomment la plante dans leur texte), lues en entier et filtrées en mémoire par `nommeDansLeTexte`. Une recette déjà reliée par une matière n'y est pas répétée.
- `server/db/portrait.ts` construit la spécification par `assemblerPortrait`. Points à noter :
  - 1 000 marques au plus par groupe, puis `offset` et `nextOffset` ;
  - une table absente rend une liste vide ;
  - pour un visiteur : ni P, ni N, ni plante masquée dans une marque, ni fiche masquée parmi les témoins ;
  - le centre porte `masquee` pour l'administration seulement ;
  - « nature non précisée » quand `plants.nature` est vide.
- `server/routers/figures.ts` : `figures.portrait`, entrée `{ type: "plante", id, groupe?, offset? }`. NOT_FOUND pour une plante absente, ou masquée vue par un visiteur.
- `server/lot-r4-base.test.ts` (15 cas, ajouté à `DB_DEPENDENT_TESTS`), sur une base synthétique :
  - six plantes : une espèce, deux matières rattachées, une variété, une variété masquée, une fiche vide ;
  - quatre molécules (B LOTUS avec part, L, P, B) ;
  - quatre articles : 2005, 2015, un masqué, un sans année ;
  - des marques dans chaque couronne, dont une recette qui nomme la plante dans son texte, deux terroirs (un sans coordonnées) et un fil narratif ;
  - trois énoncés : « Acceptée » (échelle Moléculaire), « Candidate » (sans échelle, par un document), « Rejetée ».

  Ce qui est vérifié, en visiteur puis en administrateur :
  - les comptes par couronne et par sigle ;
  - NOT_FOUND pour la plante masquée ;
  - l'absence de P, de N et des fiches masquées pour un visiteur ;
  - la couche D éteinte et ses marques présentes avec `calculee: true` ;
  - la lacune d'une couronne vide ;
  - les énoncés dans leur couronne et « au bord » ;
  - le poids (moins de 2 Mo).

### `0c0d304` — tables lues refaites

`pnpm tables-lues` : `server/db/portrait.ts` lit des tables jusque-là seulement nommées (`chemotypes`, `curated_journeys`…), et `shared/echelles.ts` nomme chaque table de la convention. `server/nettoyage-carte.test.ts` le demandait. `server/tables-videes-n4.test.ts` reste vert : les tables vidées au lot N4a sont nommées dans `ECARTEES`, jamais lues.

### `fae0eab` — le portrait aux cinq échelles, première section des fiches plante

`client/src/components/PortraitCinqEchelles.tsx`, posé dans `PlantDetail.tsx` avant les onglets.

- **En-tête.**
  - Le titre « Portrait aux cinq échelles », la vignette, et, pour l'administration, « masquée ».
  - Le sous-titre du brief et le lien « Comment lire cette figure ».
  - La ligne des comptes : « N marques avec appui · n masquées, comptées · N témoins · N lignes de la base · empreinte … ».
- **La figure.**
  - Elle est mesurée par `ResizeObserver` et rendue par `dessinerPortrait`.
  - Survol d'une marque : nom, type, sigle en toutes lettres, nombre de témoins, origine (`title`).
  - Clic sur une marque : « Pourquoi ce lien ? » (`relations.pourquoi`, lot R1) quand l'objet est dans la vue. Sinon, « D'où vient-elle ? » (`VoletOrigine.tsx`), qui montre la ligne d'origine et ses détails par liste blanche, déjà dans la spécification, sans appel au serveur. Pour un énoncé (administration), sa carte.
  - Les deux volets passent par l'état unique du lot R1 (`voletsDesLiens.ts`) : un volet à la fois, Échap ferme.
- **Les listes.** Un bouton par couronne (« Moléculaire · 4 »…) ouvre la liste de ses marques, triée comme la figure, avec un champ de filtre par nom.
  - Chaque marque y est un bouton nommé (accès au clavier), avec son sigle, ses témoins, son adresse et « masquer ».
  - Chaque groupe a « masquer le groupe ».
  - « et N autres » ouvre la même liste.
- **La frise.** Un clic sur un point mène à la page de l'article (brief). La liste des témoins, juste dessous, porte « exclure du calcul » et « masquer » par article.
- **« Lire autrement ».**
  - « exclure les lignes X » par sigle présent (V, L, B, H ; P et N pour l'administration).
  - « afficher » / « éteindre » par couche calculée.
  - « Réafficher », « Tout réafficher ».
- **Les trois commandes** ne touchent que l'état de lecture de la page : rien n'est écrit.
  - Masquer ne change aucun compte (« n masquées, comptées »).
  - Exclure retire du calcul les lignes d'un témoin, d'un sigle ou d'une couche. Une marque qui garde une ligne reste, plus courte ; une marque qui n'en garde aucune devient hachurée, comptée « sans appui », hors des totaux.
  - « Réafficher » annule la dernière commande et compare l'empreinte de la lecture avant la commande et après le rétablissement : « Lecture précédente rétablie : empreinte identique (…) », ou « différente ». « Tout réafficher » vide l'historique.
- **Le panneau « après retrait »**, après chaque exclusion.
  - Par couronne : les marques avec appui, avant → après.
  - Chaque marque sans appui avec ce qui lui reste : autres témoins ; une ligne B et sa source, et quand la source commence par « LOTUS », « même provenance que les lignes lues, pas un appui indépendant » ; une odeur décrite ; pour l'administration, les énoncés qui la visent.
  - Puis la phrase du brief : « Retirer une source ne change aucune liste ; il change ce que cette page peut encore affirmer. »
- **Les exports.**
  - « SVG » : la planche, les variables résolues par `getComputedStyle` sur la page.
  - « JSON » : la spécification et l'état de lecture.
  - Noms de fichier `portrait-<id>-<date>.svg` et `.json`.
- **Administration.**
  - `sourcesTed.enonces.parFiche` n'est appelée qu'avec `enabled: admin` (garde du lot R1, `server/lot-r1-appels-admin.test.ts`).
  - Le bloc « au bord : N énoncés sans échelle renseignée ».

### `0945f9e` — la page « Lire une figure » (`/lire-une-figure`)

`client/src/pages/LireUneFigure.tsx`. Chaque texte vient de `shared/dessin` et `shared/echelles`.
- Les sept traits et le trait « sans appui », chacun dessiné.
- Les cinq échelles et leurs teintes.
- Un portrait d'exemple (vignette, figure, frise), dessiné depuis `EXEMPLE_DE_PORTRAIT` (noms inventés).
- « Ce qu'une marque compte » (des lignes et des témoins, jamais une teneur ni une solidité).
- Les trois commandes.
- La convention, partie par partie, avec ses règles.
- « Ce qui n'est pas dessiné, et pourquoi » (`ECARTEES`, `HORS_CONVENTION_V1`).

Il n'existe pas de page « D'où viennent les données » : aucun lien (brief).

Route dans `App.tsx` (`LazyRoute` : en-tête, pied de page et fil d'Ariane du site). Une ligne au plan du site :

```
/lire-une-figure	Projet et sources	/lire-une-figure	hors-menu		Lire une figure	approfondissement	non	lot R4 (24.12)
```

Le plan passe à 493 lignes (`server/plan-du-site.test.ts`). `pnpm fil-ariane` refait `filAriane.json` : Accueil › Projet et sources › Lire une figure. `pnpm redirections` et `pnpm rubriques` : à jour, sans changement (une page hors menu).

### `1665de6` — le portrait et « Lire une figure » dans le garde-fou Chromium

Un bloc de huit cas dans `server/standalone-garde-fou.test.ts`, sur une plante d'essai (deux molécules, deux articles) et une plante masquée :
1. Le portrait se rend en vignette (36 px, sans texte), en figure (deux marques) et en frise (deux témoins), sans erreur dans la console.
2. Exclure un témoin depuis la liste de la frise : « 2 marques avec appui » devient « 1 marque avec appui », « 1 témoin dans le calcul sur 2 ». Une marque hachurée apparaît, et « après retrait » dit « 2 → 1 ». « Réafficher » écrit « empreinte identique », et les comptes reviennent.
3. Les deux exports produisent un fichier. La planche porte « Instantané du », aucun « var( », quatre lignes d'annexe. Le JSON se relit (`perfumum-figure/1`, l'identifiant de la plante, l'état).
4. Un clic sur une marque ouvre « Pourquoi ce lien ? » (trois lignes : B et deux L), Échap le ferme.
5. La plante masquée répond 404, et sa page n'a pas la section pour un visiteur.
6. `/lire-une-figure` : un en-tête, un pied de page, un fil d'Ariane (… › Projet et sources › Lire une figure), les huit traits, la convention, l'exemple, aucune erreur.
7. Le visiteur a appelé `figures.portrait` et aucune procédure `sourcesTed.*`.
8. En administrateur, la plante masquée a son portrait, mention « masquée ».

### `6a21d25` — `figures.portrait` dans les suites des plantes et des fiches masquées

- `server/plantes-masquees.test.ts` : la plante d'essai a son portrait avant d'être masquée et ne l'a plus ensuite.
- `server/fiches-masquees.test.ts` : la fiche d'essai est un témoin du portrait de la plante 1 avant d'être masquée, et n'y figure plus ensuite.

### `7007f66` — inventaire des procédures refait

`pnpm inventaire:procedures`, lancé seul sur la base de test rechargée. Une ligne nouvelle : `figures.portrait`, publique, appelée par `/plantes/:id`, sans champ sensible ni table réservée.

### Dernier commit — rapport et consignes

Ce rapport, la ligne « R4 » du tableau des lots de `CLAUDE.md`, et trois notes « À savoir » : la grammaire et sa règle du grep, la convention, `figures.portrait`.

## Vérifications

Sur la base de test locale (MySQL 8, conteneur), données synthétiques. À la fin de la branche :

| Vérification | Résultat |
|---|---|
| `pnpm test` | 208 fichiers, 2 585 réussis, 1 ignoré (le même qu'avant le lot). À la fin du lot R1 : 206 fichiers, 2 547. |
| `pnpm check` | 0 erreur |
| `pnpm build:standalone`, `pnpm build` | construits |
| `server/lot-r4-base.test.ts` (avec base, `DB_DEPENDENT_TESTS`) | 15 sur 15 |
| `plantes-masquees`, `fiches-masquees`, `champs-sensibles` | 5, 6 et 5 sur 5, 6 et 5 : `figures.portrait` y est appelée en visiteur, et ne rend ni la plante masquée, ni la fiche masquée, ni un champ sensible |
| `pnpm test:smoke` | 16 fichiers, 153 sur 153, sur la base de test rechargée (voir plus bas) |
| `pnpm test:standalone` (Chromium) | 176 sur 176 : 167 du garde-fou (dont les 8 du bloc R4), 9 de la garde de l'administration |
| `pnpm test:poids`, base à l'échelle (`POIDS_EXIGER_ECHELLE=1`) | 66 réussis, 1 ignoré : aucune lecture publique au-dessus de 2 Mo, pages de liste sous 500 Ko |
| `server/plan-du-site.test.ts`, `fil-ariane`, `liens-internes`, `liens-rediriges`, `adresses-publiques`, `navigationConfig` | verts ; `docs/plan-du-site-ecarts.txt` reste vide |
| `pnpm redirections`, `pnpm rubriques` | à jour, inchangés |
| `acces-reserve`, `lot-r1-appels-admin` | verts : `sourcesTed.enonces.parFiche` reste une `adminProcedure`, appelée par le portrait avec `enabled: admin` |
| `pnpm tables-lues`, `pnpm carte-des-references --verifier` | refait ; à jour (aucune colonne nouvelle qui désigne une fiche) |
| `pnpm inventaire:procedures` | refait : une ligne nouvelle |
| EXPLAIN, poids de la fiche la plus lourde | sections suivantes |

**Un premier `pnpm test:smoke` a donné 4 échecs** (`api-corrections-lot-b`).
- Cause : la base de test portait des lignes laissées par une suite d'intégration lancée pendant le lot R1 (molécules « Test Molecule », plantes « Test Plant », comme `csv-import` en laisse ; `CLAUDE.md` le signale). Les tests attendaient trois lignes par table et en trouvaient sept.
- Ce n'étaient pas des lignes du lot R4 : `lot-r4-base` et le garde-fou retirent les leurs.
- Base rechargée (`pnpm test:db:load`), même commande : 153 sur 153.

**`pnpm test:integration` complet n'a pas été relancé.** Au lot R1, il montrait les mêmes 179 échecs que `main`, cas par cas : des tests qui attendent des données réelles ou un service externe. Le lot R4 ne touche aucune des procédures en cause. Les suites qu'il touche ont tourné une à une (tableau).

**Le garde-fou est près du plafond du limiteur de débit** (lot R1, point ouvert). Le bloc R4 ouvre sept pages de plus. Le garde-fou complet est passé (176 sur 176), mais la marge a encore diminué.

## EXPLAIN des requêtes nouvelles

Mesuré sur la base de test **à l'échelle** (`perfumum_echelle_test`, `TEST_DB_ECHELLE=reelle pnpm test:db:load`, profil du relevé du 18.12), après `ANALYZE TABLE`, pour la plante qui a le plus de couples. La requête est celle de `server/db/portrait.ts`.

| Requête (groupe) | Table | Accès | Index | Lignes estimées |
|---|---|---|---|---|
| Molécules (B) | `plant_molecules`, puis `molecules` | ref, eq_ref | `fk_1` (plant_id), `PRIMARY` | 12, 1 |
| Molécules (L) | `litterature_liens` | range | `litterature_liens_entite_idx` (entite_type, entite_id, statut) | 11 |
| Gènes → terpènes | `gene_terpene_links` | **ALL** | — | 300 |
| Matières premières | `raw_materials` | ref | `fk_1` (plant_id) | 1 |
| Rattachements (deux sens) | `plante_rattachements` | **ALL** (le `OR` sur deux colonnes) | — | 1 |
| Chimiotypes | `chemotypes` | **ALL** | — | 300 |
| Variations saisonnières | `seasonal_variations` | ref | `fk_1` | 1 |
| Recettes par une matière | `raw_materials` → `recette_raw_materials` → `recettes` | ref, ref, eq_ref | `fk_1`, `rrm_raw_material_idx`, `PRIMARY` | 1 |
| Parfums | `plant_perfumes` | ref | `unique_plant_perfume` | 1 |
| Recettes de cigarillos | `cigarillo_recipe_ingredients` | **ALL** | — | 300 |
| Parcours | `journey_items` | **ALL** | — | 300 |
| Échantillons | `sample_images` | ref | `sample_images_plant_idx` | 1 |
| Expériences | `olfactive_experiences` | ref | `idx_plant` | 1 |
| Descripteurs | `descriptor_plant_links` | ref | `idx_plant_id` | 1 |
| Odeur décrite | `pyrfume_olfactory_descriptors` | range | `pyrfume_descriptors_molecule_idx` | 21 |
| Terroirs | `plant_terroirs`, puis `terroirs` | ref, eq_ref | `unique_plant_terroir`, `PRIMARY` | 1 |
| Zones | `plant_geographic_zones` | ref | `unique_plant_zone` | 1 |
| Marqueurs | `civilizational_markers` | ref | `civilizational_markers_plant_idx` | 1 |
| Fils narratifs | `story_elements` | **ALL** | — | 300 |
| Articles qui en traitent | `bibliography_entity_links` | ref | `entity_type_idx` | 1 |

- **Les index de `litterature_liens` servent.**
- **Cinq index manquent sur un `plant_id`** (ou l'équivalent) : `gene_terpene_links.plant_id`, `chemotypes.plant_id`, `cigarillo_recipe_ingredients.plant_id`, `journey_items.plant_id`, et `story_elements (entity_type, entity_id)`.
  - Sur la copie du 20.12, ces tables ont 24, 28, 127, 23 et 33 lignes de plantes (brief) : le parcours entier est sans conséquence aujourd'hui.
  - Relevé, sans migration (brief).
- **`plante_rattachements`** est lue par `plant_id = ? OR espece_id = ?` : MySQL parcourt la table. Elle a 311 lignes (brief) ; deux requêtes en `UNION` utiliseraient les index. Relevé, non changé.
- **Les deux couches calculées lisent `recettes` et `traditions_olfactives` en entier** à chaque portrait (nom, description, formule ; matières symboliques, description longue), puis filtrent en mémoire. Sur la base à l'échelle, c'est la part la plus lourde de la lecture. Sur la vraie base, c'est raisonnable (une centaine de recettes et 70 traditions), mais à revoir si `recettes` grossit : un cache par recette, ou un `LIKE` côté base.
- **Durée** : 64 à 116 ms pour la fiche lourde ci-dessous, sur la base à l'échelle (MySQL local).

## Poids de la réponse la plus lourde

Le brief estime la plus lourde (330002, 919 molécules, 656 lignes L, 136 témoins) à moins de 300 Ko. Mesuré sur la base à l'échelle, avec une plante synthétique à ce profil, ajoutée puis retirée :
- 919 lignes B, dont deux tiers de source « LOTUS (Wikidata) » ;
- 615 lignes L sur 136 témoins, dont un à 75 molécules (656 demandées ; les doublons de la clé unique ont été écartés) ;
- 1 534 lignes dessinées au total.

| Public | Octets (JSON) | Durée |
|---|---|---|
| visiteur | 662 740 (647 Ko) | 116 ms |
| administration | 662 756 (647 Ko) | 64 ms |

**Le double de l'estimation du brief, sous la règle des 2 Mo.** Le poids vient surtout de chaque marque (ses identifiants de témoins, son origine, ses détails) et de la table jumelle des lignes (1 534 entrées). Les noms synthétiques de la base à l'échelle sont plus longs que les vrais : sur la vraie base, la réponse sera probablement plus légère. À mesurer sur une copie (`figures.portrait` pour 330002), puis à alléger si besoin : par exemple, ne rendre les lignes jumelles qu'à l'export.

## Écarts avec le brief, et choix faits sans lui

1. **La règle du grep a ses exceptions.** 134 fichiers d'avant le lot écrivent déjà `fill=`, `stroke-dasharray` ou `font-size=` (graphiques Recharts, icônes, cartes). Ils sont listés et figés dans `server/test-support/dessin-heritage.ts`. La liste ne peut que diminuer, et tout fichier nouveau est tenu par la règle.
2. **Les couches D n'ont pas de bouton dans la figure.** La figure écrit « N recettes nomment cette plante dans leur texte (calculé) — couche calculée, éteinte. ». Le geste « afficher » est un bouton de « Lire autrement », juste sous la figure : un texte de SVG n'est pas un bouton, et la planche exportée doit rester un dessin. Le brief écrit « — afficher ».
3. **Exclure un témoin se fait dans la liste des témoins, sous la frise.** Le brief demande qu'un clic sur un point de la frise mène à la page de l'article, et que les témoins s'excluent « depuis la frise ou la liste des témoins ». Le clic garde la navigation ; « exclure du calcul » et « masquer » sont dans la liste, ouverte d'un geste, juste dessous.
4. **« D'où vient-elle ? » pour une marque hors de la vue** (terroir, parfum, chimiotype…). Le brief dit « un volet du même composant qui montre la ligne d'origine par liste blanche ». C'est un volet à part (`VoletOrigine.tsx`), porté par le même état que « Pourquoi ce lien ? » (un volet à la fois). Il montre ce que la spécification contient déjà, sans appel au serveur.
5. **« Odeur décrite pour ses molécules » et « Pays d'occurrence (GBIF) »** sont des groupes « liste », pas des marques : un compte et une liste dans la couronne, comme le brief le demande pour Pyrfume. « Profil olfactif en prose » est un voile, une mention sans marque.
6. **Une recette déjà reliée par une matière** n'est pas répétée dans la couche calculée « Recettes qui la nomment dans leur texte ».
7. **Les fils narratifs** sont rendus quel que soit leur statut ; le statut est dans les détails.
8. **Au-delà de 1 000 marques dans un groupe**, la procédure rend `offset` et `nextOffset`, et la liste le dit. Le composant ne charge pas la suite. Sur la copie du 20.12, le plus gros groupe compte au plus 919 marques plus les molécules lues seulement par L ; il peut dépasser 1 000 pour une ou deux fiches. À vérifier sur une copie (bloc 3 des requêtes).
9. **Le bloc des notes de Ted reprend `sourcesTed.enonces.parFiche` telle quelle** (brief). Elle rend les énoncés qui portent sur la fiche *et* s'appuient sur un article. Un énoncé qui porte sur la fiche sans aucun article n'entre donc pas dans le portrait.
10. **L'heure de l'instantané** est écrite en UTC : « Instantané du 24.12.2026, 14 h 05 (UTC) ».
11. **Les exports, quand une variable du thème ne se résout pas** (environnement de test sans feuille de style), prennent la valeur du thème clair écrite dans `export.ts`. Le fichier ne contient jamais « var( ».
12. **Le fil d'Ariane** vient du plan (`filAriane.json`), comme au lot R1 : aucun motif dans `DynamicBreadcrumb.tsx` (`server/fil-ariane.test.ts` l'interdit).
13. **Les noms dans la figure.** Au plus douze par couronne, s'il y a la place (une couronne de moins de 30 px d'épaisseur n'en porte pas), à moins de 0,35 radian de leur marque. Les autres sont au survol et dans la liste. La figure écrit cette règle en pied.

## Ce qui n'a pas pu être vérifié

- **La vraie base.** Rien n'y a été lancé (règle 1). Les chiffres attendus du brief ne sont pas recomptés ici ; les requêtes de la fin du rapport le font, sur une copie. Les quatre fiches de contrôle (3030020, 150008, 30014, 330002) n'existent pas dans la base de test.
- **TiDB.** Les requêtes nouvelles n'y ont pas tourné. Elles n'emploient que des `SELECT` simples, des jointures et `IN (?)`, sans collation ni `LIMIT ?` (`sqlInt`, `server/sql-limit-placeholder.test.ts`). À rejouer sur la copie TiDB.
- **L'image Docker** n'a pas été construite ici. Le workflow « Image Docker » la construit à la poussée.
- **L'œil de Ted.** Le garde-fou vérifie le DOM à 1 280 px. Il ne juge pas :
  - la lisibilité de la figure (densité, recouvrement des noms) sur les quatre fiches de contrôle ;
  - le rendu sur un téléphone ;
  - le thème sombre ;
  - la planche ouverte dans un éditeur de dessin.
- **Le contenu des notes de Ted** : les énoncés vus dans les couronnes sont synthétiques.

## Ce qui reste ouvert, relevé hors périmètre (non corrigé)

- **Les lots suivants** (brief) : la partition (E1), le passage (E3), la synopse (E4), la frise et la vignette dans les listes (lots R2, R3, R5, R6). La vignette est produite et rendue par le garde-fou, mais n'est posée dans aucune liste.
- **Le registre d'un article** (produits de pyrolyse, huile distillée, extrait, résine) : aucune colonne ne le porte. C'est une décision de données à prendre avant la partition.
- **Le portrait des molécules et des recettes** : leurs échelles ne se rangent pas de la même façon. Les branches de la vue qui les relient sont écartées, avec cette raison (`ECARTEES`).
- **Les doublons de l'oliban**, que le portrait rendra visibles (bloc 14 des requêtes) :
  - les deux matières d'oliban sont rattachées à deux espèces : 30014 → 3030015 « Boswellia carterii » (Q5732578), et 150008 → 3030020 *Boswellia sacra* ;
  - 3030015 et 2010373 « Boswellia carteri » (Q50829154) sont deux fiches pour un même nom ;
  - *sacra* et *carteri* (2010373) portent les mêmes 34 associations de la notice 1112686.
- **Les 16 plantes visibles sans aucune relation** : leur portrait est entièrement hachuré. C'est voulu (brief).
- **Quatorze tables « à examiner »** (`HORS_CONVENTION_V1`), qui désignent une plante sans être dans la convention : `botanical_states`, `europeana_bookmarks`, `extended_supplier_materials`, `genomic_plant_links`, `ghost_variety_plant_links`, `lost_varieties`, `material_sources`, `perfumum_plant_molecules`, `plant_analyses`, `plant_extractions`, `sustainable_alternatives`, `terp_profile_plants`, `terroir_specialties`, `variety_images`. Plusieurs sont des candidates à une couronne (`genomic_plant_links` en moléculaire, `plant_extractions` en matière), d'autres des doublons probables (`perfumum_plant_molecules`, `material_sources`). À trancher dans un lot de données ; la convention passera alors en version 2.
- **Index** : voir la section EXPLAIN (cinq `plant_id` sans index, le `OR` de `plante_rattachements`, les deux couches calculées lues en entier).
- **Le poids de la fiche la plus lourde** : 647 Ko sur la base à l'échelle, le double de l'estimation du brief (section « Poids »).
- **Le limiteur de débit du garde-fou** (point du lot R1) : la marge a encore diminué.

## Requêtes à rejouer sur une copie de la vraie base

Lecture seule. À lancer avec une connexion en `utf8mb4` (`SET NAMES utf8mb4;` en tête). Elles ont tourné sans erreur sur la base de test et sur la base à l'échelle (MySQL 8), sur des données synthétiques.

Ce que chaque bloc recompte, et la valeur attendue d'après le brief :

| Bloc | Attendu (copie du 20.12) |
|---|---|
| 1 | 3 876 plantes, dont 2 856 masquées ; 1 020 visibles |
| 2 | 2 872 plantes sans aucune relation, dont 2 856 masquées : 16 visibles entièrement hachurées |
| 3 | lignes B : 922 plantes, médiane 25, 90e centile 112, au plus 919 (330002) |
| 4 | 42 133 lignes B, dont 31 211 LOTUS, 3 082 sans source, 7 840 autres ; 3 452 parts renseignées |
| 5 | lignes L : 573 plantes ; au plus 957 lignes, 546 molécules, 146 articles (660902) |
| 6 | `gene_terpene_links` : 24 lignes, une plante |
| 7 | `raw_materials` : 575 lignes, 104 plantes, au plus 11 ; rattachements 311 (188 `matiere_de`, 123 `variete_de`), au plus 57 reçus (330002) ; chimiotypes 28 (7 plantes) ; variations 23 (9 plantes) |
| 8 | recettes par une matière : 45 lignes, 27 recettes, 17 plantes ; parfums 58 (15 plantes) ; cigarillos 127 (10 plantes) ; parcours 23 (21 plantes) ; échantillons 17 (12 plantes) |
| 9 | expériences 26 (9 plantes) ; descripteurs 11 (10 plantes) ; 1 032 molécules décrites dans Pyrfume ; 499 profils en prose |
| 10 | `plant_terroirs` 1 559 (450 plantes, au plus 16) ; 93 terroirs, dont 35 sans coordonnées ; zones 13 (12 plantes) ; marqueurs 14 (4 plantes, au plus 5) ; récits 33 (29 plantes) ; GBIF 464 ; origine 441 ; 70 traditions |
| 11 | liens « traite de » d'une plante : 269 (68 plantes, au plus 21), plus les H du lot N4b ; 5 399 articles par la méthode A, tous datés |
| 12 | énoncés : 288 sur 328 avec une échelle (Moléculaire 104, Matière 75, Espace 38, Corps 38, Objet 33) ; 40 sans |
| 13 | les quatre fiches de contrôle (table du brief, colonne par colonne) |
| 14 | hors périmètre : les doublons de l'oliban |

Notes sur les définitions :
- **Bloc 2** : une plante « reliée » apparaît dans au moins une table de la convention, ou porte des pays GBIF. Le profil en prose n'est pas une relation (c'est un voile). Si le brief comptait autrement, l'écart se lira ici.
- **Blocs 3 et 5** : sur toutes les plantes, masquées comprises. Pour les seules plantes visibles, ajouter `AND plant_id NOT IN (SELECT plant_id FROM plantes_masquees)`.
- **Bloc 13, « temoins_l »** : les articles distincts des lignes L de la fiche. Les témoins du portrait comptent en plus les articles qui « traitent de » la fiche.

```sql
SET NAMES utf8mb4;
-- 1. Les plantes : toutes, masquées, visibles.
SELECT COUNT(*) AS plantes,
       SUM(id IN (SELECT plant_id FROM plantes_masquees)) AS masquees,
       SUM(id NOT IN (SELECT plant_id FROM plantes_masquees)) AS visibles
  FROM plants;
-- 2. Les plantes sans aucune relation dans aucune couronne (portrait entièrement hachuré), dont masquées.
WITH reliees AS (
  SELECT plant_id AS id FROM plant_molecules
  UNION SELECT entite_id FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé')
  UNION SELECT plant_id FROM gene_terpene_links
  UNION SELECT plant_id FROM raw_materials WHERE plant_id IS NOT NULL
  UNION SELECT plant_id FROM plante_rattachements UNION SELECT espece_id FROM plante_rattachements
  UNION SELECT plant_id FROM chemotypes UNION SELECT plant_id FROM seasonal_variations
  UNION SELECT plant_id FROM plant_perfumes UNION SELECT plant_id FROM cigarillo_recipe_ingredients
  UNION SELECT plant_id FROM journey_items UNION SELECT plant_id FROM sample_images
  UNION SELECT plant_id FROM olfactive_experiences UNION SELECT plant_id FROM descriptor_plant_links
  UNION SELECT plant_id FROM plant_terroirs UNION SELECT plant_id FROM plant_geographic_zones
  UNION SELECT plant_id FROM civilizational_markers
  UNION SELECT entity_id FROM story_elements WHERE entity_type = 'plant'
  UNION SELECT entity_id FROM bibliography_entity_links WHERE entity_type = 'plant'
  UNION SELECT id FROM plants WHERE gbif_countries IS NOT NULL AND JSON_LENGTH(gbif_countries) > 0
)
SELECT COUNT(*) AS sans_relation, SUM(p.id IN (SELECT plant_id FROM plantes_masquees)) AS dont_masquees,
       SUM(p.id NOT IN (SELECT plant_id FROM plantes_masquees)) AS visibles_hachurees
  FROM plants p WHERE p.id NOT IN (SELECT id FROM reliees WHERE id IS NOT NULL);
-- 3. Moléculaire, lignes B : plantes, médiane, 90e centile, maximum (et sa plante).
WITH c AS (SELECT plant_id, COUNT(*) AS n FROM plant_molecules GROUP BY plant_id),
     r AS (SELECT plant_id, n, ROW_NUMBER() OVER (ORDER BY n) AS rn, COUNT(*) OVER () AS tot FROM c)
SELECT MAX(tot) AS plantes, MAX(CASE WHEN rn = CEIL(tot * 0.5) THEN n END) AS mediane,
       MAX(CASE WHEN rn = CEIL(tot * 0.9) THEN n END) AS p90, MAX(n) AS maximum,
       (SELECT plant_id FROM c ORDER BY n DESC, plant_id LIMIT 1) AS plante_du_maximum
  FROM r;
-- 3 bis. Les groupes moléculaires de plus de 1 000 marques (molécules distinctes, B ou L), s'il y en a.
SELECT plant_id, COUNT(DISTINCT molecule_id) AS molecules FROM (
  SELECT plant_id, molecule_id FROM plant_molecules
  UNION SELECT entite_id, entite_id2 FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé')
) x GROUP BY plant_id HAVING COUNT(DISTINCT molecule_id) > 1000;
-- 4. Moléculaire, lignes B par source : toutes, LOTUS, sans source, autres ; parts renseignées.
SELECT COUNT(*) AS lignes_b,
       SUM(source LIKE 'LOTUS%') AS lotus,
       SUM(source IS NULL OR TRIM(source) = '') AS sans_source,
       SUM(source IS NOT NULL AND TRIM(source) <> '' AND source NOT LIKE 'LOTUS%') AS autres,
       SUM(percentage_typical IS NOT NULL OR percentage IS NOT NULL) AS parts_renseignees
  FROM plant_molecules;
-- 5. Moléculaire, lignes L : plantes ; au plus, lignes, molécules et articles d'une plante.
WITH l AS (SELECT entite_id AS plant_id, COUNT(*) AS lignes, COUNT(DISTINCT entite_id2) AS molecules, COUNT(DISTINCT bibliography_entry_id) AS articles
             FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé') GROUP BY entite_id)
SELECT COUNT(*) AS plantes, MAX(lignes) AS max_lignes, MAX(molecules) AS max_molecules, MAX(articles) AS max_articles,
       (SELECT plant_id FROM l ORDER BY lignes DESC, plant_id LIMIT 1) AS plante_du_maximum
  FROM l;
-- 6. Gènes → terpènes.
SELECT COUNT(*) AS lignes, COUNT(DISTINCT plant_id) AS plantes FROM gene_terpene_links;
-- 7. Matière : matières premières, rattachements, chimiotypes, variations saisonnières.
SELECT 'raw_materials' AS t, COUNT(*) AS lignes, COUNT(DISTINCT plant_id) AS plantes,
       (SELECT MAX(n) FROM (SELECT COUNT(*) AS n FROM raw_materials WHERE plant_id IS NOT NULL GROUP BY plant_id) x) AS au_plus
  FROM raw_materials WHERE plant_id IS NOT NULL
UNION ALL SELECT CONCAT('plante_rattachements ', type), COUNT(*), COUNT(DISTINCT plant_id), NULL FROM plante_rattachements GROUP BY type
UNION ALL SELECT 'rattachements reçus, au plus', NULL, NULL, MAX(n) FROM (SELECT COUNT(*) AS n FROM plante_rattachements GROUP BY espece_id) x
UNION ALL SELECT 'chemotypes', COUNT(*), COUNT(DISTINCT plant_id), NULL FROM chemotypes
UNION ALL SELECT 'seasonal_variations', COUNT(*), COUNT(DISTINCT plant_id), NULL FROM seasonal_variations;
-- 8. Objet : recettes par une matière, parfums, cigarillos, parcours, échantillons.
SELECT 'recettes par une matière' AS t, COUNT(*) AS lignes, COUNT(DISTINCT rrm.recette_id) AS recettes, COUNT(DISTINCT rm.plant_id) AS plantes
  FROM recette_raw_materials rrm JOIN raw_materials rm ON rm.id = rrm.raw_material_id WHERE rm.plant_id IS NOT NULL
UNION ALL SELECT 'plant_perfumes', COUNT(*), NULL, COUNT(DISTINCT plant_id) FROM plant_perfumes
UNION ALL SELECT 'cigarillo_recipe_ingredients', COUNT(*), COUNT(DISTINCT recipe_id), COUNT(DISTINCT plant_id) FROM cigarillo_recipe_ingredients WHERE plant_id IS NOT NULL
UNION ALL SELECT 'journey_items', COUNT(*), COUNT(DISTINCT journey_id), COUNT(DISTINCT plant_id) FROM journey_items WHERE plant_id IS NOT NULL
UNION ALL SELECT 'sample_images', COUNT(*), NULL, COUNT(DISTINCT plant_id) FROM sample_images WHERE plant_id IS NOT NULL;
-- 9. Corps : expériences, descripteurs, molécules décrites dans Pyrfume (parmi celles des plantes), profils en prose.
SELECT 'olfactive_experiences' AS t, COUNT(*) AS lignes, COUNT(DISTINCT plant_id) AS plantes FROM olfactive_experiences
UNION ALL SELECT 'descriptor_plant_links', COUNT(*), COUNT(DISTINCT plant_id) FROM descriptor_plant_links
UNION ALL SELECT 'molécules des plantes décrites dans Pyrfume', COUNT(DISTINCT pm.molecule_id), NULL
  FROM plant_molecules pm WHERE pm.molecule_id IN (SELECT molecule_id FROM pyrfume_olfactory_descriptors)
UNION ALL SELECT 'olfactive_signature non vide', COUNT(*), NULL FROM plants WHERE olfactive_signature IS NOT NULL AND TRIM(olfactive_signature) <> '';
-- 10. Espace : terroirs, zones, marqueurs, fils narratifs, pays GBIF, origine, traditions.
SELECT 'plant_terroirs' AS t, COUNT(*) AS lignes, COUNT(DISTINCT plant_id) AS plantes,
       (SELECT MAX(n) FROM (SELECT COUNT(*) AS n FROM plant_terroirs GROUP BY plant_id) x) AS au_plus FROM plant_terroirs
UNION ALL SELECT 'terroirs, dont sans coordonnées', COUNT(*), SUM(latitude IS NULL OR longitude IS NULL), NULL FROM terroirs
UNION ALL SELECT 'plant_geographic_zones', COUNT(*), COUNT(DISTINCT plant_id), NULL FROM plant_geographic_zones
UNION ALL SELECT 'civilizational_markers', COUNT(*), COUNT(DISTINCT plant_id), (SELECT MAX(n) FROM (SELECT COUNT(*) AS n FROM civilizational_markers GROUP BY plant_id) x) FROM civilizational_markers
UNION ALL SELECT 'story_elements (plante)', COUNT(*), COUNT(DISTINCT entity_id), NULL FROM story_elements WHERE entity_type = 'plant'
UNION ALL SELECT 'gbif_countries non vide', COUNT(*), NULL, NULL FROM plants WHERE gbif_countries IS NOT NULL AND JSON_LENGTH(gbif_countries) > 0
UNION ALL SELECT 'origin non vide', COUNT(*), NULL, NULL FROM plants WHERE origin IS NOT NULL AND TRIM(origin) <> ''
UNION ALL SELECT 'traditions_olfactives', COUNT(*), NULL, NULL FROM traditions_olfactives;
-- 11. Témoins : liens « traite de » d'une plante, par provenance ; articles qui attestent par la méthode A, datés ou non.
SELECT provenance, COUNT(*) AS liens, COUNT(DISTINCT entity_id) AS plantes,
       (SELECT MAX(n) FROM (SELECT COUNT(*) AS n FROM bibliography_entity_links WHERE entity_type = 'plant' GROUP BY entity_id) x) AS au_plus_par_plante
  FROM bibliography_entity_links WHERE entity_type = 'plant' GROUP BY provenance;
SELECT COUNT(DISTINCT l.bibliography_entry_id) AS articles_methode_a,
       COUNT(DISTINCT CASE WHEN b.year IS NULL THEN l.bibliography_entry_id END) AS sans_annee
  FROM litterature_liens l JOIN bibliography_entries b ON b.id = l.bibliography_entry_id
 WHERE l.entite_type = 'couple' AND l.methode = 'A' AND l.statut IN ('automatique', 'validé');
-- 12. Énoncés (administration) : échelle renseignée, par échelle.
SELECT COALESCE(NULLIF(TRIM(echelle), ''), '(sans échelle)') AS echelle, COUNT(*) AS enonces FROM enonces GROUP BY 1 ORDER BY 2 DESC;
-- 13. Les quatre fiches de contrôle, couronne par couronne.
SELECT p.id, p.name,
  (SELECT COUNT(*) FROM plant_molecules WHERE plant_id = p.id) AS b,
  (SELECT COUNT(*) FROM plant_molecules WHERE plant_id = p.id AND source LIKE 'LOTUS%') AS b_lotus,
  (SELECT COUNT(*) FROM litterature_liens WHERE entite_type = 'couple' AND entite_id = p.id AND statut IN ('automatique', 'validé')) AS l,
  (SELECT COUNT(DISTINCT bibliography_entry_id) FROM litterature_liens WHERE entite_type = 'couple' AND entite_id = p.id AND statut IN ('automatique', 'validé')) AS temoins_l,
  (SELECT COUNT(DISTINCT pm.molecule_id) FROM plant_molecules pm WHERE pm.plant_id = p.id AND pm.molecule_id IN (SELECT molecule_id FROM pyrfume_olfactory_descriptors)) AS decrites,
  (SELECT COUNT(*) FROM raw_materials WHERE plant_id = p.id) AS matieres,
  (SELECT COUNT(*) FROM plante_rattachements WHERE plant_id = p.id) AS ratt_sortants,
  (SELECT COUNT(*) FROM plante_rattachements WHERE espece_id = p.id) AS ratt_entrants,
  (SELECT COUNT(*) FROM chemotypes WHERE plant_id = p.id) AS chimiotypes,
  (SELECT COUNT(DISTINCT rrm.recette_id) FROM recette_raw_materials rrm JOIN raw_materials rm ON rm.id = rrm.raw_material_id WHERE rm.plant_id = p.id) AS recettes,
  (SELECT COUNT(*) FROM journey_items WHERE plant_id = p.id) AS parcours,
  (SELECT COUNT(*) FROM olfactive_experiences WHERE plant_id = p.id) AS experiences,
  (SELECT COUNT(*) FROM bibliography_entity_links WHERE entity_type = 'plant' AND entity_id = p.id) AS traite_de,
  (SELECT COUNT(*) FROM plant_terroirs WHERE plant_id = p.id) AS terroirs,
  (SELECT COUNT(*) FROM plant_geographic_zones WHERE plant_id = p.id) AS zones,
  (SELECT COUNT(*) FROM civilizational_markers WHERE plant_id = p.id) AS marqueurs,
  (SELECT COUNT(*) FROM story_elements WHERE entity_type = 'plant' AND entity_id = p.id) AS recits
  FROM plants p WHERE p.id IN (3030020, 150008, 30014, 330002) ORDER BY p.id;
-- 14. Hors périmètre : les doublons de l'oliban que le portrait rend visibles.
SELECT r.plant_id, a.name, r.type, r.espece_id, e.name AS espece, e.latin_name, e.wikidata_qid
  FROM plante_rattachements r JOIN plants a ON a.id = r.plant_id JOIN plants e ON e.id = r.espece_id
 WHERE r.plant_id IN (30014, 150008);
SELECT id, name, latin_name, wikidata_qid FROM plants WHERE latin_name LIKE 'Boswellia car%' OR latin_name LIKE 'Boswellia sacra%';
```

Valeurs attendues du bloc 13 (brief) :

| Fiche | Attendu |
|---|---|
| 3030020 *Boswellia sacra* | 128 B, 156 L (22 témoins), 36 décrites, 1 rattachement entrant (150008) ; objet, corps et espace hachurés |
| 150008 Oliban (Encens) | 141 B (127 LOTUS), 0 L, 10 matières, 1 rattachement sortant, 4 recettes par ses matières, 1 parcours, 3 « traite de », 2 terroirs (Bosaso ; Oman, sans coordonnées), 5 marqueurs, 1 fil narratif, 38 décrites ; administration : 3 énoncés, aucun avec échelle |
| 30014 Encens / Oliban | 10 B, 3 matières, rattachée à 3030015, 1 recette, 4 témoins, 3 expériences, 3 terroirs, 1 zone, 1 marqueur, 2 éléments de récit |
| 330002 Tabac cultivé | 919 B, 656 L (136 témoins, au plus 75 molécules par témoin), 4 chimiotypes, 11 matières, 57 variétés rattachées, 4 recettes, 2 « traite de », 299 décrites, 4 terroirs, 1 élément de récit ; administration : 5 énoncés (4 ponts acceptés, 1 candidat), aucun avec échelle |

## Après la fusion : vérifications à l'écran (Ted)

Aucune migration, aucun script.

1. **Les quatre fiches de contrôle**, une par une : `/plantes/3030020`, `/plantes/150008`, `/plantes/30014`, `/plantes/330002`.
   - Le portrait est la première section, au-dessus des onglets, qui n'ont pas changé.
   - Les comptes des couronnes suivent le tableau ci-dessus.
   - Sur 3030020, les couronnes objet, corps et espace sont hachurées, avec leur phrase.
   - Sur 330002, la couronne moléculaire est dense : les marques tiennent, ou se fondent en « et N autres », cliquable.
2. **Sur 150008**, ouvrir la liste des témoins sous la frise et « exclure du calcul » un article. Les comptes changent, et « après retrait » dit ce qui reste aux molécules touchées (« même provenance que les lignes lues… » pour une ligne LOTUS). « Réafficher » : « empreinte identique ».
3. **Un clic sur une molécule** ouvre « Pourquoi ce lien ? », un clic sur un terroir ouvre « D'où vient-elle ? ». Échap ferme.
4. **Un export de chaque**. « SVG » : ouvrir la planche dans le navigateur ou un éditeur (titre, date, légende, annexe des lignes). « JSON » : le fichier se lit.
5. **`/lire-une-figure`**. Fil d'Ariane Accueil › Projet et sources › Lire une figure ; les traits, les échelles, la convention, l'exemple.
6. **Connecté en administrateur**, sur 330002 : les énoncés sont listés « au bord » (aucun n'a d'échelle). Sur une fiche dont un énoncé a une échelle, il apparaît dans sa couronne, en trait plein de la couleur d'action, et ouvre sa carte.
7. **Déconnecté**, une plante masquée répond 404, sans portrait.
8. **Sur un téléphone et en thème sombre**, un coup d'œil : la figure suit la largeur, les teintes suivent le thème.
