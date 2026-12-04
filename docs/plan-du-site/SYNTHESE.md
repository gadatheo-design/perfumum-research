# Plan du site PERFUMUM — proposition

4 décembre 2026. Tableur associé : [`plan-du-site-2026-12-04.tsv`](plan-du-site-2026-12-04.tsv) (490 lignes).

C'est une proposition : aucun code n'a été modifié. Elle peut servir de base au brief du lot E (Navigation).

## 1. En bref

- **7 rubriques publiques**, chacune avec une page de rubrique et un menu de **10 entrées** (70 entrées, contre environ 110 aujourd'hui).
- **481 adresses classées** : les 480 de l'inventaire du 29 novembre, plus `/admin/services`.

| Sort | Adresses |
|---|---|
| menu | 70 |
| page de rubrique | 5 existantes, 3 à créer |
| gardée hors menu | 323 |
| rediriger vers une autre adresse | 50 |
| retirer | 33 |

- **Les 33 adresses retirées sont toutes des doublons exacts** : même composant qu'une adresse gardée, aucun lien entrant, absentes du menu. Aucune page ne disparaît.
- **Une seule page vide** : `/dashboard`. Elle affiche un texte de diagnostic. Son adresse est redirigée (8 liens y mènent, dont 3 depuis l'accueil).
- **191 adresses ne changent pas.** 207 pages changent d'adresse (91 publiques, 116 d'administration) ; l'ancienne adresse redirige vers la nouvelle.
- **Tous les outils de travail passent sous `/admin`** : 120 pages, dont 47 adresses servies aujourd'hui en espace public. Aucune n'est au menu public.
- **6 pages existent dans le code sans avoir d'adresse** : je leur en propose une (§8).

## 2. Ce que je n'ai pas pu lire

**Le « Contexte » (§11 publics, §12 périmètre public) ne m'est pas accessible.** Il n'est ni dans le dépôt ni dans Notion ; la page Notion « Prompts pour Manus » le cite comme un document du projet Claude. Les rubriques ne sont donc pas tirées de ce texte. Elles reposent sur ce que j'ai pu lire :

- les trois profils de la page d'accueil : chercheur, créateur parfumeur, curieux ;
- la page Collaborations (artistiques, scientifiques, institutionnelles) ;
- les niveaux de diffusion de la page Notion « 02 · Architecture cible » : public, interne, hypothèse, sensible ;
- la règle 8 de `CLAUDE.md` : distinguer donnée importée, calculée, générée par IA, validée ;
- vos quatre niveaux de lecture.

Si vous me collez les §11 et §12, je réaligne les rubriques et les niveaux. Le classement adresse par adresse resterait valable pour l'essentiel.

**Rien n'a été exécuté.** L'objet de chaque page vient de la lecture du code (titres, textes, procédures appelées), pas de son affichage. Je n'ai pas vérifié l'état actuel des 8 pages qui plantaient le 16 novembre ni des 5 erreurs de procédure ; le tableur les signale sur leur ligne.

## 3. Les sept rubriques

Les rubriques vont du récit vers la preuve. Chacune contient les quatre niveaux de lecture quand elle a de quoi les remplir.

| Rubrique | Page de rubrique | Question du lecteur | Public premier | Pages (découverte / approfondissement / données / sources) |
|---|---|---|---|---|
| Le projet | `/le-projet` | Qui parle, et pourquoi ? | Tous ; partenaires et institutions | 28 (13 / 15 / 0 / 0) |
| Récits et lieux | `/recits-et-lieux` | Quelles histoires, quels lieux ? | Curieux | 22 (8 / 9 / 5 / 0) |
| Plantes et terroirs | `/plantes` | De quelles plantes, d'où ? | Curieux, puis chercheur | 53 (2 / 14 / 37 / 0) |
| Molécules et matières | `/molecules-et-matieres` | De quoi une odeur est-elle faite ? | Créateur parfumeur, chercheur | 36 (4 / 15 / 16 / 1) |
| Atelier | `/atelier` | Comment compose-t-on ? | Créateur parfumeur | 56 (5 / 26 / 25 / 0) |
| Méthode et analyses | `/methodologie` | Comment le sait-on ? | Chercheur | 28 (1 / 16 / 9 / 2) |
| Données et sources | `/donnees-et-sources` | Où vérifier, quoi citer ? | Chercheur | 57 (3 / 2 / 38 / 14) |

Deux groupes ne sont pas des rubriques publiques :

- **Service** (7 pages) : accueil, page introuvable, connexion, favoris, tableau de bord personnel.
- **Administration** (120 pages) : voir §6.

Les sources sont concentrées dans la dernière rubrique. Les autres y renvoient depuis leur page de rubrique.

## 4. Le menu principal

| Le projet | Récits et lieux | Plantes et terroirs | Molécules et matières |
|---|---|---|---|
| Manifeste | Fils narratifs | Variétés | Molécules |
| À propos | Atlas olfactif | Terroirs | Familles chimiques |
| Le système PERFUMUM | Galerie olfactive | Carte des plantes | Familles olfactives |
| Programmes de recherche | Traditions olfactives | Classification phylogénétique | Explorer par odeur |
| Projets et terrains | Archives olfactives | Arbre généalogique des variétés | Matières premières |
| ABSORBE X | Odeurs situées | Tabacothèque | Matières premières rares |
| Chronologie 2025-2035 | Archives de terrain | Landraces de cannabis | Résines et encens |
| Nouveautés | Études climatiques | Chémotypes | Procédés d'extraction |
| Contribuer | Leaf Economies — San Andrés | Conservation | Synergies moléculaires |
| Contact | Carte Europeana | Herbier des disparus | Osmothèque |

| Atelier | Méthode et analyses | Données et sources |
|---|---|---|
| Recettes | Méthode ABSORBE | Recherche |
| Gammes | Échelle ABSORBE | Visualisations |
| Prototypes C1–C4 | Chromatographie GC-MS | Comparateurs |
| Recettes de cigarillos | Pyrolyse contrôlée | Réseau de liaisons |
| Recettes finales | Méthodes analytiques | Corrélations parfum, tabac, cannabis |
| Résines CBD | Analyses GC-MS | Statistiques |
| Protocoles techniques | Chromatogrammes | Axes de recherche |
| Outils et calculateurs | Spectres de masse | Bibliographie |
| Réglementation IFRA | Recherche scientifique | Affirmations et preuves |
| Approvisionnement | Tests d'extraction de terrain | Glossaire |

Le titre de chaque colonne mène à la page de rubrique. L'ordre est dans la colonne `ordre_menu` du tableur.

Trois entrées ne devraient s'afficher qu'une fois réparées : **Landraces de cannabis** et **Protocoles techniques** plantaient le 16 novembre, **Conservation** renvoyait une erreur de procédure.

47 adresses du menu actuel n'y figurent plus. Les pages correspondantes restent accessibles depuis leur page de rubrique ; les 8 outils de travail passent dans le menu de l'administration.

## 5. Les pages de rubrique

Chaque page de rubrique montre **toutes** les pages de sa rubrique, rangées par niveau de lecture. C'est elle qui garantit qu'une page gardée hors menu reste atteignable.

### À créer

**Récits et lieux — `/recits-et-lieux`**
- En tête : les cinq fils narratifs que le menu actuel met en avant, puis l'atlas et la galerie olfactive.
- Une carte d'ensemble (fond OpenStreetMap) des lieux étudiés.
- Approfondir : traditions olfactives, archives olfactives, odeurs situées, archives de terrain, études climatiques, Leaf Economies — San Andrés, corpus Burkina Faso, parcours guidés.
- Données : échantillons et fiches terpéniques de San Andrés, carte Europeana.

**Méthode et analyses — `/methodologie`**
- La méthode ABSORBE en quelques phrases, avec un lien vers l'échelle.
- Un chemin en quatre étapes : méthode → instruments (GC-MS, pyrolyse, méthodes analytiques) → mesures (analyses, chromatogrammes, spectres, tests d'extraction) → protocoles de reconstruction.
- Les cinq modules de « Recherche scientifique ».
- Un rappel : un profil radar à 50 sur les six axes est une valeur par défaut, pas une mesure.
- Les adresses `/methodologie/…` existent déjà ; seule la page d'entrée manque.

**Données et sources — `/donnees-et-sources`**
- Chercher : les quatre recherches.
- Voir : les graphes et réseaux (une vingtaine), par objet relié.
- Comparer : les onze comparateurs.
- Compter : statistiques et corrélations.
- Citer : la bibliographie et ses sept vues, les affirmations et preuves, le glossaire.
- La légende des origines d'une donnée : importée, calculée, générée par IA, validée.

### Existantes, à compléter

**Le projet — `/le-projet`** : ajouter les entrées de la rubrique. ABSORBE X y est présenté comme recherche prospective.

**Plantes et terroirs — `/plantes`** : la page a déjà les onglets Plantes, Variétés, Terroirs, Carte, Réseau. Ajouter quatre blocs : cartes, phylogénie et généalogie, tabacothèque (une quinzaine de pages), conservation et variétés disparues.

**Molécules et matières — `/molecules-et-matieres`** : c'est la page `/molecules-hub` (onglets Liste, Familles olfactives, Familles chimiques, Graphe), à renommer. Ajouter : matières, procédés, synergies (six pages), transformations.

**Atelier — `/atelier`** : c'est la page `/laboratoire`, à renommer. Ajouter : gammes et prototypes, recettes par famille, protocoles, outils (sept), réglementation, approvisionnement.

**Administration — `/admin`** : un menu par famille d'outils (§6).

## 6. L'administration

| Famille | Adresse | Pages |
|---|---|---|
| Entrée | `/admin` | 1 |
| État des services | `/admin/services` | 1 |
| Données (gestion par type) | `/admin/donnees/…` | 12 |
| Saisie | `/admin/saisie/…` | 11 |
| Médias | `/admin/medias/…` | 2 |
| Imports | `/admin/imports/…` | 13 |
| Liaisons | `/admin/liaisons/…` | 17 |
| Audits | `/admin/audits/…` | 13 |
| Enrichissements | `/admin/enrichissements/…` | 27 |
| IA | `/admin/ia/…` | 5 |
| Validation | `/admin/validation/…` | 4 |
| Exploration | `/admin/exploration/…` | 4 |
| Suivi | `/admin/suivi/…` | 8 |
| Stock | `/admin/stock/…` | 2 |

- Deux pages servies sous `/admin` sont des pages de consultation ; je les rends au public : `/admin/europeana-map` (carte Europeana) et `/admin/extraction-methods` (procédés d'extraction et publications).
- À l'inverse, 47 adresses publiques sont des outils de travail : saisie, imports CSV, liaisons, audits, enrichissement PubChem, galerie avec envoi et suppression d'images, bibliographie avec création et suppression.
- Le renommage des 116 adresses d'administration peut attendre le lot D : les anciennes adresses redirigent, rien ne casse entre-temps. Si vous préférez garder les adresses actuelles, les familles servent quand même de menu.

## 7. Règles appliquées aux adresses

- **Adresse canonique.** L'adresse actuelle est gardée quand elle est en français. Une adresse en anglais ou en franglais (`/ms-spectra`, `/gammes-hub`, `/sourcing`) prend un nom français, souvent celui d'une autre adresse qui existe déjà pour la même page.
- **Plusieurs adresses, même page.** Une seule est canonique. Les autres sont redirigées si un lien y mène, si elles sont au menu, ou si elles portent un paramètre (les liens vers `/molecule/:id` sont construits à la volée, l'inventaire ne les compte pas). Elles sont retirées sinon.
- **Pages qui se recoupent sans être identiques.** Elles sont toutes gardées et signalées en remarque. Voir §10.
- **Anciennes versions** (`/plants-legacy`, `/terroirs-legacy`, `/varietes-legacy`, `/accords-legacy`). Elles contiennent des vues que les nouvelles pages n'ont pas ; je les garde hors menu.

Dans le tableur, quand `adresse_canonique` diffère de `route`, l'adresse actuelle redirige vers la canonique.

## 8. Fonctions aujourd'hui inatteignables

Le plan les rend accessibles ; aucune n'est retirée.

- **Neuf adresses sont déclarées deux fois** dans `App.tsx`. Seule la première déclaration sert ; sept pages n'ont donc jamais d'adresse : le générateur de formules (point suivant) et les six ci-dessous, à qui je propose une adresse (lignes « page sans adresse » du tableur) :

| Page | Adresse proposée |
|---|---|
| Statistiques globales | `/statistiques/globales` |
| Explorateur de chémotypes | `/chemotypes/explorateur` |
| Matières premières, par complétude des fiches | `/matieres-premieres/par-completude` |
| Matières premières, présentation | `/matieres-premieres/presentation` |
| Formules de référence | `/formules-de-reference` |
| Inventaire du laboratoire | `/admin/stock/inventaire` |

- **Quatre outils tournent en rond.** `/calculateur`, `/outils/dilution`, `/outils/calculateur-cout` et `/outils/generateur-formules` redirigent vers le hub des outils, dont les cartes renvoient à ces mêmes adresses. Les quatre pages existent ; il faut leur rendre leur adresse.
- **Deux redirections mènent à une page introuvable.** `/accords` (10 liens entrants) et `/formules-reference` visent `/recettes-hub`, qui n'existe pas. Cible proposée : `/recettes?tab=accords` et `/recettes?tab=formules`.
- **`/galerie-botaniques` répond « introuvable ».** Sa route est commentée depuis janvier, avec la mention « intégré dans l'onglet Galerie », onglet que la page Plantes n'a pas. L'inventaire la compte quand même.
- **`/terroirs` et `/varietes` ouvrent l'onglet Plantes**, pas le leur.

## 9. Autres défauts relevés, non corrigés

- Le menu actuel pointe vers cinq adresses qui n'existent pas : `/tabacs-niche`, `/traditions-olfactives`, `/timeline-civilisations`, `/comparaison-genres`, `/classification-phylogenetique`. Le plan crée les deux premières (ce sont les noms français de pages existantes).
- Des liens internes visent `/varieties/:id` et `/terroirs/new`, qui n'existent pas.
- Huit pages publiques exigent une connexion : `/historic-cigarettes`, `/molecular-transformations`, `/parcours-olfactif`, `/parcours/:code`, `/perique-compounds`, `/tabacs-naturels`, `/tabacs-originaux`, `/tps-genes`. À ouvrir, ou à assumer comme pages réservées.
- Plusieurs pages publiques contiennent une action d'écriture (création d'un axe de recherche, liaison automatique par IA dans la bibliographie, liaison gènes-molécules). La remarque dit « à réserver ».
- 68 des 81 pages sous `/admin` n'ont pas de contrôle d'accès côté interface. Je n'ai pas vérifié page par page que le serveur refuse l'appel. C'est l'objet du lot D.
- La colonne `composant` de l'inventaire est fausse pour 21 adresses (elle indique `Suspense` ou `?`). Le tableur ajoute `composant_dans_le_code`.
- L'accueil contient un lien vers l'explorateur SPARQL de l'administration.

## 10. Pages dont je ne comprends pas l'objet

Je les ai gardées hors menu, sans deviner.

| Adresse | Ce qui m'arrête |
|---|---|
| `/etudes` | Présente « 5 gammes atmosphériques », comme la page Gammes. |
| `/recherche-radicale` | Liste tirée de la base, sans texte de présentation. |
| `/absorbe-scale` | Échelle à 8 axes ; l'échelle ABSORBE a 7 catégories, le radar 6 axes. Laquelle fait référence ? |
| `/bio-mineralis` | Six accords expérimentaux ; rapport avec l'onglet Bio-Lab des gammes ? |
| `/laboratoire/recettes` | Annonce versions, notes de dégustation et export. |
| `/visualisation/gcms` | Mesures, ou reconstitution ? |
| `/enhanced-radar` | Page de démonstration. |
| `/h2-linking`, `/h3-linking`, `/references-graph` | Sens de « H2 » et « H3 ». |
| `/admin/coconut-batch` | L'adresse dit COCONUT, le titre dit « Enrichissement LOTUS ». |

Recoupements à départager, tous gardés en attendant :

- cinq comparateurs de molécules ;
- quatre bibliographies publiques, plus celle de l'administration ;
- quatre cartes de terroirs ;
- trois calendriers du projet (chronologie, calendrier, feuille de route) ;
- trois listes de matières premières, dont deux sans adresse ;
- deux textes « Méthode ABSORBE » (`/methode` et `/methodologie/absorbe`) ;
- deux annuaires de fournisseurs.

## 11. Suppositions marquées [H]

Sept lignes du tableur portent `[H]`. Les principales :

- `/absorbe-x` et `/absorbe-x/quantique` : contenu prospectif, que je propose d'étiqueter « hypothèse ».
- `/sourcing` : la page présente « notre réseau de fournisseurs et partenaires » ; à relire avant de la mettre au menu public.
- `/calculateur` : je suppose que cette entrée visait la page du calculateur de proportions.
- Formules de référence : je suppose que la page sans adresse et l'onglet de `/recettes` montrent la même chose.
- Inventaire du laboratoire : je suppose que c'est un outil de gestion, d'où son rangement sous `/admin`.

## 12. Ce qu'il vous reste à trancher

1. Les §11 et §12 du Contexte, pour confirmer ou corriger les rubriques.
2. Deux noms : « Atelier » (la page s'appelle aujourd'hui Laboratoire) et « Récits et lieux ».
3. Approvisionnement : public, ou interne ? Le tableau de bord du stock affiche une valeur en francs ; je l'ai rangé sous `/admin`.
4. Les huit pages qui exigent une connexion : les ouvrir ?
5. Les recoupements du §10 : quelle page fait référence ?
6. Une galerie d'images publique en lecture seule : l'actuelle `/galerie` permet l'envoi et la suppression, elle passe sous `/admin`.
7. Le renommage des adresses d'administration : au lot E, ou au lot D.

## 13. Lire le tableur

Une ligne par adresse, rangée par rubrique ; chaque page est suivie de ses adresses redirigées ou retirées.

| Colonne | Contenu |
|---|---|
| `route` | Adresse actuelle. Vide pour une page à créer ou sans adresse. |
| `rubrique` | Une des 7 rubriques, ou Service, ou Administration. |
| `adresse_canonique` | Adresse proposée. |
| `sort` | `menu`, `page de rubrique`, `gardée hors menu`, `rediriger vers <adresse>`, `retirer`. |
| `ordre_menu` | Rang de 1 à 10 dans le menu de la rubrique. |
| `titre_court` | Titre proposé. |
| `niveau_de_lecture` | découverte, approfondissement, données, sources ; « travail » pour l'administration. |
| `remarque` | Raison du choix, défaut relevé, question. `[H]` marque une supposition. |
| `nature` | Adresse de l'inventaire, adresse ajoutée depuis, page de rubrique à créer, page sans adresse. |
| `composant_dans_le_code` | Rempli quand l'inventaire se trompe de composant. |
| autres colonnes | Reprises telles quelles de l'inventaire du 29 novembre. |

Contrôles passés par script : chaque adresse classée une fois et une seule ; au plus 10 entrées de menu par rubrique ; aucune adresse d'administration au menu ; toute cible de redirection est une adresse canonique ; toute adresse retirée a le même composant que la page gardée et aucun lien entrant ; deux pages n'ont jamais la même adresse canonique.
