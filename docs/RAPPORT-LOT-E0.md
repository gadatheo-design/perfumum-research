# Rapport du lot E0 — réparations visibles, sans attendre le plan du site

État au 06.12.2026, ajout du même jour compris (points 3 bis, 3 ter et 4 bis). Branche `claude/ecstatic-thompson-un2jx4`, partie de `main` (`40d35a4e`, le commit qui tourne sur Render). Aucune donnée modifiée, aucune migration, aucune connexion à la production ni à un service Manus. L'organisation du menu n'est pas touchée, hors les cinq entrées mortes. `client/src/App.tsx` n'est touché que pour l'ajout : deux cibles de redirection et quatre routes d'outils.

## L'essentiel

- **Les 8 pages plantaient toujours sur `main`.** Cinq plantent sur n'importe quelle base ; trois ne plantent qu'avec des données que la base de test n'avait pas. Les 8 s'ouvrent maintenant sans erreur dans la console, et le garde-fou (Chromium) le vérifie à chaque poussée.
- **Les 14 liens étaient toujours morts**, plus un quinzième trouvé par le test (`/accords`, dans les visites guidées). 5 pointent maintenant vers la page qui existe déjà à une autre adresse, 4 entrées de menu sont retirées en commentaire daté, 6 noms restent affichés sans lien. Aucune page créée, aucun texte inventé.
- **Un test d'intégration continue** refuse désormais toute adresse du menu, des visites guidées, de Sourcing et de la fiche matière première qui ne mène pas à une route de `App.tsx`.
- **Ajout du 06.12.** `/accords` et `/formules-reference` arrivent sur `/recettes`, onglet ouvert, au lieu de la page introuvable. Les quatre outils qui tournaient en rond avec le hub (`/calculateur`, `/outils/dilution`, `/outils/calculateur-cout`, `/outils/generateur-formules`) affichent leur page, à la même adresse. Le test vérifie maintenant la cible de chaque redirection de `App.tsx`.
- **Déploiement automatique** (facultatif, commit séparé) : écrit, testé contre un faux serveur, inactif tant que le secret `RENDER_DEPLOY_HOOK_URL` n'existe pas. Il attend le garde-fou sur le même commit. Il n'a jamais tourné pour de vrai : il ne s'exécute que sur `main`.
- **Trois choses à savoir avant de fusionner** : la forme réelle de `cannabis_landraces.dominant_terpenes` n'est pas connue (requête à rejouer) ; la page `/recipe-network` trace des liens tirés au hasard (elle le dit maintenant) ; l'entrée « Calculateur » du menu ouvre désormais le Calculateur de Proportions, plus l'onglet Calculateurs du hub.

## Avant / après

### Pages

« Avant » : `main` (`40d35a4e`), site construit en mode autonome, base de test. « Après » : sommet de la branche.

| Page | Avant | Cause | Après |
|---|---|---|---|
| `/protocoles` | Écran d'erreur : `byDifficulty.find is not a function` | Serveur : `protocols.getStats` renvoyait une ligne à la place d'une liste | S'ouvre |
| `/heatmap-correlations` | Écran d'erreur : `toFixed is not a function` | `toFixed` appelé sur un objet `{ value, … }`, pas sur sa valeur | S'ouvre |
| `/reseau-axes` | Écran d'erreur : `Cannot read properties of undefined (reading 'length')` | Un `useQuery` par axe, dans une boucle : le nombre de hooks change quand la liste des axes arrive | S'ouvre |
| `/reseau-plantes-terroirs` | Écran d'erreur : `A <Select.Item /> must have a value prop that is not an empty string` | `<SelectItem value="">` (cause confirmée) | S'ouvre |
| `/graphe-relations` | Écran d'erreur : `.slice is not a function` | `bibliography.list` renvoie `{ entries, total }`, la page attendait un tableau (cause confirmée) | S'ouvre |
| `/terpene-profiles` | S'ouvre sur la base de test d'origine ; **plante dès qu'un profil existe** pour Basma, Latakia ou Perique : `toFixed is not a function` | Les colonnes `DECIMAL` arrivent en texte | S'ouvre |
| `/landraces` | S'ouvre sur la base de test d'origine ; **plante si `dominant_terpenes` contient des objets** (erreur React n° 31) | Colonne JSON affichée telle quelle | S'ouvre |
| `/recipe-network` | S'ouvre sur la base de test (3 recettes) ; **plante au-delà de 100 nœuds** : `node not found` (d3) | Nœuds coupés à 100 et liens coupés à 200, séparément : des liens visent des nœuds retirés | S'ouvre |

