# Rapport du lot E0 — réparations visibles, sans attendre le plan du site

État au 06.12.2026, ajout du même jour compris (points 3 bis, 3 ter et 4 bis). **La suite du 06.12 (après la fusion de la pull request #4) est en fin de rapport, section « Suite du 06.12 ».** Branche `claude/ecstatic-thompson-un2jx4`, partie de `main` (`40d35a4e`, le commit qui tourne sur Render). Aucune donnée modifiée, aucune migration, aucune connexion à la production ni à un service Manus. L'organisation du menu n'est pas touchée, hors les cinq entrées mortes. `client/src/App.tsx` n'est touché que pour l'ajout : deux cibles de redirection et quatre routes d'outils.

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

> Suite du 06.12 : les points 1, 4, 5, 6, 7, 8, 13, 15, 16 et 17 ont reçu une décision et sont traités (voir « Suite du 06.12 »). Les points 9 à 12 attendent le plan du site. La liste ci-dessous est laissée telle qu'elle était à la fusion.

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

## Suite du 06.12

Après la fusion de la pull request #4. Nouvelle série de commits sur `claude/ecstatic-thompson-un2jx4`, repartie de `main` (`0e0acc58`). Aucune donnée modifiée, aucune migration, aucune connexion à la production ni à un service Manus. `client/src/App.tsx` et `client/src/config/navigationConfig.ts` ne sont pas touchés (la session du lot E y travaille).

### L'essentiel

- **Les 10 adresses relevées par la session du lot E plantaient bien, plus deux.** Avec la fiche d'une landrace (point 5), 12 adresses sont entrées au garde-fou ; toutes échouaient avant correctif, toutes passent maintenant. La treizième panne est une trouvaille du garde-fou : l'onglet « Pyrfume » de la fiche molécule affichait son écran d'erreur.
- **Les points 5, 6, 7 et 8 sont corrigés**, chacun avec son test poussé d'abord. Pour le point 8, j'ai aussi empêché l'enrichissement de remplacer une valeur déjà enregistrée : dis-moi si tu préfères qu'il la remplace.
- **`/recipe-network` montre la vraie composition des recettes.** Les deux tables de liaison servent à la fiche recette, qui les réunit ; le graphe fait exactement de même. Je n'ai pas tranché entre elles (voir « Les deux tables de composition »).
- **Les quatre décisions de présentation sont appliquées** : « Terroir lié » mène à la fiche du terroir, la carte du hub s'appelle « Calculateur de Proportions », le Calculateur de coût dit d'où viennent ses prix, la règle 2 de `CLAUDE.md` dit « partir de `main` ».
- **`pnpm test` tourne dans l'intégration continue à chaque poussée**, sur une base MySQL jetable.
- **Deux corrections auraient demandé `App.tsx`** et ne sont pas faites : `/recette/:id` et `/admin/liaison-cigarillos-molecules` sont déclarées hors de la mise en page commune, sans en-tête ni pied de page (voir « Travail en parallèle »).

### Réponses reçues, et ce qu'elles changent

| Requête | Réponse (copie du 14.11, base en ligne identique au 04.12) | Conséquence |
|---|---|---|
| 1. `dominant_terpenes` | 14 lignes, toutes des objets « nom → nombre entier » ; 7 noms ; unité inconnue | L'affichage du lot E0 couvre cette forme : « myrcene (45) », sans unité. La fiche d'une landrace l'utilise maintenant aussi. Le garde-fou rend cette forme (une ligne de la base de test la porte le temps du test). L'enrichissement écrit la même forme (point 8). |
| 2. `landrace_terpene_profiles` | 38 lignes, Basma 4, Latakia 4, Perique 5, aucune valeur absente | La panne reproduite était celle de la production. Rien à changer. |
| 3. 492 recettes, 7 473 molécules | Même conclusion | Avec la vraie composition, la page ne charge plus ces deux listes entières : le serveur rend l'échantillon. |
| 4. `technical_protocols` | 11 lignes ; 4 niveaux, 8 catégories | Rien à changer. |

### Décisions appliquées

| Point | Décision | Fait |
|---|---|---|
| 1 | `/recipe-network` sur la vraie composition | Oui. Détail ci-dessous. |
| 4 | « Terroir lié » → `/terroirs/:id` si l'identifiant est connu | Oui. Sinon le nom, sans lien. |
| 5 | Corriger `/landraces/:slug` | Oui, test d'abord (garde-fou). |
| 6 | Corriger `recipes.getStats` | Oui, test d'abord. |
| 7 | Corriger les 17 `<SelectItem value="">` | Oui, test d'abord. 17 entrées, 7 fichiers. |
| 8 | L'écriture ne produit plus que du JSON, sans toucher aux lignes existantes | Oui, test d'abord. |
| 13 | `pnpm test` dans l'intégration continue | Oui : workflow « Tests (pnpm test) ». |
| 15 | Règle 2 : « partir de `main` » | Oui. J'ai gardé « ne rien pousser sur `main`, ne pas fusionner soi-même » et retiré la phrase sur Manus, dépassée. |
| 16 | Carte du hub alignée sur la page | Oui : « Calculateur de Proportions ». |
| 17 | Encart du Calculateur de coût | Oui, avec ta phrase. |
| 9, 10, 11, 12 | Attendent le plan du site | Non touchés. |

Les points 2, 3, 14 et 18 de l'ancienne liste n'ont pas reçu de décision : ils restent ouverts, inchangés.

### Les deux tables de composition

La fiche recette (`recette.getById`, `getRecetteWithRelations` dans `server/db/recettes.ts`) lit **les deux** tables : toutes les lignes de `molecules_recettes`, puis celles de `recette_molecules` dont la molécule n'est pas déjà dans la première. Les deux servent donc. Je n'ai pas tranché : le graphe applique la même règle que la fiche, par la même logique (`shared/recipeNetwork.ts`), et un test vérifie sur la base de test que le graphe et la fiche montrent les mêmes molécules pour chaque recette.

À savoir, sans que j'y aie touché :

- `getMoleculesByRecette` (même fichier) ne lit que `molecules_recettes`. Les écrans qui passent par elle ne voient pas les 406 lignes de `recette_molecules`.
- Dans `molecules_recettes`, la proportion est un `DECIMAL(5,2)` et le rôle une liste fermée (tête, cœur, fond) ; dans `recette_molecules`, la proportion est un entier et le rôle un texte libre. L'encart ne donne pas d'unité à la proportion de la seconde : tu ne me l'as pas donnée.

Ce que fait la page :

- Le serveur (`recette.getNetwork`) rend au plus 100 nœuds et 200 liens. Les recettes sont prises dans l'ordre de leur identifiant ; une recette entre avec toute sa composition, ou pas du tout ; une recette trop grande pour tenir est passée, les suivantes sont essayées.
- L'épaisseur du trait suit la proportion enregistrée (trait le plus fin quand elle ne l'est pas). Au survol d'une molécule, « Utilisée dans N recettes » compte toutes les recettes de la base, pas seulement celles du graphe.
- L'encart est devenu : « **Liens importés de la base.** Chaque lien est une ligne de composition d'une recette, lue dans les tables `molecules_recettes` (N liens) et `recette_molecules` (M liens de plus, pour les couples que la première ne connaît pas), réunies comme sur la fiche de la recette. » Suit le nombre de recettes qui ont une composition, sur le total, et ce que le graphe en montre.
- Une recette sans composition n'apparaît pas dans le graphe : l'encart donne leur nombre par différence.

