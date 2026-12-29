# Rapport du lot M1 — les mots, en public (29.12)

Branche `claude/funny-wright-rbod1s`, partie de `research/multilingual-navigation`, `main` fusionnée (`46c9235`, lot L0 compris). Pull request en brouillon « Lot M1 — les mots, en public ».

**Aucune migration, aucune table, aucune écriture en base.** Tout vient de `research/mots/mots.json`. Ni fusion, ni déploiement.

## En bref

- `/mots` : la liste par groupe ou par langue, la recherche rangée par raison, la grille « ce qu'un mot réunit ».
- `/mots/:cle` : la fiche d'un mot. Les 69 se lisent, y compris ceux qui ne désignent aucune fiche du site.
- Sur une fiche plante, le bloc « Noms dans d'autres langues », seulement si le corpus en a.
- Aucun mot du corpus n'a été corrigé : les anomalies sont listées plus bas.

## Le corpus employé

Ted a remplacé deux fois les cinq fichiers. Les dépôts `53b8923` et `84c7935` sont périmés ; le troisième (`fd6bada`) est fusionné, et aucun ancien fichier n'est gardé. `git hash-object research/mots/mots.json` rend `ab49da26f13f9f513e2854b87dc457e2e79c571f`, l'empreinte annoncée.

Nombres relevés : 69 mots, 120 sens, 43 liens, 14 passages, 30 sources, 13 choses désignées, dont 10 avec un identifiant du site ; 24 langues, 9 écritures. `index.html` porte les mêmes données que `mots.json`. `mots.tsv` et `mots.ttl` ont 120 sens.

## Ce qui est construit, commit par commit

| Commit | Contenu |
|---|---|
| Lire le corpus et l'ouvrir en quatre lectures | `server/lexique/` (lecture, recherche, fiches), `shared/lexique.ts`, `server/routers/lexique.ts` ; le fichier entre dans l'image (`.dockerignore`, `Dockerfile`) |
| `/mots`, `/mots/:cle` et les noms d'une plante | Deux pages chargées à la demande, le bloc de la fiche plante, deux lignes au plan du site (498) |
| Tests ; inventaires refaits | `server/lexique.test.ts` (sans base), `server/lexique-garde-fou.test.ts` (Chromium, dans `pnpm test:standalone`) |
| Second dépôt du corpus | 120 sens ; « extrait » à côté des huit définitions d'origine partielles |
| Licence : les tests, puis le code | La clé `licence` est lue et exigée. Nom et lien au pied de `/mots` et de chaque fiche ; ce qu'elle couvre, ce qu'elle ne couvre pas et comment citer, sur `/mots` |
| Service worker bloqué dans le garde-fou des mots | Voir « Vérifications » |
| Fusion de `main` (lot L0) | Un seul conflit, dans `CLAUDE.md` : les deux lignes du tableau des lots sont gardées |
| Le plan et les tests, puis l'entrée de menu | Voir « Place au menu » |
| Rapport | Ce fichier, `CLAUDE.md`, les captures |

**Fichier mal formé.** Le serveur refuse tout le fichier : autre format, forme hors NFC, mot sans sens, source, chose ou mot inconnu, `original` sans `original_extrait`, licence absente ou incomplète. Il écrit la raison au journal et démarre ; `/mots` et les fiches disent « indisponible ».

**Fiches masquées.** Un mot ne mène pas à une plante masquée du site public. Si la base ne répond pas, la fiche du mot s'affiche sans lien vers le site.

**Recherche.** Reprise de l'algorithme de la page autonome. Les huit recherches du brief donnent les résultats attendus. L'adresse la garde (`/mots?q=oud`).

## Captures

- `/mots` : [ordinateur](captures/lot-m1/mots-1440.png), [téléphone](captures/lot-m1/mots-380.png), [recherche « oud »](captures/lot-m1/mots-recherche-oud.png)
- La grille : [ordinateur](captures/lot-m1/mots-grille-1440.png), [téléphone](captures/lot-m1/mots-grille-380.png)
- `/mots/xun` : [ordinateur](captures/lot-m1/xun-1440.png), [téléphone](captures/lot-m1/xun-380.png)
- `/mots/harmal` : [ordinateur](captures/lot-m1/harmal-1440.png), [téléphone](captures/lot-m1/harmal-380.png)
- Le bloc de la fiche 2280002 : [ordinateur](captures/lot-m1/plante-2280002-1440.png), [téléphone](captures/lot-m1/plante-2280002-380.png)