Les trois dernières passaient à vide dans la première version du test. Les lots A et B n'ayant pas changé leur logique depuis la mi-novembre (`git diff 7274cf5 40d35a4`), j'ai rendu le test réaliste jusqu'à reproduire la panne : onglets ouverts, une ligne « Basma » dans `landrace_terpene_profiles`, des objets dans `dominant_terpenes`, et un test unitaire à plus de 100 nœuds.

### Liens

| | Avant | Après |
|---|---|---|
| Adresses mortes dans les cinq fichiers surveillés | 15 (les 14 du 29.11 et `/accords`) | 0 |
| Redirigées vers une page existante | — | 5 |
| Entrées de menu retirées, en commentaire daté | — | 4 |
| Noms laissés affichés sans lien | — | 6 |
| Étapes de visite retirées | — | 0 |
| Redirections de `App.tsx` vers une adresse sans route (ajout) | 2 | 0 |
| Outils qui renvoyaient au hub, dont les cartes renvoient à eux (ajout) | 4 adresses, 7 cartes | 0 |

## Liens retirés ou redirigés

Règle suivie : un lien n'est redirigé que si le **même composant** existe à une autre adresse. Sinon l'entrée est retirée en commentaire, avec la date ; rien n'est effacé.

### Redirigés (5)

| Où | Adresse morte | Devient | Pourquoi sans ambiguïté |
|---|---|---|---|
| Menu, « Tabacs Niche » | `/tabacs-niche` | `/programmes-recherche/tabacs-niche` | Seule route du composant `TabacsNiche` |
| Visites, « Heatmap synergies » | `/heatmap-synergies` | `/synergies-heatmap` | Route du composant `SynergiesHeatmap`. `/matrice-synergies` existe aussi, c'est un autre composant : écarté |
| Visites, éditeur de formulation | `/editeur-formulation` | `/outils/editeur-formulation` | Route du composant `EditeurFormulation` |
| Visites, générateur (« IA ») | `/generateur-formule` | `/outils/generateur-formules` | Adresse du composant `GenerateurFormules`. Depuis l'ajout (3 ter), elle affiche bien la page, plus l'onglet du hub |
| Visites, « Accords » | `/accords` | `/accords-legacy` | Le composant `Accords` est à `/accords-legacy`. Depuis l'ajout (3 bis), `/accords` aboutit, mais sur `/recettes?tab=accords` : la visite se croirait à l'étape « Recettes » (ci-dessous). L'étape reste donc sur `/accords-legacy` |

Les quatre étapes de visite sont changées aux deux endroits qui les portent (`guidedTours.ts` et `GuidedNavigationContext.tsx`). Pour l'étape « Accords », j'ai écarté `/accords` et `/recettes?tab=accords` : la visite reconnaît une étape à son adresse sans la requête, et les deux mènent à `/recettes`, qui est l'adresse d'une autre étape.

Les pistes [H] du brief sont donc confirmées pour quatre des cinq. La cinquième, `/phylogenetique` pour `/classification-phylogenetique`, n'est pas appliquée : voir ci-dessous.

### Retirés du menu, en commentaire daté (4)