### Pannes : avant / après

« Avant » : garde-fou sur `main` (`0e0acc58`), base de test, avant tout correctif. « Après » : même garde-fou, tête de branche.

| Adresse | Avant | Cause | Après |
|---|---|---|---|
| `/inventory-dashboard`, `/tableau-inventaire`, `/stock-dashboard` | « toFixed is not a function » | `SUM()` d'une colonne `DECIMAL` reçu en texte | S'ouvre, console vide |
| `/ms-spectra`, `/spectres-masse`, `/mass-spectrometry` | « Cannot read properties of undefined (reading 'sort') » | `spectrum_data` sans `peaks` (la base de test sème `[]`) | S'ouvre ; « Aucun pic enregistré pour ce spectre. » |
| `/recette/1` | « proportion.toFixed is not a function » | `proportion` `DECIMAL` reçue en texte, cinq endroits | S'ouvre, console vide |
| `/galerie`, `/gallery` | « A `<Select.Item />` must have a value prop that is not an empty string » | Trois entrées à valeur vide | S'ouvre, console vide |
| `/admin/liaison-cigarillos-molecules` | « g.map is not a function » | La première ligne rendue à la place de la liste | S'ouvre ; les trois compteurs, qui affichaient toujours 0, sont justes |
| `/molecule/1` | Trois réponses 500 de `getPubChemLiterature` ; écran d'erreur dans l'onglet « Pyrfume » | Échec de `fetch` non rattrapé ; hook placé après un retour anticipé | Une réponse 503 typée ; l'onglet Publications dit « PubChem est injoignable pour le moment… » ; l'onglet Pyrfume s'ouvre |
| `/landraces/slug-1` | Erreur React 31 (objet affiché tel quel) | Colonne JSON affichée telle quelle ; `percentage` `DECIMAL` reçue en texte | S'ouvre, console vide |

