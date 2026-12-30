# Rapport du lot D2a — l'administration n'invente plus rien (30.12)

Branche `claude/lot-d2a-administration`, partie de `main` (`e1591c5`, lot V1 compris). Pull request en brouillon « Lot D2a — administration : ne plus rien inventer ». Aucune migration. **Rien n'est écrit dans la vraie base** : un script, que Ted lance après le déploiement. Ni fusion, ni déploiement.

## En bref

- Les boutons qui écrivaient des valeurs sans source sont partis, avec leur code.
- Un script vide les volatilités et intensités calculées, et corrige les masses molaires fausses sur deux témoins.
- Une valeur vide s'affiche « non renseigné » ; une valeur qui reste porte « sans source ».
- Une molécule ou une plante ne se supprime plus tant qu'une ligne la cite. La fenêtre donne la liste.
- Douze pages sont retirées ; chaque adresse mène en un saut à une page qui reste.
- Une seule échelle ABSORBE, à huit axes. « Terreux » n'y vaut plus 0.
- Le fichier du vocabulaire accepte une colonne `categorie_voulue`.

## Les étapes de Ted, dans l'ordre

1. **Sauvegarder** la base, comme d'habitude.
2. **Fusionner** la pull request, puis attendre la **mise en ligne**.
3. Dans « Shell », sur Render, lire la liste (n'écrit rien) :

   ```bash
   cd /app && node deploy/nettoyage/d2-valeurs-calculees.mjs --liste
   ```

4. Comparer aux repères de la copie du 29.12. Un écart de quelques fiches s'explique si des molécules ont changé depuis ; un écart plus grand : s'arrêter.

   | 7 431 molécules | Calculées | Autres | Déjà vides |
   |---|---|---|---|
   | volatilité | 7 312 | 58 | 61 |
   | intensité | 7 221 | 147 | 63 |

   Masses : 222 calculées, dont 76 justes, 127 à corriger (119 + 8), 19 à vider (4 + 8 + 7). 27 autres masses fausses sont listées à part.

5. Écrire :

   ```bash
   cd /app && node deploy/nettoyage/d2-valeurs-calculees.mjs --appliquer
   ```

6. **Vider le cache** : `/admin/services`, bouton « Vider ». Sans cela, une fiche déjà lue montre l'ancienne valeur pendant cinq minutes.
7. Au choix, après lecture de la liste : `--appliquer --toutes` vide aussi les volatilités et intensités que le calcul n'explique pas ; `--appliquer --autres-masses` corrige aussi les 27 autres masses.

Pour revenir en arrière : chaque fiche est entière dans `archive_valeurs`, origine « administration-D2a », avant l'écriture.

## Commit par commit

| Commit | Contenu |
|---|---|
| `8d30566` Tests d'abord | Poussé en échec : la suppression qui laisse des liens, « Terreux » à 0, le 50 par défaut |
| `4854d9e` Le script | `d2-valeurs-calculees.mjs`, la lecture d'une formule (`formule-chimique.mjs`), les masses du dictionnaire copiées dans `n3-defauts.mjs`. Les valeurs de contrôle ont été relevées sur le code du serveur avant son retrait |
| `9555b07` Les boutons | « Enrichir », les quatre gammes, les deux onglets de liaison automatique, leurs six procédures et leurs fonctions. « Suggestions de synergies » rejoint les autres outils |
| `09f7800` La suppression | `server/db/citationsFiche.ts`, d'après `references.json`, embarqué à la construction ; la fenêtre et sa liste |
| `b7e60f6` Les pages | « Non renseigné », « sans source », axes non tracés, « Même classe chimique » |
| `6dbdab9` ABSORBE | `shared/absorbe.ts` ; « Sept registres olfactifs » |
| `e3221b9` Les douze pages | Le plan du site, ses trois fichiers dérivés, les composants et les procédures que plus rien n'appelle |
| `6b2cc76` Le vocabulaire | `categorie_voulue` |
| `2c75920` Le chemin d'essai | `server/lot-d2a-garde-fou.test.ts`, inventaires refaits |

Le dernier commit porte ce rapport et `CLAUDE.md`.

## Ce qui s'écarte du brief, ou le précise

1. **Le plan du site gagne sept lignes.** Les six pages de sourcing et « Gestion du projet » n'y figuraient que comme adresse canonique d'une ancienne adresse. Pour que la canonique redirige aussi, elle a maintenant sa ligne.
2. **« Même classe chimique » ne s'affiche pas non plus sous « other »** : ce n'est pas une classe.
3. **`ComparaisonMolecules` dit aussi « complexité non renseignée ».** Cette colonne n'a pas d'autre changement.
4. **Une valeur « sans source » n'a ni unité ni jauge** : deux échelles y sont mêlées (0–10 et 0–100).
5. **`/methodologie/absorbe` lit aussi la liste unique** des huit axes ; elle l'écrivait à la main, dans le même ordre.
6. **Une procédure des pages retirées reste** quand une autre page la lit : `molecules.getBatchEnrichStats` (`/admin/completude`), `orphanMolecules.*`, et l'enrichissement d'une plante ou d'une matière depuis sa fiche.

## Les nombres changés dans les tests

| Test | Avant | Après | Raison |
|---|---|---|---|
| Lignes du plan du site | 499 | 506 | les sept adresses canoniques ci-dessus |
| Lignes « retirer » | 1 | 20 | 12 pages, et l'autre adresse de sept d'entre elles |
| Lignes « à trancher » | 37 | 36 | l'échelle ABSORBE est tranchée |
| Menu d'administration (trois tests) | 10 | 9 | la file de révision |
| Outils déplacés sous `/admin` au lot E | 51 | 44 | sept sont retirés |
| Adresses publiques renommées | 69 | 70 | « Sept registres olfactifs » (« Projet et sources » : 11 → 12) |

`Sourcing.tsx` quitte `SOURCES` (`server/liens-internes.test.ts`). `dessin-heritage.ts` perd les six fichiers de sourcing. Les 84 lignes « rediriger » ne changent pas.

## Les chemins qui effacent une molécule ou une plante

| Chemin | État |
|---|---|
| `moleculesAdmin.delete`, `plantsAdmin.delete`, `plants.delete` | Passent par `supprimerFiche()` : refus tant qu'une ligne cite la fiche, archive, puis retrait, dans une transaction |
| `duplicates.ts` (`mergeMolecules`, `mergePlants`), `moleculeManager.ts` (deux fusions), `server/data-cleanup.ts` (`mergeDuplicates`) | Refusaient déjà (lots N1 et N2) |
| Routeur `data-cleanup.ts` (`reclassifyToRawMaterial`, `reclassifyAllBatch`, `deleteMisclassified`) | Refusaient déjà (lot N2) |

Journaux tenus à part, qui n'empêchent rien : `analytics_events`, `modification_history`, `descriptor_link_audit_log`, `fusions`, `nettoyage_cles`.

## Le chemin d'essai

1. `/admin` : neuf entrées au menu, plus de « Enrichir », plus de gammes.
2. `/admin/molecules`, supprimer le linalol : refus, avec la liste de ce qui le cite (repère : 1 709 lignes, 33 tables).
3. `/comparaison-molecules`, éthanol (2053402) et saccharose (2053437, « sucrose ») : aujourd'hui, volatilités 63 et 68. Après le script : « non renseigné », et aucun axe à 50.
4. `/molecules/90033` (2-heptanone), onglet « Données scientifiques » : 142 g/mol aujourd'hui, 114 après le script et le cache vidé.
5. `/admin/liaisons` : deux onglets, « Vue d'ensemble » et « Outils ».
6. `/admin/sourcing/france` et `/admin/sourcing/reseau` mènent au sourcing ; `/admin/classification-review` au tableau de bord ; `/admin/gestion` aux services, où se trouve le cache.
7. `/methodologie/echelle-absorbe-8-axes`, C4 : Terreux, 9/10. `/methodologie/echelle-absorbe` mène à « Sept registres olfactifs ».

Rejoué dans Chromium, à 380 et 1440 px, sur des fiches inventées qui portent ces cas.

## Vérifications

Toutes jouées après le dernier changement du code du site et des scripts. Après elles, seuls ont changé un nombre dans un test du garde-fou (ce fichier a été rejoué), ce rapport et `CLAUDE.md`.

| Vérification | Résultat |
|---|---|
| `pnpm check` | sans erreur |
| Types de tout le client (`tsconfig.json`) | 27 erreurs, toutes d'avant le lot, dans huit fichiers ; aucune dans une ligne du lot |
| `pnpm test` | 2 875 réussis, 1 ignoré |
| `pnpm test:nettoyage` | 137 réussis |
| `pnpm test:vocabulaire` | 14 réussis |
| `pnpm build:standalone` | construit |
| `pnpm test:standalone` | joué en deux parts : 174 (`standalone-garde-fou`) et 81 (les onze autres fichiers) réussis |
| `pnpm test:smoke` | 161 réussis |
| `pnpm test:poids`, base à l'échelle | 66 réussis, 1 ignoré |

La suite de fumée lit le journal de tout le serveur MySQL : la jouer à côté d'une autre suite sur le même serveur la fait échouer à tort (« users » lue). Rejouée seule, elle passe.

## Ce qui n'a pas été vérifié

- **Aucun nombre du 29.12 n'a été recompté** : la copie n'est pas dans cet environnement. C'est l'objet de l'étape 4.
- La lecture de l'archive a été essayée sur des lignes inventées, pas sur les 7 500 lignes réelles ; la durée du script sur la vraie base n'est donc pas connue.
- TiDB : le script a tourné sur MySQL 8 seulement.

## Relevé, hors du lot

- **Le 50 par défaut des radars olfactifs** reste dans : `MolecularRadar`, `PrototypeRadarChart`, `RecetteCard`, `RecipeRadarChart`, `RecommendationsPanel`, `SimilarRecipes`, `content/MoleculesContent` (composants) ; `lib/recetteExportUtils` ; `AdminMolecules`, `ComparaisonAvancee`, `CompareMoleculesAdvanced`, `CompareRadar`, `CompareRecettes`, `GammePheromones`, `MoleculeDetail`, `MoleculeRecetteLinking`, `MonDashboard`, `RecetteDetail`, `TerpProfiles`, `TerpProfilesCompare`, `TerpeneDetail`, `admin/AdminMoleculesIndex`, `admin/LiaisonRecettesMolecules`, `outils/EditeurFormulation` (pages) ; `server/db-recettes-radar.ts`, `server/db-recommendations.ts`, `server/db/accords.ts`, `server/routers/molecules.ts`. Liste tirée d'une recherche de texte : quelques-uns peuvent être de simples valeurs de départ d'un formulaire.
- **`Math.random()` ailleurs dans `server/`** : `server/enrich.ts` choisit et écrirait des molécules au sort, mais aucun routeur ne le monte ; `routers/analytics.ts` rend des vues « simulées » ; `routers/p5data.ts` estime des temps de rétention et des intensités de pics pour l'affichage ; `utils/sparql.ts` espace deux essais.
- **`AIClassificationSuggestion`** paraît dans l'onglet « Données scientifiques » de la fiche molécule, que tout visiteur voit, et dans `/admin/contributions/ajouter`. Le visiteur voit le bouton « Analyser », mais la procédure est réservée à l'administration. Quatre autres fichiers l'importent sans l'afficher.
- **Liens déjà posés par ces boutons** : 1 892 des 2 720 liens recette–molécule portent une note « automatique », « auto-générée » ou « Auto-liaison » (compte du brief).
- **Familles chimiques** posées par le même bouton d'après un mot du profil : 76 (compte du brief).
- **Formule et masse de PubChem en désaccord** : une vingtaine de fiches, dont l'incensole (120014) et son acétate (120015). `--liste` les donne, sans rien écrire.
- **`GuidedAnnotation.tsx`** décrit encore l'échelle ABSORBE par « intensité, persistance, diffusion », et donne au sigle un troisième sens. `Pyrolyse.tsx` parle des « 7 axes de la méthode ABSORBE » : c'est la méthode, pas l'échelle.
- **Sur téléphone**, le radar de `/comparaison-molecules` coupe les noms « Complexité » et « Recettes ». Ce n'est pas nouveau.
- Journal des modifications et aperçu avant écriture : lot D2b. Gel et regroupement des pages : lot D2c.