Sur les captures de page entière en téléphone, la barre du bas paraît au milieu : c'est un effet de la capture, elle est fixée à l'écran.

## Place au menu

**Décision de Ted (29.12)** : « Les mots de l'odeur » entre dans **Traditions et patrimoine**, section « Découvrir », juste après « Traditions olfactives ».

**Modification du tableur** (`docs/plan-du-site.tsv`), une seule ligne :

| Ligne | Colonne | Avant | Après |
|---|---|---|---|
| `/mots` | sort | rubrique | menu |
| `/mots` | niveau | approfondissement | découverte |
| `/mots` | remarque | lot M1 (29.12) ; place au menu à décider | lot M1 (29.12) |

La ligne `/mots/:cle` ne change pas. L'entrée est écrite dans `navigationConfig.ts`, avec le titre du plan. `rubriques.json` est refait par `pnpm rubriques` ; `pnpm fil-ariane` et `pnpm redirections --verifier` ne trouvent rien à changer. Quatre fichiers de test citaient 66 entrées de menu : ils en disent 67.

**La rubrique est pleine** : elle a dix entrées, le maximum que le plan admet. La prochaine demandera d'en retirer une.

## Anomalies vues dans le corpus (rien n'est corrigé dans le code)

**Corrigées par Ted dans le troisième dépôt** : 沉香 est en `Hant` ; les graphies de Karttunen (ahhuiāc) et āhuiya sont dans `formes`, plus dans `translitteration` ; toutes les traductions proposées disent « proposée, à relire » ; la licence des textes de PERFUMUM est écrite (CC BY-SA 4.0).

**Restent, voulues ou à relire par un spécialiste :**

1. **`boswellia`** (plante 3030020) n'est désignée par aucun mot : cette fiche n'a donc pas de bloc. Les mots de l'oliban désignent la résine (150008).
2. **Trois passages sans traduction** : les deux de Rabelais, en français, et celui de Suzuki, qui est lui-même une traduction ; la page le dit « traduction de D. T. Suzuki, 1900 ».
3. **حَرْمَل et *Rhazya stricta*** : l'un des deux sens repose sur une source lue par son seul titre, l'autre sur Wiktionary.
4. **À contrôler, d'après les notes du corpus** : `plʔɛŋ` (graphie altérée), `Эгэл өмхий-өвс` (glose), `kritsanaa` (sans écriture thaïe), 薰 (« lysimaque »), les graphies sanskrites restituées.

**Attendra** : les noms des sept groupes, ceux des facettes et la table des variantes de caractères ne sont que dans `index.html`. Le code les a repris. Les mettre dans `mots.json` éviterait deux versions.

## Ce qui n'est pas affiché

- `associations` (les réponses de 634 personnes à адыраспан) et `colexifications` (CLICS) : dans le corpus, pas dans le brief.
- Dix mots désignent la matière première 120183 (bois d'agar). `lexique.deLObjet` les rend, mais le brief ne demande le bloc que sur une fiche plante.

## Vérifications

**Après l'entrée au menu** (`24ad61c`, le dernier commit de code ; le suivant n'ajoute que ce rapport) :

| Vérification | Résultat |
|---|---|
| `navigationConfig`, `plan-du-site`, `liens-internes`, puis `pnpm test` entier | 2 809 réussis, 1 ignoré |
| `pnpm check`, `pnpm build:standalone` | réussis |
| `server/lexique-garde-fou.test.ts` | 15 réussis, dont un nouveau : le menu du téléphone à 380 px, ouvert et déplié, ne déborde pas, et l'entrée mène à `/mots` |
| `server/standalone-garde-fou.test.ts`, dont l'en-tête à 1024 et 1280 px et ses panneaux | 175 réussis |

Le test de fumée et les cinq autres garde-fous n'ont pas été rejoués ici après cette entrée ; GitHub les rejoue à la poussée.

**Avant elle**, tout avait été rejoué sur `e521319`, avec le troisième dépôt du corpus et `main` à jour :

| Vérification | Résultat |
|---|---|
| `pnpm test`, dont l'accès réservé et le plan du site | 2 809 réussis, 1 ignoré (il l'était avant) |
| `pnpm check` | aucun type en erreur |
| `pnpm build:standalone` | réussi |
| `pnpm test:smoke`, dont champs sensibles et plantes masquées | 161 réussis |
| `server/standalone-garde-fou.test.ts` | 175 réussis |
| `server/garde-admin.test.ts` | 10 réussis |
| Les cinq autres fichiers de `pnpm test:standalone`, dont les mots | 40 réussis |