**PubChem.** La procédure répond `SERVICE_UNAVAILABLE` (503), comme le géocodage quand Nominatim est injoignable, et non `PRECONDITION_FAILED` : dans le code, ce dernier veut dire « fonction non configurée sur cette installation » et la page affiche alors « service désactivé », ce qui serait faux ici. Sont traités comme « injoignable » : réseau coupé, délai dépassé, et une réponse 5xx ou 429 de PubChem ou de PubMed. Une réponse 404 (molécule sans publication chez PubChem) reste une liste vide. Le navigateur ne redemande plus trois fois.

Le navigateur écrit toujours deux lignes dans sa console pour cette réponse 503 (la réponse elle-même, et le journal des erreurs de requête du client, `client/src/main.tsx`). Le garde-fou admet ces deux lignes-là pour cette page, et exige en échange que la page affiche le message. Je n'ai pas modifié le journal du client : il vaut pour toutes les pages.

### Ce qui est fait, commit par commit

**Les tests d'abord (règle 9), poussés avant tout correctif**

| Commit | Contenu | Résultat avant correctif |
|---|---|---|
| `04b6cf2` | 12 adresses ajoutées à `CRASH_PAGES` ; erreur attendue et message exigé pour `/molecule/1` ; une réponse en erreur est nommée par sa procédure | 12 échecs sur 58 |
| `0b94410` | `server/select-item-vide.test.ts` : aucun `<SelectItem value="">` dans `client/src` | Échec : 17 trouvés |
| `4a5ca51` | `server/pubchem-injoignable.test.ts` : erreur typée, 404 = liste vide, cas nominal | 4 échecs sur 6 |
| `6c67c44` | `server/recipe-network.test.ts` réécrit : réunion des deux tables, plafonds, recette entière ou absente, proportion sur le lien | Échec (module absent) |
| `a20266b` | `server/pages-lot-e0.test.ts` (base de test) : `recipes.getStats`, `cigarilloMoleculeLinks.list` et `.stats`, `getInventoryStats`, `recette.getNetwork` contre la fiche, enrichissement des landraces ; `server/terpene-enrichment-json.test.ts` et `server/valeurs-de-la-base.test.ts` (sans base) | 6 échecs sur 8, plus deux fichiers en échec. MySQL 8 refuse le texte écrit par l'enrichissement (`ER_INVALID_JSON_TEXT`) |

**Pannes**

| Commit | Contenu |
|---|---|
| `d6351fc` | `/ms-spectra` : `spectrumPeaks()` (`client/src/lib/msSpectrum.ts`) ; `decimalToNumber` et `formatDecimal` (`client/src/lib/decimal.ts`). Le pic de base n'était jamais signalé (texte comparé à un nombre) : il l'est. |
| `bf5b82a` | `/inventory-dashboard` : `getInventoryStats` rend des nombres ; la page ne suppose plus le type. |
| `5729e48` | `/recette/:id` : cinq `.toFixed()` passent par `formatDecimal`. |
| `d1e74a9` | `/landraces/:slug` (point 5) : `formatTerpeneList` pour la colonne JSON ; pourcentages convertis à l'entrée du radar. |
| `31307fe` | `recipes.getStats` (point 6) rend des listes. |
| `064ba7c` | `/admin/liaison-cigarillos-molecules` : `list` rend la liste, `stats` les vrais décomptes. |
| `74a4087` | `/molecule/:id` : `getPubChemLiterature` répond `SERVICE_UNAVAILABLE` ; la fiche le dit et ne retente pas. |
| `3e86433` | `/molecule/:id` : l'onglet Pyrfume ne plante plus (ordre des hooks). |
| `824a4f3` | Point 7 : 17 entrées, 7 fichiers, valeur sentinelle commune (`client/src/lib/selectEmptyValue.ts`). |