| Entrée | Adresse | Pourquoi |
|---|---|---|
| « Traditions Olfactives » (HUB) | `/traditions-olfactives` | Aucune route, aucune page de ce nom |
| « Timeline des Traditions » | `/timeline-civilisations` | Aucune route. Plusieurs frises existent ; aucune ne correspond sans ambiguïté |
| « Comparaison Genres » | `/comparaison-genres` | Aucune route, aucune page correspondante |
| « Classification Détaillée » | `/classification-phylogenetique` | Aucune route. `/phylogenetique` est déjà la première entrée de la même section : rediriger aurait fait deux entrées pour une page |

Pour remettre une entrée : retirer les deux barres du commentaire, une fois la route déclarée. Le test échouera tant qu'elle ne l'est pas.

### Nom affiché, sans lien (6)

| Où | Adresse morte | Maintenant |
|---|---|---|
| Sourcing | `/sourcing/uk`, `/sourcing/suisse`, `/sourcing/egypte`, `/sourcing/japon`, `/sourcing/maroc` | La carte du pays reste, avec son contenu ; le bouton « Voir le détail » n'apparaît que pour les pays qui ont une page (cannabis, colombie, france, inde, madagascar, north-america, tabac) |
| Fiche matière première, « Terroir lié » | `/terroirsmap` | Le nom du terroir reste affiché. Trois pages pouvaient convenir (`/terroirs/:id`, `/carte-terroirs`, `/terroirs?tab=carte`) : je n'ai pas choisi |

### Ajout du 06.12 — redirections de `App.tsx` (3 bis) et outils du hub (3 ter)

Tes deux hypothèses [H] sont vérifiées, et vraies.

**3 bis. Redirections vers une adresse sans route (2).** `RecettesHub`, servie à `/recettes`, lit l'onglet dans `?tab=` ; ses onglets s'appellent `liste`, `accords` et `formules`.

| Adresse | Menait à | Mène maintenant à | Vérifié dans Chromium |
|---|---|---|---|
| `/accords` | `/recettes-hub?tab=accords` — page introuvable | `/recettes?tab=accords` | Arrive sur `/recettes`, onglet « Accords » ouvert, console vide |
| `/formules-reference` | `/recettes-hub?tab=formules` — page introuvable | `/recettes?tab=formules` | Arrive sur `/recettes`, onglet « Formules de Référence » ouvert, console vide |

Plus aucune mention de `/recettes-hub` dans le code. La page complète `FormulesReference`, déclarée plus bas à la même adresse (l. 1008), reste masquée par la redirection, comme avant : tu as demandé de corriger la redirection, pas de la retirer.

**3 ter. Outils qui tournaient en rond (4).** Vérifié : les cartes des onglets du hub (`OutilsOverviewContent`, `CalculateurContent`, `FormulationContent`) renvoient à ces quatre adresses, que `App.tsx` redirigeait vers le hub. Sept cartes ramenaient ainsi à l'onglet d'où l'on venait. Les quatre pages existent ; trois n'étaient même plus importées dans `App.tsx`.

| Adresse (inchangée) | Menait à | Affiche maintenant | Comment la page est identifiée |
|---|---|---|---|
| `/calculateur` | `/outils-hub?tab=calculateurs` | `ProportionsCalculator` — « Calculateur de Proportions » | `docs/GUIDE_UTILISATION.md` et `docs/VERIFICATION_REPORT.md` : « Calculateur de Proportions (`/calculateur`) ». Aucun autre calculateur sans adresse |
| `/outils/dilution` | `/outils-hub?tab=calculateurs` | `DilutionCalculator` — « Calculateur de Dilution » | Titre de la page = titre de la carte du hub |
| `/outils/calculateur-cout` | `/outils-hub?tab=calculateurs` | `CalculateurCout` — « Calculateur de Coût » | Nom du fichier, titre de la page = titre de la carte |
| `/outils/generateur-formules` | `/outils-hub?tab=formulation` | `GenerateurFormules` — « Générateur de Formules IA » | Déjà déclarée à cette adresse, mais après la redirection |