`pnpm inventaire:procedures` a été refait plus tôt : quatre lignes `lexique.*`, publiques, en lecture ; aucune procédure n'a changé depuis dans ce lot. Les sept fichiers de `pnpm test:standalone` ont été lancés en trois groupes, sur trois bases.

**Des échecs, expliqués.**
- Un premier test de fumée signalait une lecture de la table des comptes par trois procédures étrangères au lot. Il tournait en même temps que d'autres suites sur le même serveur MySQL, dont il lit le journal général. Seul sur son serveur, il passe.
- Le test de `/mots` à 380 px a expiré une fois en local, puis une fois sur GitHub (`3df5d01`). La première explication, le rechargement du service worker, ne suffisait pas : il était déjà bloqué la seconde fois. La cause : le site défile en douceur (`scroll-behavior: smooth`). Le test clique dans la grille une case qui bouge encore, recommence, relance un défilement, et ne finit pas toujours. Reproduit en local : 33 clics recommencés en six essais ; aucun en douze essais avec « réduire les animations », que le site respecte. Le garde-fou des mots demande maintenant ce réglage. La page elle-même n'a rien.

**Dans Chromium** (`server/lexique-garde-fou.test.ts`) : `/mots` et `/mots/xun` à 380, 768 et 1440 px, sans défilement de côté ni erreur, licence comprise ; recherche et ouverture d'un résultat au clavier ; l'arabe isolé dans la phrase, la page toujours de gauche à droite ; la fiche 2280002 avec ses dix noms, une plante sans mot sans bloc ; le site lancé sans le corpus. Le fichier mal formé est essayé dans les tests unitaires.

**Poids.** Les deux pages, d'environ 12 Ko chacune, se chargent à la demande. Aucun morceau du client ne porte le corpus. La liste pèse environ 11 Ko, la plus grosse fiche 5 Ko. `pnpm test:poids` n'a pas été lancé ici ; le workflow du poids passait sur la tête précédente (`cc121c1`).

## Vu en passant, hors du lot

**À la première visite, le site recharge la page une fois.** Le service worker s'installe, prend la main, et `client/src/main.tsx` recharge (`controllerchange`). C'est antérieur au lot et vaut pour toutes les pages : ce qu'un visiteur a tapé ou cliqué dans la première seconde est perdu. Non corrigé.

**Une redirection remonte la page 0,2 s après l'avoir affichée.** La transition entre pages (`PageTransition.tsx`) montre la page d'arrivée, la fait sortir, puis la monte une seconde fois. Une saisie commencée entre-temps est perdue. Antérieur au lot, non corrigé.

**Le test de connexion en souffrait.** Sur `f4b0513`, l'un des deux passages du garde-fou de GitHub a échoué : `server/garde-admin.test.ts`, « après la connexion, next ramène à la page demandée ». Rien à voir avec les mots ni le menu. En local, retarder de 0,15 s l'arrivée du service worker reproduit l'échec : le rechargement efface le formulaire au moment de l'envoi. Le test bloque maintenant le service worker et n'écrit que dans un formulaire en place. Ce qu'il vérifie ne change pas. Rejoué ensuite : le fichier entier (10 réussis), puis les deux essais de connexion quatre fois.

## Déjà vérifié par Ted

Les dix identifiants du site existent sur une copie de la base du 20.12, avec le nom attendu, et aucun n'est masqué : plantes 150008, 540015, 2280002, 3000007, 3000017, 3030011, 3030020, 3030080 et 3030115 ; matière 120183. La session n'a pas accès à cette copie. Pour rejouer :

```sql
SELECT id, name, latin_name FROM plants
WHERE id IN (150008, 540015, 2280002, 3000007, 3000017, 3030011, 3030020, 3030080, 3030115) ORDER BY id;
SELECT id, name FROM raw_materials WHERE id = 120183;
```

## Ce qui n'a pas été vérifié

- **Les mots eux-mêmes** : formes, gloses et traductions n'ont été relues par personne ici.
- **L'image Docker entière** n'a pas été construite ici ; seul un contexte réduit l'a été, avec le vrai `.dockerignore`, pour vérifier que `mots.json` y entre. Le workflow « Image Docker » la construit.
- **Les polices** : le site n'en télécharge aucune. Les captures montrent celles de cet environnement ; un appareil sans police pour une écriture affichera des carrés.
- **Safari, Firefox, un vrai téléphone, un lecteur d'écran** : non essayés.
- La plante 2280002 des tests est une ligne d'essai, écrite puis retirée de la base de test.