**Décisions**

| Commit | Contenu |
|---|---|
| `e2f6c20` | `/recipe-network` sur la composition enregistrée : `shared/recipeNetwork.ts`, `getRecipeCompositionNetwork`, `recette.getNetwork`, page et encart. `client/src/lib/recipeNetwork.ts` (liens au hasard) est remplacé. |
| `7d79e65` | Point 8 : `dominantTerpenesJson()` ; la colonne n'est écrite que si elle est vide. |
| `1ae489e` | « Terroir lié » → `/terroirs/:id`. |
| `a8402f6` | Carte du hub : « Calculateur de Proportions ». |
| `2dbaa5d` | Encart du Calculateur de coût. |
| `462293d` | `.github/workflows/tests.yml` : `pnpm test` à chaque poussée. |
| `2c409c9` | Garde-fou : une page déclarée hors de la mise en page commune est vérifiée sur son texte, et notée dans le résumé. |
| (ce commit) | Ce rapport ; `CLAUDE.md` : règle 2, tableau des lots, quatre notes (DECIMAL, listes déroulantes, source externe injoignable, intégration continue). |

**Point 8, précisément.** L'enrichissement (`landraces.enrichTerpenes`, réservé aux comptes connectés) écrivait « Myrcene (45.0%), … » dans une colonne JSON. Sur MySQL 8, l'écriture est refusée : la mutation échouait donc à la première landrace sans terpènes dont le nom figure dans la table du code, **après** avoir inséré ses lignes dans `landrace_terpenes`. Elle écrit maintenant `{"Myrcene":45,"β-Caryophyllene":18,…}` : les cinq premiers terpènes du profil, en pour cent entiers. Deux choix à valider :

- la colonne n'est écrite que si elle est vide (`AND dominant_terpenes IS NULL`). Avant, une landrace sans ligne dans `landrace_terpenes` mais avec une valeur importée aurait vu cette valeur remplacée par un profil du code, sans archive (règle 7) ;
- les noms sont ceux de la table du code (« Myrcene », « β-Caryophyllene »), pas ceux des 14 lignes existantes (« myrcene », « caryophyllene »). Je n'ai pas renommé : ce serait interpréter.

### Résultat de chaque vérification

Environnement : MySQL 8.0 dans un conteneur local, schéma du 14.11 et lignes synthétiques (`pnpm test:db:load`), Chromium, site construit par `pnpm build:standalone`.

