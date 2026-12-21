# Rapport du lot R1 — les pages qui se déplient : la page d'un article, « pourquoi ce lien ? », la carte d'un énoncé, ce que les articles apportent (21.12)

Branche `claude/magical-galileo-q4h7yt`, partie de `main` (`1e23ad6`, lots N4a à N4e fusionnés) le 21.12.2026. Pull request en brouillon #38, « Lot R1 — pages qui se déplient ».

**Aucune migration, aucune écriture dans la base.** Le lot ne fait que lire : les tables existantes et la vue `relations`. Aucun script dans `deploy/`. Ted n'a rien à jouer sur TiDB : relecture, fusion, déploiement, puis les vérifications à l'écran (fin du rapport).

**Rien n'a été lancé sur la vraie base.** Les tests ont tourné sur la base de test locale (MySQL 8, conteneur), avec des données synthétiques aux noms inventés. Rien des notes de Ted n'entre dans le dépôt, le rapport ou les tests. Les chiffres « attendus » sont ceux du brief (copie du 20.12) : ce rapport ne les a pas mesurés. Les requêtes qui les recomptent sont à la fin.

## En bref

- **« Pourquoi ce lien ? »** (partie 1).
  - Une procédure publique, `relations.pourquoi`, rend toutes les lignes de la vue qui relient deux objets, dans les deux sens.
  - Chaque ligne porte sa provenance, sa preuve (l'article, avec son adresse `/articles/:id`), son origine (table et ligne) et des détails lus dans la ligne d'origine par liste blanche, selon le public.
  - Le volet (`PourquoiCeLien.tsx`, un `Sheet`) s'ouvre par un bouton « pourquoi ? » sur chaque ligne de « Liens et provenance » et sur chaque couple de la page d'un article.
- **La carte d'un énoncé** (partie 2, administration seulement).
  - `sourcesTed.enonces.carte` rend l'énoncé, ses appuis, ses ponts et ses voisins calculés (D).
  - La carte (`CarteEnonce.tsx`) les montre. « comparer » met deux énoncés en regard, champ à champ, avec « ≠ » sur ce qui diffère.
- **La page d'un article** (partie 3).
  - `/articles/:id` montre la fiche, « Ce qu'il apporte », la composition rapportée groupée par plante, les axes, les autres articles qui rapportent les mêmes couples (calculés, D) et « Liens et provenance ».
  - Pour l'administration, elle ajoute l'atelier : article → documents → énoncés → fiches du site, et « Ce qui reste à relier ».
  - Une ligne au plan du site (492 lignes).
  - Les titres de l'onglet « Littérature », de `/bibliographie` et de la fiche d'administration y mènent.
- **Ce que les articles apportent** (partie 4).
  - Une première partie dans l'onglet « Littérature » des fiches plante et molécule : les articles qui rapportent, puis ceux qui en traitent, puis « Hérités, à vérifier ».
  - Pour l'administration, le bloc « Par les notes de Ted (administration) » vient en tête.
- **Qui voit quoi** : la table du brief est tenue.
  - Un visiteur ne reçoit ni lien P, ni lien N, ni type réservé, ni plante masquée, ni fiche masquée. Une fiche ou une plante masquée répond NOT_FOUND.
  - Les tables réservées ne sont lues que pour l'administration.
  - Un lien P ou D n'est jamais présenté comme établi. Rien de calculé n'est enregistré.
- **Rien ne disparaît.** Les trois parties de l'onglet « Littérature », la section « Liens et provenance », les onglets « Publications » et « Références bibliographiques liées » restent tels quels. On ajoute seulement des boutons et des liens.

## Commit par commit

Chaque partie a été commitée en deux temps (règle 9) : d'abord ses tests, qui échouaient (fonctions et procédures absentes), puis le code qui les fait passer. La branche n'a été poussée qu'une fois, à la fin : l'ordre des commits garde la règle, mais la CI n'a pas vu les tests échouer seuls.

### `b177956` — tests d'abord, « pourquoi ce lien ? »

- `server/pourquoi-ce-lien.test.ts` (sans base) :
  - la liste blanche par table et par public (une table réservée ne rend rien à un visiteur) ;
  - la coupe des textes (300 caractères, une phrase de 320 au plus pour un extrait) ;
  - l'ordre (sigle le plus fort, puis la preuve la plus récente) ;
  - le regroupement par sigle et les sigles présents.
- `server/lot-r1-base.test.ts` (avec base, ajouté à `DB_DEPENDENT_TESTS`) : la fixture synthétique du brief.
  - Trois plantes, dont une masquée. Cinq molécules.
  - Quatre fiches, dont une masquée (créée par l'import, pas publiée), et 59 fiches inventées.
  - Un couple rapporté par 59 fiches : 60 lignes, avec la ligne de `plant_molecules`.
  - Des liens `bibliography_entity_links` B et H, une citation, un lien d'axe.
  - Trois énoncés, un document, des rapprochements « Acceptée », « Candidate », « Rejetée ».
  - Tous les noms portent un jeton inventé.
- `relations-presentation` et `relations-voisins` : l'adresse d'un article.
- **Résultat avant le correctif** : les nouveaux tests échouent (module `shared/pourquoi` et procédure absents).

### `39f6dbe` — « pourquoi ce lien ? », la procédure et le volet

- `shared/pourquoi.ts` porte la liste blanche du brief, table par table (`DETAILS_PAR_TABLE`, champs « pour tous » et « administration seulement »), la coupe, l'ordre et le regroupement.
- `server/db/pourquoiCeLien.ts` lit la vue (les deux sens) et le compte total.
  - Il lit les preuves (titre, année, revue, DOI).
  - Il lit ensuite les détails dans chaque table d'origine, colonnes de la liste blanche seulement, par paramètres liés.
  - Hors administration, il ne lit jamais une table réservée.
- `relations.pourquoi` (public) : entrée `{ a, b, offset, limit }`, 50 par défaut, 100 au plus.
  - Pour un visiteur, il répond NOT_FOUND si l'un des deux côtés est d'un type réservé, une plante masquée ou une fiche masquée.
  - Il écarte P et N.
  - `relations.voisins` d'un article répond NOT_FOUND pour une fiche masquée (visiteur).
- `shared/relations.ts` : `adresseDe("article", id)` rend `/articles/<id>`, et quatre libellés « … dont il traite » (plantes, molécules, recettes, matières premières).
- Le client.
  - `client/src/lib/voletsDesLiens.ts` : un seul état pour les volets de tout le site, d'où « un volet à la fois ».
  - `VoletsDesLiens.tsx` : l'hôte, monté une fois dans `App.tsx`.
  - `PourquoiCeLien.tsx` : `BoutonPourquoi`, `VoletPourquoi`.
  - `LiensEtProvenance.tsx` : un bouton « pourquoi ? » sur chaque ligne.
- Le volet.
  - En tête : « Ouvert depuis <fiche> : <groupe> → <objet lié> ».
  - Puis les lignes groupées par sigle (`SigleProvenance avecStatut`), chacune avec sa preuve, ses détails et son origine en petit.
  - « Afficher la suite » au-delà de 50 lignes. En pied, la légende des seuls sigles présents.
  - Échap ferme le volet et le focus revient au bouton. Pleine largeur sur un téléphone.

### `25485d3` — tests d'abord, la carte d'un énoncé

- `server/carte-enonce.test.ts` (sans base) : la normalisation du sujet (minuscules, espaces réduits, bords retirés), le sigle d'un pont, l'adresse d'une cible, la comparaison champ à champ (« ≠ »).
- `lot-r1-base` reçoit les cas suivants :
  - un visiteur refusé ;
  - toutes les colonnes sauf `import_id` ;
  - le sujet et l'objet reliés ;
  - les appuis ;
  - les ponts V, P et « rejeté » sans lien ;
  - les voisins (même sujet écrit, même objet relié) ;
  - un énoncé inconnu, qui répond NOT_FOUND.

### `1988beb` — la carte d'un énoncé (administration)

- `shared/enonces.ts` : `normaliserSujet`, `siglePont` (« Acceptée » V, « Candidate » P, « Rejetée » sans sigle), `adresseDeCible` (Taxon, Molécule, Entrée ; les autres cibles n'ont pas de page publique), `CHAMPS_DE_LA_CARTE`, `comparerCartes`.
- `server/sources/carteEnonce.ts` et `sourcesTed.enonces.carte` (`adminProcedure`).
  - L'énoncé (toutes les colonnes sauf `import_id`), ses articles, ses documents (adresse `/admin/sources/documents?id=…`) et ses ponts.
  - Ses voisins, 20 au plus par sorte, affirmation coupée à 300 caractères.
- `CarteEnonce.tsx` : la carte, dans l'ordre du brief.
  - L'affirmation.
  - Sujet, prédicat et objet, liés à leur fiche quand ils sont reliés.
  - Statut, preuve, confiance, date, puis les champs non vides.
  - Les appuis, les ponts, puis les voisins marqués « calculé (D) », avec « comparer ».
  - La comparaison se fait côté client, à partir des deux cartes : deux colonnes, signe « ≠ » sur chaque ligne qui diffère, pas seulement une couleur.
- Elle s'ouvre depuis trois endroits :
  - le groupe « Énoncés des notes de Ted » de « Liens et provenance » (le nom devient un bouton) ;
  - le volet (« Voir la carte de l'énoncé », pour une ligne dont l'autre objet est un énoncé) ;
  - l'atelier de la page d'un article (commit suivant).

### `3dbba12` — tests d'abord, la page d'un article

- `server/article-page.test.ts` (sans base) :
  - le regroupement des couples par plante ;
  - les pages de la composition ;
  - le rang des autres articles ;
  - la coupe du titre du fil (60 caractères) ;
  - l'adresse http(s) seulement ;
  - lu dans le code : la ligne du plan, l'entrée de `filAriane.json`, la route et les liens des trois pages.
- `lot-r1-base` reçoit les cas suivants :
  - les métadonnées, le résumé et l'extrait sous licence libre ;
  - « Ce qu'il apporte » ;
  - la composition par pages ;
  - les axes ;
  - les autres articles (D, 10 au plus, fiches masquées écartées) ;
  - une fiche sans lien ;
  - la fiche masquée (NOT_FOUND pour un visiteur, marquée pour l'administration) ;
  - `sourcesTed.entrees.passage` ;
  - le poids (moins de 2 Mo).

### `7adc50e` — la page d'un article (`/articles/:id`)

- `docs/plan-du-site.tsv` : une ligne `/articles/:id`, rubrique « Projet et sources », sort « hors-menu », titre « Fiche article », niveau « approfondissement », remarque « lot R1 (21.12) ».
  - `pnpm fil-ariane` refait `client/src/config/filAriane.json`.
  - `pnpm rubriques` et `pnpm redirections` : à jour, rien à changer.
  - `server/plan-du-site.test.ts` compte 492 lignes.
- `shared/articles.ts`, `server/db/pageArticle.ts` et `articles.page` (public).
  - NOT_FOUND si la fiche n'existe pas, ou si elle est masquée et que l'appel vient d'un visiteur.
  - La fiche : adresse http ou https seulement. Résumé et extrait seulement sous licence libre, lus sur un lien de `litterature_liens` de la fiche (règle du lot L3).
  - Pour l'administration : « masquée » et le lien `/admin/sources/entrees/:id`.
  - « Ce qu'il apporte » : couples, plantes, fiches dont il traite par type et par sigle, axes, citations.
  - La composition : couples de la fiche groupés par plante, avec ancre `#plante-<id>`. Les groupes sont rangés par nombre de couples, puis par nom (`comparerNaturel`). L, ou V si validé. 500 couples par page, puis « Afficher la suite ».
  - Les axes, avec leur adresse `/axes-recherche/<code>`.
  - « Autres articles qui rapportent les mêmes couples », calculé (D), 10 au plus : « calculé : N couples en commun ».
- `client/src/pages/ArticlePage.tsx`.
  - Sous `WithLayout` : un en-tête, un pied de page, un fil d'Ariane (Accueil › Projet et sources › Bibliographie › titre coupé à 60 caractères), comme la fiche plante.
  - `LiensEtProvenance type="article"` ; « Le site ne relie encore cette fiche à rien. » pour une fiche sans lien.
  - Un bouton « pourquoi ? » par couple.
- L'atelier (administration).
  - `server/sources/passageArticle.ts` et `sourcesTed.entrees.passage` (`adminProcedure`), appelée seulement si la session est administrateur.
  - Les documents qui analysent la fiche.
  - Les énoncés qui s'appuient sur elle, directement ou par un document, avec le chemin par lequel chacun est venu et ses ponts (V ou P, cible et adresse).
  - « Ce qui reste à relier » : les énoncés sans pont accepté.
  - Quatre colonnes sur un écran large (`lg`), une liste sur un écran étroit, sans traits. Un énoncé ouvre sa carte. Lien « Modifier ou publier la fiche ».
- Les liens vers la page.
  - **Onglet « Littérature »** : le titre de chaque référence mène à `/articles/:id`. Le lien DOI reste. Sans DOI mais avec une adresse, un lien « Source » est ajouté, pour ne pas perdre l'adresse que portait le titre.
  - **`/bibliographie`** : `bibliography.list` liste bien des fiches de `bibliography_entries` par leur id. Le titre de chaque fiche y mène, à trois endroits (la carte d'une référence, l'aperçu par domaine, l'aperçu par année).
  - **`SourcesEntree`** : « Voir la page publique ».

### `8c5101f` — tests d'abord, ce que les articles apportent

- `server/apports-articles.test.ts` (sans base) :
  - le bloc d'un article : « apporte », puis « traite » pour V ou B, puis « hérité » pour H ; rien pour P ou D ;
  - le rang : nombre décroissant, puis année ;
  - 12 noms au plus, puis « et N autres » ;
  - l'adresse de la suite (`/articles/<id>#plante-<id>` sur une fiche plante) ;
  - trois auteurs au plus ;
  - la place de la partie dans l'onglet (pas sur un axe).
- `lot-r1-base` reçoit les cas suivants :
  - une plante : les trois blocs, ni P ni fiche masquée ;
  - une molécule : l'ordre à égalité, une plante masquée ni montrée ni comptée ;
  - 20 par page ;
  - NOT_FOUND pour une plante masquée ;
  - le poids ;
  - `sourcesTed.enonces.parFiche` : V accepté, P candidat, rien pour un rejeté.

### `ba231fe` — ce que les articles apportent (fiches plante et molécule)

- `shared/apports.ts`, `server/litterature/apports.ts` et `litterature.apports` (public), 20 articles par page.
  - « Rapporte » : les couples de méthode A de l'entité, comptés par article. V si un couple est validé, sinon L. Jusqu'à 12 noms avec leur adresse, puis « et N autres » vers la page de l'article.
  - « En traite » : le lien de `bibliography_entity_links`, avec son sigle.
  - Pour un visiteur : aucune fiche masquée, aucune plante masquée montrée ni comptée.
- `server/sources/enoncesParFiche.ts` et `sourcesTed.enonces.parFiche` (`adminProcedure`).
  - Les articles atteints par les énoncés qui portent sur la fiche (rapprochement « Acceptée » V, « Candidate » P, rien pour « Rejetée ») et s'appuient sur l'article.
  - Chaque énoncé porte sa clé, son statut, son échelle, le sigle de son pont, et ouvre sa carte.
- `client/src/components/ApportsDesArticles.tsx`, première partie de l'onglet « Littérature » des fiches plante et molécule (pas des axes).
  - Elle s'ouvre sur la phrase du brief.
  - Le bloc « Par les notes de Ted (administration) » vient en tête, pour l'administration seulement.
  - Les trois parties existantes restent dessous, inchangées.

### `b01502b` — vérifications : procédures d'administration, fiches et plantes masquées

- `server/lot-r1-appels-admin.test.ts` (sans base) couvre les trois `adminProcedure` du lot.
  - Elles refusent un visiteur (UNAUTHORIZED).
  - Elles sont appelées par une page publique ou par l'hôte des volets.
  - Chaque appel du client porte `enabled: admin`, `admin` tiré du rôle de la session : une page publique ne les envoie jamais pour un visiteur.
- `server/fiches-masquees.test.ts` et `server/plantes-masquees.test.ts` appellent aussi les procédures nouvelles sur la fiche ou la plante d'essai : `articles.page`, `litterature.apports`, `relations.pourquoi`, `relations.voisins` d'un article.
  - Elles la rendent avant le masquage, plus après.
  - Un couple de méthode A est ajouté à leur fixture, puis retiré.
- `docs/donnees/tables-lues-par-main.tsv` refait (`pnpm tables-lues`) : les modules du lot lisent des tables existantes.

### `9d9322b` — tests d'abord : garde-fou, liste blanche, hôte des volets muet une fois fermé

- **`server/standalone-garde-fou.test.ts`, bloc « lot R1 »** (Chromium). Fixture : une plante, une molécule, une fiche, un couple B et un couple rapporté (L), deux énoncés au même sujet reliés à la plante.
  - `/articles/<fiche>`, en visiteur : un en-tête, un pied de page, un fil d'Ariane (… Projet et sources › Bibliographie › titre), la composition, pas d'atelier, aucune erreur dans la console.
  - `/plantes/<plante>`, en visiteur : le bouton « Pourquoi ce lien ? » ouvre le volet (deux lignes, B et L). Échap le ferme, et le focus revient au bouton.
  - Un visiteur n'a appelé aucune procédure `sourcesTed.*`.
  - En administrateur, la carte d'un énoncé s'ouvre depuis « Liens et provenance ». « comparer » montre au moins une ligne « ≠ ». Échap ferme.
  - En administrateur, l'atelier de la page de l'article ouvre la carte.
- **`lot-r1-base`** : chaque colonne de la liste blanche du volet existe dans le schéma. Une colonne absente ferait une erreur 500 ; vérifié aussi sur la base à l'échelle.
- **`lot-r1-appels-admin`** : l'hôte des volets, monté une fois dans `App.tsx`, ne demande rien au serveur tant qu'aucun volet n'est ouvert. Ce que l'hôte rend sans condition (`VoletPourquoi`, `CarteEnonce`) n'appelle ni `useAuth()` ni une requête sans `enabled: !!demande`.
- **Résultat avant le correctif** : ce dernier test échoue, parce que `CarteEnonce` appelait `useAuth()` même fermée.

### `31b6168` — fermé, l'hôte des volets ne demande rien au serveur

**Ce que le garde-fou a montré.** Deux passages complets de `pnpm test:standalone`, le second sur une base rechargée et sans autre travail en cours, donnaient 15 échecs (152 puis 153 réussis sur 168), surtout sur des lots que celui-ci ne touche pas :
- lot E, étape 7 : fil d'Ariane, barre du bas, onglets sur téléphone ;
- lot L : le pilote ;
- lot N3d : C9 et C10 ;
- les quatre tests du lot R1.

Lancés seuls (`-t "lot R1|lot N3d"`), les mêmes tests passaient tous, 10 sur 10.

**Cause.** Le limiteur de débit compte 300 requêtes par quart d'heure et par adresse. Les tests qui suivent le balayage des pages viennent tous de la même adresse. La cause n'a pas été lue dans les réponses du serveur. Elle est tirée de trois constats : les tests passent seuls, la sonde compte deux fois plus de requêtes, et le garde-fou complet passe après le correctif.
- `CarteEnonce`, rendue par l'hôte des volets hors des routes, appelait `useAuth()` même fermée.
- `auth.me` partait donc au démarrage, puis l'en-tête de la page, monté plus tard, le relisait parce que la réponse était déjà « périmée » pour React Query.
- Sonde sur le site construit : `/plantes/1` faisait 4 requêtes HTTP, `/molecules` 2.

**Correctif.** La carte lit la session par `auth.me` avec `enabled: !!demande` et `staleTime: Infinity` : rien tant qu'aucune carte n'est demandée, et à l'ouverture la réponse en cache suffit. Après le correctif : 2 et 1 requêtes.

### `50e1f7c` — inventaire des procédures refait

`pnpm inventaire:procedures`, lancé seul sur la base de test, a refait `docs/admin/procedures-publiques.tsv`.
- Six lignes nouvelles : `articles.page`, `litterature.apports` et `relations.pourquoi` (publiques, réponses lues), puis `sourcesTed.enonces.carte`, `sourcesTed.enonces.parFiche` et `sourcesTed.entrees.passage` (administration, réservées).
- `relations.voisins` gagne `/articles/:id`. Rien d'autre ne change.

### Dernier commit — rapport et consignes

Ce rapport et, dans `CLAUDE.md`, une ligne « R1 » au tableau des lots, plus une note « Pages qui se déplient (lot R1) » dans « À savoir avant de modifier ».

## Vérifications

Sur la base de test locale (MySQL 8, conteneur), données synthétiques. À la fin de la branche :

| Vérification | Résultat |
|---|---|
| `pnpm test` | 206 fichiers, 2 547 réussis, 1 ignoré (celui d'avant le lot). Au départ de la branche : 201 fichiers, 2 487 réussis. |
| `pnpm check` | 0 erreur |
| `pnpm build:standalone`, `pnpm build` | construits |
| `server/lot-r1-base.test.ts` (avec base, `DB_DEPENDENT_TESTS`) | 35 sur 35 |
| `pnpm test:integration`, hors garde-fou et garde de l'administration (lancés à part, ci-dessus) | 930 réussis, 179 en échec, 25 ignorés. Sur `main` (`1e23ad6`), même base rechargée, même commande : 895 réussis, les **mêmes** 179 échecs, cas par cas (29 fichiers : des tests qui attendent des données réelles, comme `points123` ou `coverage-goal`, `base-a-l-echelle` sans base à l'échelle, un service externe, et `csv-import`, comme au lot N4). Aucun échec propre à la branche ; les 35 cas de plus sont ceux de `lot-r1-base`. |
| `pnpm test:smoke` | 16 fichiers, 153 sur 153. `champs-sensibles`, `fiches-masquees` et `plantes-masquees` appellent les procédures publiques nouvelles, sur la fiche ou la plante d'essai. |
| `pnpm test:standalone` (Chromium) | 168 sur 168 (163 avant le lot, plus les 5 du bloc R1). Garde de l'administration : 141 pages `/admin` ; sans session, toutes renvoient à la connexion sans recevoir de données ; avec un compte ordinaire, toutes affichent « Accès réservé ». |
| `pnpm test:poids`, base à l'échelle (`POIDS_EXIGER_ECHELLE=1`) | 66 réussis, 1 ignoré : aucune lecture publique au-dessus de 2 Mo, pages de liste sous 500 Ko |
| `server/plan-du-site.test.ts`, `fil-ariane`, `navigationConfig`, `liens-internes`, `liens-rediriges`, `adresses-publiques` | verts (dans `pnpm test`) ; `docs/plan-du-site-ecarts.txt` reste vide |
| `pnpm rubriques --verifier`, `pnpm redirections --verifier` | à jour |
| `acces-reserve`, `lot-r1-appels-admin` | verts : les trois `adminProcedure` refusent un visiteur et ne sont appelées qu'avec `enabled: admin` |
| `pnpm tables-lues`, `pnpm carte-des-references --verifier` | refait ; à jour (aucune table ni colonne nouvelle qui désigne une fiche) |
| `pnpm inventaire:procedures` | refait : six lignes nouvelles, `relations.voisins` gagne `/articles/:id` |
| EXPLAIN | section suivante |

**Deux échecs en cours de route.**

1. **Un premier `pnpm inventaire:procedures`** a été lancé pendant le garde-fou, sur la même base. Il marquait trois procédures sans rapport comme lisant `users`.
   - Cause : l'outil lit le journal général de MySQL (`general_log`), commun à toutes les connexions. Il a compté les requêtes du serveur du garde-fou.
   - Relancé seul, il ne change que les lignes du lot.
2. **Le garde-fou complet échouait avant le commit `31b6168`** (15 tests) : une vraie faute du lot. Les mêmes tests passaient seuls. La cause et le correctif sont décrits au commit `31b6168`.

**Dans l'inventaire, `litterature.apports` et `sourcesTed.enonces.parFiche` sont listées sous `/axes-recherche/:code`.** La lecture du client voit que la fiche d'un axe rend l'onglet « Littérature », mais pas la condition `type !== "axe"` qui écarte la partie nouvelle. À l'exécution, la fiche d'un axe ne les appelle pas.

**Les fichiers de mesure `docs/perf/*.tsv`** (`pnpm mesure:reponses`, `pnpm mesure:pages`) n'ont pas été refaits. Ils ne l'ont pas été depuis le lot P, et `pnpm test:poids` tient la règle des 2 Mo.

## EXPLAIN des requêtes nouvelles

Mesuré sur une base de test **à l'échelle**, à part (`perfumum_echelle_test`, `TEST_DB_ECHELLE=reelle pnpm test:db:load`) :
- le profil du relevé du 18.12 ;
- 113 460 liens de littérature projetés (30 par plante) ;
- 3 000 énoncés, 6 000 rapprochements, 150 documents et leurs liens, ajoutés pour l'occasion (synthétiques ; les tables des notes de Ted sont vides dans le profil).

Toutes les tables ont été analysées (`ANALYZE TABLE`) d'abord. Le SQL de chaque procédure a été capté pendant un appel réel (`createCaller`), puis rejoué sous `EXPLAIN` (script jetable, hors du dépôt). Ces plans sont ceux de MySQL 8. Sur TiDB, seul le plan de `relations.pourquoi` a été lu, sur la petite base de test (section « Ce qui n'a pas pu être vérifié »).

| Procédure | Requête | Index utilisé |
|---|---|---|
| `articles.page` | couples de la fiche, licence et extrait | `litterature_liens_fiche_idx` (ref) |
| `articles.page` | autres articles (D) : `l1` les couples de la fiche, `l2` les autres fiches du même couple | `l1` : `litterature_liens_fiche_idx` ; `l2` : `litterature_liens_uq` (ref, 2 lignes) |
| `articles.page` | fiches dont il traite, axes, citations | `unique_bibliography_entity`, `unique_bibliography_axis`, `bcc_source_idx` + `bcc_target_id_idx` (index_merge) |
| `litterature.apports` (plante) | couples de méthode A | `litterature_liens_plante_idx` (ref) |
| `litterature.apports` (molécule) | couples de méthode A | `litterature_liens_molecule_idx` (ref) |
| `litterature.apports` | « en traite » | `entity_type_idx` (ref) |
| `relations.pourquoi` | la vue, dans les deux sens | MySQL fond la vue et pousse le filtre dans chaque branche : `unique_plant_molecule` (const), `litterature_liens_uq` (ref) ; les 19 autres branches sont « Impossible WHERE » |
| `sourcesTed.enonces.carte` | l'énoncé, ses articles, ses documents, ses ponts | `PRIMARY`, `enonce_entree_liens_uq`, `enonce_document_liens_uq`, `rapprochements_proposes_uq` |
| `sourcesTed.entrees.passage` | documents, énoncés directs et par document, ponts | `document_entree_liens_entree_idx`, `enonce_entree_liens_entree_idx`, `enonce_document_liens_document_idx`, `rapprochements_proposes_uq` |

Temps mesurés sur cette base (une machine de test, à titre indicatif) :
- `articles.page` : 15 ms ;
- `litterature.apports` : 6 à 20 ms ;
- `relations.pourquoi` : 7 à 12 ms ;
- les trois procédures d'administration : 5 à 21 ms.

**Une première mesure, juste après le chargement et avant `ANALYZE TABLE`,** montrait la requête des « autres articles » en lecture complète de `litterature_liens` (113 460 lignes, jointure par hachage, 385 ms). Après l'analyse, la même requête prend `litterature_liens_uq` (2 lignes par couple, 15 ms pour la page). Sur TiDB, l'analyse automatique tient les statistiques à jour ; si la page d'un article paraît lente après un gros import, relancer `ANALYZE TABLE litterature_liens` est la première chose à essayer.

**Index qui manquent (relevés, sans migration, comme le demande le brief).** Les deux requêtes concernées sont réservées à l'administration, et rapides aux volumes d'aujourd'hui.
- **`rapprochements_proposes` n'a pas d'index sur (`cible_type`, `cible_id`).** `sourcesTed.enonces.parFiche` (« Par les notes de Ted ») cherche les ponts qui visent une fiche. Elle ne peut utiliser que le premier membre de la clé unique (`objet_table = 'enonces'`) : 3 023 lignes lues sur 6 000 dans l'essai, 7 ms. Elle croît avec le nombre de rapprochements.
- **`enonces` n'a pas d'index sur (`objet_type`, `objet_ref_id`).** Les voisins « même objet relié » de la carte lisent la table par sa clé primaire : 1 459 lignes estimées sur 3 000 dans l'essai.
- **Les voisins « même sujet écrit »** lisent le sujet de tous les énoncés : la normalisation (minuscules, espaces réduits, bords retirés) se fait en TypeScript, pour avoir une seule règle (`normaliserSujet`, `shared/enonces.ts`). Quelques milliers d'énoncés : 21 ms pour la carte entière. Un index ne servirait pas sans une colonne normalisée (migration).

## Écarts avec le brief

1. **Fil d'Ariane : aucun motif écrit dans `DynamicBreadcrumb.tsx`.**
   - Le brief demande d'y ajouter le motif de l'adresse. Mais `server/fil-ariane.test.ts` (lot E, étape 7) interdit toute adresse autre que « / » dans ce composant : il ne porte aucune table et lit `filAriane.json`, tiré du plan.
   - Le fil vient donc du plan (`pnpm fil-ariane` : Accueil › Projet et sources) et de la page, qui donne ses segments par `useBreadcrumbSegments` : Projet et sources › Bibliographie › le titre coupé.
   - Le résultat est celui du brief, sans toucher à cette règle.
2. **Extrait : une phrase de 320 caractères au plus**, comme le lot L3 et la colonne « Pour tous » de la liste blanche. Les autres textes sont coupés à 300.
3. **L'ancre `#plante-<id>`** ne mène à la plante que si son groupe est dans la première page de la composition (500 couples). La page fait défiler jusqu'à l'ancre une fois les données arrivées. Une plante au-delà de la première page n'est pas cherchée dans les pages suivantes. Sur la copie du 20.12, une fiche rapporte au plus 340 couples : le cas ne se présente pas.
4. **La carte d'un énoncé est une fenêtre (`Dialog`)**, le volet « pourquoi ? » un panneau latéral (`Sheet`). Les deux passent par le même état : ouvrir l'un remplace l'autre, Échap ferme, et le focus revient au bouton qui a ouvert le premier. Les volets empilés sont hors périmètre.
5. **L'hôte des volets est monté une fois, dans `App.tsx`.** Pour la lecture du client (`readClientCalls`), `sourcesTed.enonces.carte` est donc appelée par « l'habillage », pas par une page. Le test des appels d'administration l'accepte et vérifie la garde `enabled: admin` dans le fichier.
6. **Onglet « Littérature » : un lien « Source ».** Le titre menait à l'adresse de l'article quand il n'y avait pas de DOI. Il mène maintenant à `/articles/:id`. L'adresse reste accessible par un lien « Source », dans ce cas seulement.

## Ce qui n'a pas pu être vérifié

- **La vraie base.** Rien n'y a été lancé (règle 1). Les chiffres attendus du brief ne sont pas recomptés ici. Les requêtes de la fin du rapport le font, sur une copie.
- **TiDB, en partie seulement.** Après l'ouverture de la pull request, la base de test a été chargée dans TiDB v8.5.0 (conteneur local, `pnpm test:db:load`). Ce qui y a été vérifié :
  - `lot-r1-base` 35/35, `relations-voisins` 7/7 et `fiches-masquees` 6/6 passent. Cela couvre les quatre procédures publiques, les trois d'administration et la collation des littéraux comparés à la vue (`COLLATE utf8mb4_bin`).
  - Les 33 requêtes de recomptage tournent sans erreur et rendent les mêmes résultats que sur MySQL.
  - Le plan de `relations.pourquoi` : TiDB fond la vue et ne garde que les branches utiles. Sur cette base, ce sont `plant_molecules` (`Point_Get` sur `unique_plant_molecule`) et `litterature_liens` (`IndexRangeScan` sur `litterature_liens_uq`).

  Ce qui ne l'a pas été :
  - `champs-sensibles` et `plantes-masquees` ne démarrent pas sur TiDB. Leur outillage de test, d'avant le lot, demande le journal général de MySQL (`log_output`, en lecture seule sur TiDB) et `CREATE TABLE … SELECT` (`server/test-support/nettoyageLignes.ts`). Ils passent sur MySQL.
  - Les plans des autres requêtes, et tout plan sur une base à l'échelle, ne sont lus que sur MySQL.
  - Le garde-fou n'a tourné que sur MySQL.

  Dans la CI, le workflow « Tests » joue les suites sans base, et les suites avec base tournent sur MySQL.
- **L'image Docker** (`docker build`) n'a pas été construite ici. Le workflow « Image Docker » la construit à la poussée.
- **L'œil de Ted.** Le garde-fou vérifie le DOM dans Chromium (en-tête, fil d'Ariane, volet, Échap, focus, carte, « ≠ »), à 1 280 px. Il ne juge ni la mise en page des quatre colonnes de l'atelier, ni le volet en pleine largeur sur un téléphone : à regarder à l'écran.
- **Le contenu des notes de Ted.** La carte, l'atelier et « Par les notes de Ted » n'ont vu que des énoncés synthétiques. Un champ très long ou un caractère inattendu dans un vrai énoncé n'a pas été essayé : les textes sont coupés à 300 caractères, sauf l'affirmation de la carte elle-même, montrée entière.

## Ce qui reste ouvert, relevé hors périmètre (non corrigé)

- **Doublons de titres dans la bibliographie.** Sur la copie du 20.12, 323 titres sont portés par 699 fiches, jamais avec un même DOI partout. La page d'un article les rendra visibles : deux pages au même titre, chacune avec ses couples. Requête en fin de rapport.
- **Adresses des terroirs, traditions et variétés** : `adresseDe` ne les connaît pas. Une ligne de « Liens et provenance » ou du volet vers l'un d'eux reste sans lien, comme avant le lot.
- **Lots suivants** (brief) : les témoins par molécule (« qui en témoigne ? »), la comparaison de deux fiches, les parcours, les volets empilés.
- **L'onglet « Publications »** (`bibliography_sources`) et **« Références bibliographiques liées »** (V3) restent tels quels.
- **Index** : voir la section EXPLAIN.
- **Le garde-fou complet est près du plafond du limiteur de débit.**
  - Les tests qui suivent le balayage des pages viennent tous de 127.0.0.1 et se partagent 300 requêtes par quart d'heure.
  - Une requête de plus par page a suffi à en faire tomber 15 (commit `31b6168`).
  - Un composant monté hors des routes ne doit rien demander tant qu'il n'est pas ouvert : c'est ce que vérifie `lot-r1-appels-admin` pour l'hôte des volets.
  - Donner aux tests suivants leur propre adresse (`X-Forwarded-For`, comme le balayage) relèverait la marge. Non fait : hors du lot.
- **`pnpm inventaire:procedures` lit le journal général de MySQL**, commun à toutes les connexions. Lancé pendant un autre travail sur la même base, il attribue aux procédures des requêtes qui ne sont pas les leurs. À lancer seul.
- **Tableau des lots de `CLAUDE.md`** : la ligne N4e dit encore « pull request en brouillon #37 », alors que #37 est fusionnée dans `main` (`1e23ad6`). Laissée telle quelle.

## Requêtes à rejouer sur une copie de la vraie base

Lecture seule. À lancer avec une connexion en `utf8mb4` (`SET NAMES utf8mb4;` en tête) : la vue garde la collation `utf8mb4_bin`. Elles ont tourné sans erreur sur la base de test (MySQL 8), sur des données synthétiques.

Ce que chaque bloc recompte, et la valeur attendue d'après le brief :

| Bloc | Attendu (copie du 20.12) |
|---|---|
| 1 | 7 046 fiches (7 057 après N4d) ; 0 masquée (11 au plus après N4d) |
| 2 | 5 399 fiches avec au moins un couple ; 1 255 sans aucun lien (aucune ligne de la vue `relations`, ni comme objet ni comme preuve) |
| 3 | médiane 3 couples par fiche ; au plus 340 (1170186, une plante) ; au plus 14 plantes (1111586, 98 couples) |
| 4 | médiane 4 fiches par plante ; au plus 146 (660902) ; au plus 285 fiches par molécule (30006) |
| 5 | au plus 59 fiches pour un couple (plante 2010714, molécule 1320153), soit 60 lignes dans le volet |
| 6 | plante 3030020 : 22 fiches, 156 couples ; en tête 1112686, 34 molécules, les mêmes que sur 2010373 (0 et 0) |
| 7 | molécule 330010 : 16 fiches, un couple chacune |
| 8 | pour 1112686 : 3 autres articles, en tête 1112820 (8 couples communs) ; pour 1170186 : 49, les trois premiers à 11 |
| 9 | 554 liens B, plus 65 H depuis N4b (55 plantes, 10 recettes) ; 2 citations reliées ; 127 liens d'axes, 124 fiches, 9 axes |
| 10 | 45 fiches avec des énoncés, dont 33 sans pont accepté (copie du 20.12) ; après N4d, 281 liens énoncé–fiche et 221 liens document–fiche |
| 11 | hors périmètre : 323 titres portés par 699 fiches |

Notes sur les définitions :
- **« Couple rapporté »** : une ligne de `litterature_liens` de type « couple » au statut automatique ou validé. C'est ce que montrent la composition de la page, le volet et « Ce que les articles apportent ».
- **Bloc 2, « aucun lien »** : la fiche n'apparaît dans aucune ligne de la vue `relations`, ni comme objet ni comme preuve. Si le brief comptait autrement (par exemple sans les citations), l'écart se lira ici.
- **Bloc 10, « fiches avec des énoncés »** : les énoncés liés directement ou par un document. Le brief ne dit pas lequel des deux il comptait. Pour le seul lien direct, remplacer `appuis` par `enonce_entree_liens`.

```sql
SET NAMES utf8mb4;
-- 1. Fiches de la bibliographie, fiches masquées
SELECT COUNT(*) AS fiches FROM bibliography_entries;
SELECT COUNT(*) AS fiches_masquees FROM entrees_notion WHERE creee_par_import = 1 AND publique = 0;

-- 2. Fiches qui rapportent au moins un couple ; fiches sans aucun lien (aucune ligne de la vue relations)
SELECT COUNT(DISTINCT bibliography_entry_id) AS fiches_avec_couple
  FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé');
SELECT COUNT(*) AS fiches_sans_lien
  FROM bibliography_entries f
 WHERE NOT EXISTS (SELECT 1 FROM relations r WHERE r.a_type = 'article' COLLATE utf8mb4_bin AND r.a_id = f.id)
   AND NOT EXISTS (SELECT 1 FROM relations r WHERE r.b_type = 'article' COLLATE utf8mb4_bin AND r.b_id = f.id)
   AND NOT EXISTS (SELECT 1 FROM relations r WHERE r.preuve_type = 'article' COLLATE utf8mb4_bin AND r.preuve_id = f.id);

-- 3. Couples par fiche (médiane, maximum) ; plantes par fiche (maximum)
WITH c AS (
  SELECT bibliography_entry_id AS f, COUNT(*) AS n, COUNT(DISTINCT entite_id) AS p
    FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé')
   GROUP BY bibliography_entry_id),
r AS (SELECT n, ROW_NUMBER() OVER (ORDER BY n) AS rn, COUNT(*) OVER () AS tot FROM c)
SELECT AVG(n) AS mediane_couples_par_fiche FROM r WHERE rn IN (FLOOR((tot + 1) / 2), CEIL((tot + 1) / 2));
SELECT bibliography_entry_id AS fiche, COUNT(*) AS couples, COUNT(DISTINCT entite_id) AS plantes
  FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé')
 GROUP BY bibliography_entry_id ORDER BY couples DESC LIMIT 3;
SELECT bibliography_entry_id AS fiche, COUNT(DISTINCT entite_id) AS plantes, COUNT(*) AS couples
  FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé')
 GROUP BY bibliography_entry_id ORDER BY plantes DESC LIMIT 3;

-- 4. Fiches par plante (médiane, maximum) ; fiches par molécule (maximum)
WITH c AS (
  SELECT entite_id AS plante, COUNT(DISTINCT bibliography_entry_id) AS n
    FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé')
   GROUP BY entite_id),
r AS (SELECT n, ROW_NUMBER() OVER (ORDER BY n) AS rn, COUNT(*) OVER () AS tot FROM c)
SELECT AVG(n) AS mediane_fiches_par_plante FROM r WHERE rn IN (FLOOR((tot + 1) / 2), CEIL((tot + 1) / 2));
SELECT entite_id AS plante, COUNT(DISTINCT bibliography_entry_id) AS fiches
  FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé')
 GROUP BY entite_id ORDER BY fiches DESC LIMIT 3;
SELECT entite_id2 AS molecule, COUNT(DISTINCT bibliography_entry_id) AS fiches
  FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé')
 GROUP BY entite_id2 ORDER BY fiches DESC LIMIT 3;

-- 5. Fiches par couple (maximum), et lignes du volet « pourquoi ce lien ? » pour ce couple
SELECT entite_id AS plante, entite_id2 AS molecule, COUNT(DISTINCT bibliography_entry_id) AS fiches
  FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé')
 GROUP BY entite_id, entite_id2 ORDER BY fiches DESC LIMIT 3;
SELECT COUNT(*) AS lignes_du_volet FROM relations
 WHERE (a_type = 'plante' COLLATE utf8mb4_bin AND a_id = 2010714 AND b_type = 'molécule' COLLATE utf8mb4_bin AND b_id = 1320153)
    OR (a_type = 'molécule' COLLATE utf8mb4_bin AND a_id = 1320153 AND b_type = 'plante' COLLATE utf8mb4_bin AND b_id = 2010714);

-- 6. Plante 3030020 : fiches, couples ; en tête, ce que rapporte chaque fiche
SELECT COUNT(DISTINCT bibliography_entry_id) AS fiches, COUNT(*) AS couples
  FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé') AND entite_id = 3030020;
SELECT bibliography_entry_id AS fiche, COUNT(*) AS molecules
  FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé') AND entite_id = 3030020
 GROUP BY bibliography_entry_id ORDER BY molecules DESC LIMIT 3;
-- Les molécules de 1112686 sur 3030020 sont-elles celles de 1112686 sur 2010373 ? (0 et 0 : les mêmes)
SELECT
  (SELECT COUNT(*) FROM litterature_liens a WHERE a.entite_type = 'couple' AND a.bibliography_entry_id = 1112686 AND a.entite_id = 3030020
      AND NOT EXISTS (SELECT 1 FROM litterature_liens b WHERE b.entite_type = 'couple' AND b.bibliography_entry_id = 1112686
                         AND b.entite_id = 2010373 AND b.entite_id2 = a.entite_id2)) AS seulement_sur_3030020,
  (SELECT COUNT(*) FROM litterature_liens a WHERE a.entite_type = 'couple' AND a.bibliography_entry_id = 1112686 AND a.entite_id = 2010373
      AND NOT EXISTS (SELECT 1 FROM litterature_liens b WHERE b.entite_type = 'couple' AND b.bibliography_entry_id = 1112686
                         AND b.entite_id = 3030020 AND b.entite_id2 = a.entite_id2)) AS seulement_sur_2010373;

-- 7. Molécule 330010 : fiches, couples par fiche
SELECT bibliography_entry_id AS fiche, COUNT(*) AS couples
  FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé') AND entite_id2 = 330010
 GROUP BY bibliography_entry_id ORDER BY couples DESC;

-- 8. Autres articles qui rapportent les mêmes couples (calculés, D) : pour 1112686, puis 1170186
SELECT b.bibliography_entry_id AS autre, COUNT(*) AS couples_communs
  FROM litterature_liens a
  JOIN litterature_liens b ON b.entite_type = 'couple' AND b.entite_id = a.entite_id AND b.entite_id2 = a.entite_id2
                          AND b.bibliography_entry_id <> a.bibliography_entry_id AND b.statut IN ('automatique', 'validé')
 WHERE a.entite_type = 'couple' AND a.statut IN ('automatique', 'validé') AND a.bibliography_entry_id = 1112686
 GROUP BY b.bibliography_entry_id ORDER BY couples_communs DESC;
SELECT COUNT(*) AS autres_articles FROM (
  SELECT b.bibliography_entry_id
    FROM litterature_liens a
    JOIN litterature_liens b ON b.entite_type = 'couple' AND b.entite_id = a.entite_id AND b.entite_id2 = a.entite_id2
                            AND b.bibliography_entry_id <> a.bibliography_entry_id AND b.statut IN ('automatique', 'validé')
   WHERE a.entite_type = 'couple' AND a.statut IN ('automatique', 'validé') AND a.bibliography_entry_id = 1170186
   GROUP BY b.bibliography_entry_id) t;

-- 9. Liens article–fiche par sigle, citations reliées, liens d'axes
SELECT provenance, entity_type, COUNT(*) AS liens FROM bibliography_entity_links GROUP BY provenance, entity_type ORDER BY provenance, entity_type;
SELECT COUNT(*) AS citations_reliees FROM bibliography_cross_citations WHERE target_id IS NOT NULL;
SELECT COUNT(*) AS liens_d_axes, COUNT(DISTINCT bibliography_id) AS fiches, COUNT(DISTINCT axis_id) AS axes FROM bibliography_axis_links;

-- 10. Notes de Ted (administration) : fiches avec des énoncés, directement ou par un document
WITH appuis AS (
  SELECT bibliography_entry_id AS fiche, enonce_id FROM enonce_entree_liens
  UNION
  SELECT del.bibliography_entry_id, edl.enonce_id
    FROM document_entree_liens del JOIN enonce_document_liens edl ON edl.document_id = del.document_id)
SELECT COUNT(DISTINCT fiche) AS fiches_avec_enonces,
       COUNT(DISTINCT CASE WHEN NOT EXISTS (
         SELECT 1 FROM appuis a2 JOIN rapprochements_proposes rp
           ON rp.objet_table = 'enonces' AND rp.objet_id = a2.enonce_id AND rp.statut = 'Acceptée'
          WHERE a2.fiche = appuis.fiche) THEN fiche END) AS dont_sans_pont_accepte
  FROM appuis;
SELECT (SELECT COUNT(*) FROM enonce_entree_liens) AS liens_enonce_fiche,
       (SELECT COUNT(*) FROM document_entree_liens) AS liens_document_fiche;

-- 11. Hors périmètre : titres portés par plusieurs fiches (attendu : 323 titres, 699 fiches)
SELECT COUNT(*) AS titres, SUM(n) AS fiches FROM (
  SELECT LOWER(TRIM(title)) AS t, COUNT(*) AS n FROM bibliography_entries
   WHERE title IS NOT NULL AND TRIM(title) <> '' GROUP BY LOWER(TRIM(title)) HAVING COUNT(*) > 1) d;
```

## Après la fusion : vérifications à l'écran (Ted)

Aucune migration, aucun script.

1. Ouvrir une fiche plante qui a des couples rapportés (par exemple 3030020), onglet « Littérature ».
   - La première partie « Ce que les articles apportent » s'ouvre sur la phrase « Les articles, rangés par ce qu'ils apportent à cette fiche. ».
   - En tête vient l'article qui rapporte le plus de molécules (attendu : 1112686, 34 molécules).
2. Cliquer sur son titre : la page `/articles/1112686`.
   - Fil d'Ariane : Accueil › Projet et sources › Bibliographie › titre.
   - « Ce qu'il apporte », la composition par plante, « Autres articles qui rapportent les mêmes couples » (attendu : 3, en tête 1112820 avec 8 couples communs, « calculé »).
3. Sur un couple, « pourquoi ? » : le volet s'ouvre, Échap le ferme. Sur le couple plante 2010714 – molécule 1320153 : 60 lignes, 50 puis « Afficher la suite ».
4. Sur une fiche plante, section « Liens et provenance » : « pourquoi ? » sur une ligne.
5. Connecté en administrateur :
   - le bloc « Par les notes de Ted (administration) » apparaît en tête de l'onglet « Littérature » d'une fiche reliée à un énoncé ;
   - la carte d'un énoncé s'ouvre, et « comparer » sur un voisin ;
   - l'atelier de la page d'un article a des énoncés, et le lien « Modifier ou publier la fiche » ;
   - sur `/admin/sources/entrees/:id`, « Voir la page publique ».
6. Déconnecté : une fiche masquée (`entrees_notion.creee_par_import = 1`, `publique = 0`) répond « introuvable » sur `/articles/:id`.