- Aucune adresse renommée. Les quatre anciennes redirections restent dans `App.tsx`, en commentaire daté.
- Les quatre pages portent déjà leur en-tête et leur pied de page : je les ai déclarées sans le gabarit commun (`LazyRouteRaw`). L'ancienne déclaration de `GenerateurFormules`, sous `WithLayout`, affichait l'en-tête deux fois ; je l'ai vu sur la capture et corrigé dans la foulée, l'ancienne ligne restant en commentaire.
- `/outils` et `/outils-formulation` redirigent toujours vers le hub : c'est leur rôle. `/outils/editeur-formulation` affichait déjà sa page.
- **Conséquence visible.** Le menu (« Calculateur »), le pied de page, la page d'accueil et le méga-menu pointent vers `/calculateur` : ils ouvrent désormais le Calculateur de Proportions, plus l'onglet Calculateurs du hub. L'onglet reste accessible par `/outils-hub?tab=calculateurs`.

**4 bis.** Le test vérifie la cible de chaque `SimpleRedirect` de `App.tsx` (11 aujourd'hui) : route déclarée, et pas elle-même une redirection. Il vérifie aussi qu'aucune carte du hub des outils ne ramène au hub. J'ai contrôlé à la main que l'onglet nommé par chacune des 11 redirections existe dans son hub (`/gammes-hub`, `/recettes`, `/outils-hub`) ; le test, lui, ne regarde pas l'onglet, sauf pour les deux de l'ajout, ouvertes dans Chromium.

## Ce qui est fait, commit par commit

### Les tests d'abord (règle 9)

| Commit | Contenu | Intégration continue sur ce commit |
|---|---|---|
| `81751813` | Garde-fou : les 8 pages s'ouvrent dans Chromium ; échec sur tout écran d'erreur, toute exception, tout `console.error`. Le détail par page part dans `resume.json` (`pagesLotE0`). | Annulé par la poussée suivante ; résultat lu sur `961cdf88` : rouge, 5 pages |
| `b8dc1378` | `server/liens-internes.test.ts` et `server/test-support/client-routes.ts` ; workflow `liens-internes.yml`. | Rouge : 15 adresses |
| `961cdf88` | `server/pages-lot-e0.test.ts` : `protocols.getStats` rend un total et deux listes. Ajouté au test de fumée. | Rouge (fumée, garde-fou, liens) |

### Cinq pages qui plantent sur toute base

| Commit | Page | Correctif | Test |
|---|---|---|---|
| `55e73dcb` | `/protocoles` | `server/routers/protocols.ts` : `getStats` lit `[lignes]` une fois, plus deux. Le total, toujours à 0, est juste. | `pages-lot-e0.test.ts` ; garde-fou |
| `bb979605` | `/heatmap-correlations` | `strongest.value.toFixed(2)` | Garde-fou |
| `3b8e8161` | `/reseau-plantes-terroirs` | « Tous les pays » porte une valeur interne non vide ; le filtre reçoit toujours une chaîne vide, comme avant. | Garde-fou |
| `1342a584` | `/graphe-relations` | Lit `entries` dans la réponse. | Garde-fou |
| `402db706` | `/reseau-axes` | Un seul `trpc.useQueries` pour les références de tous les axes. Mêmes requêtes, même résultat. | Garde-fou |

### Trois pages qui ne plantent qu'avec certaines données

| Commit | Contenu |
|---|---|
| `8f593e8f` | Test, poussé avant les correctifs (rouge sur l'intégration continue : 3 pages). Le garde-fou ouvre chaque onglet et écrit, le temps du test, trois valeurs dans la base de test, puis les remet : `landrace_name = 'Basma'`, et deux formes de `dominant_terpenes` (liste d'objets, objet). `server/recipe-network.test.ts` : 150 recettes × 556 molécules. Le calcul du graphe est sorti de la page, sans changement, dans `client/src/lib/recipeNetwork.ts`, pour pouvoir le tester. |
| `fab5dcec` | `/recipe-network` : une recette entre dans le graphe avec ses molécules et ses liens, ou pas du tout. Plus aucun lien vers un nœud absent. Mêmes plafonds (100 nœuds, 200 liens). |
| `ee36d876` | `/recipe-network` : un encart dit que les liens sont tirés au hasard (règle 8). Voir « Ce qui reste ouvert ». |
| `58aa0fa3` | `/terpene-profiles` : `concentration_ppm` et `relative_abundance` sont converties en nombres à l'arrivée. Une valeur absente reste absente (« — »), elle ne devient pas 0. |
| `9d419a15` | `/landraces` : `formatTerpeneList` (`client/src/lib/terpeneList.ts`) met `dominant_terpenes` en texte, quelle que soit sa forme : texte, liste de noms, liste d'objets, objet, JSON écrit en texte. Les nombres sont recopiés, jamais interprétés. `server/terpene-list.test.ts`, 12 cas. |

### Liens

| Commit | Contenu |
|---|---|
| `b7bae307` | Menu : 1 entrée redirigée, 4 retirées en commentaire daté. |
| `a5bb20a8` | Visites guidées : 4 étapes redirigées, aux deux endroits. Aucune étape retirée. |
| `3a8ddd9b` | Sourcing : 5 pays sans lien. Fiche matière première : nom du terroir sans lien. |

### Déploiement automatique (facultatif)

| Commit | Contenu |
|---|---|
| `0d7cb4db` | Workflow « Image Docker » : nouveau travail « Déployer sur Render », après « Construire et publier », sur `main` seulement. Deux scripts dans `.github/scripts/`. `docs/DEPLOIEMENT.md`, étape 9. `server/render-deploy-hook.test.ts`. |

- **Sans le secret** `RENDER_DEPLOY_HOOK_URL` : le travail passe au vert sans rien faire.
- **Avec** : il attend que le garde-fou soit vert **sur le même commit**, puis appelle le hook avec `imgURL = ghcr.io/gadatheo-design/perfumum-research:sha-<commit>`, encodée. Garde-fou rouge, annulé ou introuvable : pas de déploiement, travail rouge.
- **Attendre le garde-fou s'est fait sans complication** : une boucle qui lit l'état du workflow `garde-fou-autonome.yml` pour ce commit (permission `actions: read`), 40 minutes au plus.
- **J'ai pris l'étiquette `sha-<commit>`**, pas `latest` : ce qui est déployé est exactement ce que le garde-fou a validé, et `/healthz` permet de le contrôler.
- L'adresse du hook n'est lue que par une variable d'environnement et n'est jamais affichée, pas plus que la réponse de Render (un test le vérifie).
- Conséquence à connaître : après un retour en arrière manuel, la prochaine modification de `main` redéploie la version la plus récente. C'est écrit dans le guide.

### Ajout du 06.12 (points 3 bis, 3 ter, 4 bis)

| Commit | Contenu | Intégration continue sur ce commit |
|---|---|---|
| `4741dc5f` | Tests, poussés avant les correctifs. `liens-internes` : cible de chaque `SimpleRedirect` ; cartes du hub des outils ajoutées aux fichiers surveillés ; aucune carte ne ramène au hub. Garde-fou : les deux redirections arrivent sur `/recettes`, onglet ouvert ; les quatre outils affichent leur page à leur adresse. | Rouge, comme attendu : 2 + 7 échecs (liens), 6 (garde-fou) |
| `4cdead5e` | `App.tsx` : `/accords` et `/formules-reference` visent `/recettes?tab=…`. Commentaire de l'étape « Accords » des visites mis à jour. | — |
| `f42d5e6d` | `App.tsx` : les quatre outils retrouvent leur page. Commentaires des visites et de `OutilsHub.tsx` mis à jour. | À lire sur la pull request |

### Rapport

| Commit | Contenu |
|---|---|
| `c51e3ec6`, puis celui de l'ajout | `docs/RAPPORT-LOT-E0.md` ; `CLAUDE.md` : lot E0 dans le tableau, et cinq notes (liens internes, redirections, pages du garde-fou, ce que rend la base, déploiement automatique). |

## Résultat de chaque vérification

Environnement : MySQL 8.0 dans un conteneur local, schéma du 14.11 et lignes synthétiques (`pnpm test:db:load`), Chromium, site construit par `pnpm build:standalone`.

| Vérification | Résultat |
|---|---|
| `pnpm check` | Vert |
| `pnpm test` | Vert : 122 fichiers, 1 682 tests réussis, 1 ignoré, comme avant le lot |
| `pnpm test:smoke` | Vert : 3 fichiers, 19 tests |
| `pnpm build:standalone` puis `pnpm test:standalone` | Vert : 46 tests, dont les 8 pages, les 2 redirections et les 4 outils |
| `server/liens-internes.test.ts` | Vert : 12 tests ; 0 adresse morte, 0 redirection sans page, 0 carte qui ramène au hub |
| Captures des 4 outils et des 2 redirections (essai à la main) | Pages attendues, un seul en-tête sur les 4 outils |
| `server/render-deploy-hook.test.ts` | Vert : 8 tests |
| Cibles des 5 redirections, ouvertes dans Chromium (essai à la main, non conservé) | Aucune erreur : `/programmes-recherche/tabacs-niche`, `/synergies-heatmap`, `/outils/editeur-formulation`, `/outils/generateur-formules`, `/accords-legacy`, et `/sourcing` |
| `attendre-garde-fou.sh`, lancé à la main sur le vrai dépôt | Commit vert (`3a8ddd9b`) : réussit. Commit rouge (`8f593e8f`) : échoue, « pas de déploiement ». Commit inconnu : échoue à la limite de temps |
| Intégration continue sur `3a8ddd9b` (avant le commit de déploiement) | Verte : garde-fou, liens internes, image, test de fumée |
| Intégration continue sur `c51e3ec6` (lot sans l'ajout) | Verte, tous les travaux ; « Déployer sur Render » sauté, comme prévu hors de `main` |
| Intégration continue sur le sommet de la branche | À lire sur la pull request |

Chaque test a été vu rouge avant son correctif, en local et sur l'intégration continue. Les chiffres ci-dessus sont ceux du sommet de la branche, ajout compris.

## Ce qui n'a pas pu être vérifié

- **La vraie base.** Tout est vérifié sur la base de test. Je ne sais pas quelles pages plantaient pour quelle raison en production le 16.11 : pour `/terpene-profiles`, `/landraces` et `/recipe-network`, j'ai reproduit *une* panne avec des données plausibles, pas forcément *la* panne observée.
- **La forme de `cannabis_landraces.dominant_terpenes`.** Le correctif accepte toutes les formes que j'ai pu imaginer. Si la colonne contient autre chose, la page ne plantera pas, mais l'affichage peut être pauvre. Requête n° 1.
- **Le déploiement automatique, de bout en bout.** Le travail ne s'exécute que sur `main`, avec le secret : il n'a jamais tourné. L'appel du hook est vérifié contre un faux serveur, pas contre Render.
- **La documentation de Render.** `render.com` est refusé par le réseau de la session : la page `render.com/docs/deploy-hooks` n'a pas été lue. Le nom du paramètre (`imgURL`) et son encodage viennent du brief et du guide existant. La contrainte « même dépôt d'images que le service, seule l'étiquette change » est citée de mémoire et signalée comme telle dans le guide.
- **Les visites guidées, jouées en entier.** J'ai ouvert chaque adresse cible ; je n'ai pas déroulé les visites étape par étape dans un navigateur.
- **Le fonctionnement des quatre outils.** Chacun s'ouvre à son adresse, avec son titre, sans erreur dans la console. Je n'ai lancé ni calcul de dilution, ni enregistrement de formule, ni export : ces pages n'étaient plus servies depuis longtemps, et le test ne prouve que leur ouverture.
- **L'aspect.** Les pages s'ouvrent sans erreur ; je n'ai pas jugé leur mise en page. Deux d'entre elles affichent deux en-têtes (ci-dessous).

## Ce qui reste ouvert

Relevé en passant, **non corrigé** (règle 11).

**Demande une décision de ta part**

1. **`/recipe-network` trace des liens tirés au hasard.** Le code d'origine le dit (« pour démonstration ») : recettes et molécules viennent de la base, les liens entre elles non. La page le dit maintenant ; elle ne plante plus. Reste à décider : la brancher sur la vraie composition des recettes, ou la garder ainsi.
2. *Réglé par l'ajout (3 bis)* : les deux redirections vers `/recettes-hub`.
3. *Réglé par l'ajout (3 ter)* : la page `GenerateurFormules` s'affiche.
4. **Le lien « Terroir lié »** de la fiche matière première : laquelle des trois pages veux-tu ?

**Pannes**

5. **`/landraces/:slug` (fiche d'une landrace) plante** : `percentage.toFixed` sur une colonne `DECIMAL`, et `dominant_terpenes` affichée telle quelle. Même famille que les deux correctifs du lot, autre page. Vue pendant les essais, hors des 8.
6. **`recipes.getStats` a le défaut de `protocols.getStats`** (une ligne à la place d'une liste). La page `CigarilloRecipes` s'en protège et affiche des zéros faux au lieu de planter.
7. **17 autres `<SelectItem value="">`**, dans `AdminOrphanMolecules`, `admin/EuropeanaExplorer`, `ImportCSVPreview`, `Gallery`, `CSVValidationImport`, `Plants`, `ParcoursOlfactif`. Chacun plante à l'ouverture de sa liste déroulante, ou de la page si la liste est rendue d'emblée.
8. **`server/terpene-enrichment.ts` écrit du texte simple dans la colonne JSON `dominant_terpenes`.** L'affichage le supporte désormais ; l'écriture reste à revoir.

**Routes et liens**

9. **`App.tsx` déclare huit adresses deux fois** (la première gagne) : `/inventaire`, `/outils/editeur-formulation`, `/formules-reference`, `/ifra`, `/chemotypes`, `/matieres-premieres`, `/raw-materials`, `/statistiques`. Deux cas à connaître : la page complète `FormulesReference` est masquée par la redirection vers l'onglet (voir 3 bis) ; la redirection de `/outils/editeur-formulation` vers le hub est masquée par la page, et ne sert donc à rien. `/san-andres/echantillon/new` est masquée par `/san-andres/echantillon/:id`.
10. **Le reste du client contient d'autres adresses mortes.** Un balayage de tout `client/src` donne environ 90 chaînes distinctes sans route. Beaucoup sont des fichiers statiques ou des tables de libellés ; parmi les vraies : `/accord/…`, `/accords/…`, `/plant/…`, `/varieties/…`, `/prototype/…`, `/terp-profiles/…`, `/references/…`, `/chimie`, cinq sous-pages de `/recherche-scientifique/`, et les mêmes `/sourcing/…` dans `SourcingHub`. Le test du lot ne surveille que les cinq fichiers du brief ; l'étendre est une ligne par fichier, une fois le plan du site arrêté.
11. **`PhylogeneticsHub.tsx`** n'a aucune route.
12. **Deux en-têtes** sur `/reseau-axes`, `/graphe-relations`, et aussi sur `/recettes` et `/outils-hub` (vu sur les captures de l'ajout) : la page porte son en-tête, et le gabarit `WithLayout` en ajoute un. Défaut général, à traiter avec le plan du site ; je ne l'ai corrigé que pour `GenerateurFormules`, dont je touchais la déclaration.

**Intégration continue**

13. **`pnpm test` ne tourne pas dans l'intégration continue** (`main.yml` ne le lance qu'avec le secret `CI_DATABASE_URL`). Le test des liens a donc son propre workflow. Les tests unitaires de ce lot (`recipe-network`, `terpene-list`, `render-deploy-hook`) ne sont lancés qu'à la main.
14. **`navigation-audit.yml`** (script Python) annonce 0 lien cassé : il ne lit ni `config/` ni `contexts/`. Le nouveau test le remplace pour ces fichiers ; je ne l'ai pas retiré.

**Consignes**

15. **La règle 2 de `CLAUDE.md` est dépassée** : elle demande de partir de `claude/charming-edison-6tnuvl` « tant que la pull request #2 n'est pas fusionnée », alors que `main` porte maintenant les lots A et B et que ce brief part de `main`. Je ne l'ai pas réécrite : c'est ta règle. J'ai seulement ajouté le lot E0 au tableau et quatre notes techniques.

**Vu en rendant les outils à leur adresse**

16. **La carte du hub qui mène à `/calculateur` s'appelle « Calculateur de Formule »** et annonce un équilibre des notes de tête, cœur et fond ; la page s'appelle « Calculateur de Proportions » et compose une formule de terpènes. Je n'ai changé ni l'une ni l'autre.
17. **Le Calculateur de Coût affiche des prix écrits dans le code** (`client/src/lib/moleculePrices.ts`, en dollars par kilo, sans source). La page ne dit pas d'où ils viennent (règle 8). Elle redevient visible avec cet ajout.
18. **Le test ne suit que `SimpleRedirect`.** `LegacyRedirect` est importé dans `App.tsx` mais n'y est pas utilisé ; s'il l'était, ses cibles ne seraient pas vérifiées.

## Requêtes à rejouer sur une copie de la vraie base

Lecture seule. Aucune n'est nécessaire au fonctionnement ; elles disent si les correctifs couvrent les données réelles.

**1. Forme de `dominant_terpenes`** (`/landraces`). Attendu : `ARRAY`, `OBJECT`, `STRING` ou `NULL`. Envoie-moi le résultat et deux ou trois valeurs si une forme surprend.

```sql
SELECT JSON_TYPE(dominant_terpenes) AS forme, COUNT(*) AS lignes
FROM cannabis_landraces
GROUP BY forme;

SELECT id, LEFT(CAST(dominant_terpenes AS CHAR), 200) AS extrait
FROM cannabis_landraces
WHERE dominant_terpenes IS NOT NULL
LIMIT 5;
```

**2. Profils de terpènes** (`/terpene-profiles`). La page présélectionne Basma, Latakia et Perique. Une ligne ici confirme que la panne reproduite était bien celle de la production.

```sql
SELECT landrace_name, COUNT(*) AS lignes,
       SUM(concentration_ppm IS NULL) AS sans_concentration,
       SUM(relative_abundance IS NULL) AS sans_abondance
FROM landrace_terpene_profiles
GROUP BY landrace_name
ORDER BY lignes DESC;
```

**3. Taille du graphe** (`/recipe-network`). Au-delà de 100 nœuds au total, la panne reproduite était celle de la production.

```sql
SELECT (SELECT COUNT(*) FROM recettes) AS recettes,
       (SELECT COUNT(*) FROM molecules) AS molecules;
```

**4. Protocoles** (`/protocoles`). Les nombres affichés en tête de page doivent correspondre.

```sql
SELECT COUNT(*) AS total FROM technical_protocols;
SELECT difficulty_level, COUNT(*) AS n FROM technical_protocols GROUP BY difficulty_level ORDER BY n DESC;
SELECT category, COUNT(*) AS n FROM technical_protocols WHERE category IS NOT NULL GROUP BY category ORDER BY n DESC;
```

Après déploiement, à contrôler à la main sur le site : les 8 pages, console du navigateur ouverte ; le menu (entrée « Tabacs Niche ») ; les visites guidées jusqu'aux étapes « Accords », « Heatmap synergies », éditeur et générateur ; la page Sourcing.