| Vérification | Résultat |
|---|---|
| Garde-fou avant correctif (`04b6cf2`) | 12 échecs, 46 réussites sur 58 : les 12 adresses, et elles seules |
| `pnpm check` | Vert |
| `pnpm test` | Vert : 126 fichiers, 1 719 tests réussis, 1 ignoré (122 fichiers et 1 682 tests avant la suite) |
| `pnpm test:smoke` | Vert : 3 fichiers, 26 tests (19 avant la suite) |
| `pnpm build:standalone` puis `pnpm test:standalone` | Vert : 58 tests, dont les 20 pages réparées (8 du lot, 12 de la suite), les 2 redirections et les 4 outils |
| `server/liens-internes.test.ts` | Vert (compris dans `pnpm test`) : le lien « Terroir lié » mène à une route déclarée |
| Intégration continue sur la tête de branche (`41c1131`, pull request #6) | Verte : types, construction, `pnpm test` (nouveau workflow, première exécution), test de fumée, garde-fou, liens internes, image Docker. « Déployer sur Render » est ignoré hors de `main`, comme prévu |

Captures d'écran du garde-fou relues pour `/admin/liaison-cigarillos-molecules` (compteurs à 3, trois liaisons), `/recipe-network` et `/molecule/1`.

### Ce qui n'a pas pu être vérifié

- **Aucune des 12 adresses n'a été ouverte sur les vraies données.** La base de test a 3 lignes par table. Les requêtes ci-dessous disent si les correctifs couvrent les données réelles.
- **Le graphe sur 4 732 liens** n'est vérifié que par un test sans base (480 recettes de 9 molécules, de même ordre de grandeur) : plafonds tenus, aucun lien sans nœud. Son aspect avec les vraies proportions n'a pas été vu.
- **PubChem joignable.** Le réseau de la session et celui du garde-fou sont coupés : le cas nominal n'est couvert que par un test où `fetch` est remplacé. Sur le site, une fiche molécule avec un identifiant PubChem doit montrer ses articles.
- **Le workflow « Tests (pnpm test) »** n'a tourné que sur cette branche, où il est vert (voir le tableau) ; il n'a pas encore tourné sur `main`.
- **L'enrichissement sur TiDB.** Le test tourne sur MySQL 8 ; TiDB valide aussi les colonnes JSON, je ne l'ai pas essayé.
- **Les 14 autres listes déroulantes** (hors `/galerie`) ne sont vérifiées que par le test statique et les types : je n'ai pas ouvert chacune dans Chromium. Plusieurs sont derrière un fichier à importer ou un formulaire.

### Travail en parallèle : ce que je n'ai pas fait

`client/src/App.tsx` et `client/src/config/navigationConfig.ts` ne sont pas modifiés. Deux corrections les auraient demandés :

1. **`/recette/:id` s'affiche sans en-tête ni pied de page une fois la recette chargée.** La route est déclarée par un `<Route>` nu ; la page ne porte son en-tête que pendant le chargement et quand la recette est introuvable. Vu parce que le garde-fou cherchait `<main>`.
2. **`/admin/liaison-cigarillos-molecules` s'affiche sans en-tête ni pied de page** : `<Route>` nu également, et la page n'en porte pas.

Le garde-fou les vérifie sur leur texte et note `miseEnPageCommune: false` dans son résumé. Les deux relèvent des en-têtes, donc du lot E.

Risque de conflit à la fusion avec le lot E : `CLAUDE.md` (je change la règle 2, trois lignes du tableau des lots, je complète une note et j'en ajoute trois) et `server/standalone-garde-fou.test.ts`, si le lot E y ajoute des pages.

### Ce qui reste ouvert

**Inchangé depuis le rapport du lot E0** : points 2, 3, 9, 10, 11, 12, 14 et 18.

**Relevé pendant cette suite, sans corriger (règle 11)**

19. **La même faute « une ligne prise pour la liste »** existe dans `server/routers/research.ts` (lignes 863 et 880) et `server/routers/smiles-cas-enrichment.ts` (lignes 92 et 173) : le résultat est déjà la liste des lignes, et le code prend encore `[0]`. Je n'ai pas cherché quelles pages en dépendent.
20. **`landrace_terpenes.percentage` : l'unité n'est pas sûre.** L'enrichissement y écrit une fraction (0.45), la fiche l'affiche suivie de « % » (« 0.5% »). La base de test ne dit pas ce que contiennent les vraies lignes (requête 4).
21. **Les profils de l'enrichissement sont écrits dans le code, sans source** (`PROFILES`, `REGIONAL`). Ni la fiche ni la liste ne disent que ces terpènes ne sont pas des mesures (règle 8).
22. **Le tableau d'inventaire additionne les prix de toutes les devises** et affiche le total en « CHF » (requête 3).
23. **La page des liaisons cigarillos annonce « 32 recettes cigarillos »** en dur dans son texte, à côté du vrai décompte.
24. **L'infobulle du graphe des recettes écrit le nom de la recette ou de la molécule comme du HTML** (`tooltip.html`). Un nom contenant des balises serait interprété. Déjà vrai avant ; les noms viennent de la base.
25. **`main.yml` garde son travail « Integration Tests (CI database) »**, qui ne fait rien sans le secret `CI_DATABASE_URL`. Le nouveau workflow le remplace de fait ; je ne l'ai pas retiré.
26. **Fiche molécule : les 18 onglets se chevauchent sur deux rangées, et le fil d'Ariane est affiché deux fois** (capture du garde-fou, fenêtre de 1 280 points). Présentation, pas panne.
27. **Les lignes `[API Query Error]` de la console** : toute erreur de requête, même attendue et typée, est écrite par `console.error` (`client/src/main.tsx`). C'est ce qui oblige le garde-fou à une liste d'erreurs attendues.

### Requêtes à rejouer sur une copie de la vraie base

Lecture seule. Elles disent si les correctifs de cette suite couvrent les données réelles.

**1. Forme de `ms_spectra.spectrum_data`** (`/ms-spectra`). Attendu : `OBJECT` avec des pics. Toute autre ligne affichera « Aucun pic enregistré ».

```sql
SELECT JSON_TYPE(spectrum_data) AS forme,
       JSON_CONTAINS_PATH(spectrum_data, 'one', '$.peaks') AS a_des_pics,
       JSON_TYPE(JSON_EXTRACT(spectrum_data, '$.peaks[0].mz')) AS type_du_mz,
       COUNT(*) AS lignes
FROM ms_spectra
GROUP BY forme, a_des_pics, type_du_mz;
```

**2. Les deux tables de composition** (`/recipe-network`, fiche recette). Dit combien de couples sont communs, l'étendue des proportions de chaque table (donc leur unité), et si une recette est trop grande pour entrer dans le graphe (plus de 99 molécules ou plus de 200 liens).

```sql
SELECT COUNT(*) AS couples_communs
FROM recette_molecules rm
JOIN molecules_recettes mr ON mr.recette_id = rm.recette_id AND mr.molecule_id = rm.molecule_id;

SELECT 'molecules_recettes' AS source, COUNT(*) AS lignes, COUNT(DISTINCT recette_id) AS recettes,
       MIN(proportion) AS proportion_min, MAX(proportion) AS proportion_max, SUM(proportion IS NULL) AS sans_proportion
FROM molecules_recettes
UNION ALL
SELECT 'recette_molecules', COUNT(*), COUNT(DISTINCT recette_id),
       MIN(proportion), MAX(proportion), SUM(proportion IS NULL)
FROM recette_molecules;

SELECT recette_id, COUNT(*) AS molecules
FROM (SELECT recette_id, molecule_id FROM molecules_recettes
      UNION
      SELECT recette_id, molecule_id FROM recette_molecules) composition
GROUP BY recette_id
ORDER BY molecules DESC
LIMIT 5;
```

**3. Devises de l'inventaire** (`/inventory-dashboard`). Plus d'une ligne : le total « CHF » additionne des devises différentes.

```sql
SELECT currency, COUNT(*) AS entrees, SUM(price) AS total FROM inventory_entries GROUP BY currency;
```

**4. Terpènes des landraces** (`/landraces/:slug`, enrichissement). La première dit l'échelle de `percentage` (fraction ou pour cent) ; la seconde, combien de landraces l'enrichissement compléterait, et combien garderaient leur valeur.

```sql
SELECT COUNT(*) AS lignes, MIN(percentage) AS minimum, MAX(percentage) AS maximum,
       SUM(percentage IS NULL) AS sans_valeur
FROM landrace_terpenes;

SELECT COUNT(*) AS landraces,
       SUM(t.landrace_id IS NULL) AS sans_terpenes,
       SUM(t.landrace_id IS NULL AND l.dominant_terpenes IS NULL) AS sans_terpenes_ni_dominants,
       SUM(t.landrace_id IS NULL AND l.dominant_terpenes IS NOT NULL) AS sans_terpenes_mais_dominants
FROM cannabis_landraces l
LEFT JOIN (SELECT DISTINCT landrace_id FROM landrace_terpenes) t ON t.landrace_id = l.id;
```

**5. Liaisons cigarillos** (`/admin/liaison-cigarillos-molecules`, recettes de cigarillos). Les nombres affichés en tête des deux pages doivent correspondre.

```sql
SELECT COUNT(*) AS liaisons, COUNT(DISTINCT cigarillo_recipe_id) AS recettes, COUNT(DISTINCT molecule_id) AS molecules
FROM cigarillo_molecule_links;
SELECT COUNT(*) AS recettes, COUNT(DISTINCT collection) AS collections,
       SUM(difficulty_level = 'expert') AS expert
FROM cigarillo_recipes;
```

Après déploiement, à contrôler à la main sur le site, console du navigateur ouverte : les 12 adresses du tableau ; l'onglet Publications et l'onglet Pyrfume d'une fiche molécule ; `/recipe-network` (l'encart, et une recette comparée à sa fiche) ; la liste « Catégorie » de `/galerie` ; le lien « Terroir lié » d'une fiche matière première ; la carte « Calculateur de Proportions » du hub des outils.
