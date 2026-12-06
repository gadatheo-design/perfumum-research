# Lot E — complément au brief, après la fusion du lot E0

6 décembre 2026, soir. Rédigé par Cowork pour Ted.

Le brief « PERFUMUM — Brief du lot E (Navigation) » a été écrit sur le commit `40d35a4`. Depuis, la pull request #4 (lot E0) est fusionnée dans `main` (commit `e57fba40`). Ce complément dit ce qui change. **En cas de désaccord, il l'emporte sur le brief.**

## Base de travail

- Pars du sommet de `main` : `e57fba40` ou plus récent. Lis `docs/RAPPORT-LOT-E0.md`.
- La règle 2 de `CLAUDE.md`, qui fait partir de `claude/charming-edison-6tnuvl`, est périmée. Pars de `main` même si `CLAUDE.md` dit encore autre chose. Une session « suite du lot E0 » doit la corriger.
- Cette session « suite du lot E0 » peut travailler en même temps que toi. Elle touche `/recipe-network`, le calculateur de coût, 17 `<SelectItem value="">`, `recipes.getStats`, l'intégration continue et `CLAUDE.md`. Fusionne `main` dans ta branche avant chaque étape.

## Le tableur

- La version à suivre est `docs/plan-du-site.tsv`, déjà versée dans le dépôt. Elle remplace le fichier joint au brief. Ton premier commit n'a donc pas à la copier.
- Elle diffère du tableur de Fable sur cinq lignes, toutes à cause du lot E0 :
  - `/calculateur`, `/outils/dilution` et `/outils/calculateur-cout` : le lot E0 leur a rendu leur page (ProportionsCalculator, DilutionCalculator, CalculateurCout). Elles restent à leur adresse, avec le sort « rubrique », dans Matières et formules. Elles ne sont plus redirigées vers `/outils`.
  - `/outils/generateur-formules` : même chose pour GenerateurFormules. La ligne reste à trancher : la page dépend-elle du modèle de langage, désactivé ?
  - `/historique-formules` : seule la remarque change.
- Les chiffres deviennent :
  - 84 lignes « rediriger », plus 1 « retirer » (et non 88 + 1) ;
  - 9 redirections vers un onglet (et non 13) : accords, formules, bio-lab, glaciaire, mossi, petrichor, volcanique, terroirs, varietes ;
  - 131 lignes « rubrique » publiques (et non 127).
- Le contrôle de Cowork (`verifier-plan-du-site.py`) passe sur cette version : 0 écart bloquant, 3 avis (`/admin/europeana-map`, `/admin/extraction-methods`, `/dashboard`).

## Étape 1 : ce que le lot E0 a déjà fait

À vérifier, pas à refaire.

- Menu : `/tabacs-niche` pointe vers `/programmes-recherche/tabacs-niche`.
- Menu : `/timeline-civilisations`, `/comparaison-genres` et `/classification-phylogenetique` sont retirées, en commentaire daté.
- `/accords` et `/formules-reference` redirigent vers `/recettes?tab=accords` et `/recettes?tab=formules`.
- `/outils/generateur-formules` : la redirection vers le hub est en commentaire ; la page est servie.
- Les 8 pages qui plantaient le 16.11 s'ouvrent.

Il reste à faire :

- « Traditions olfactives » : le lot E0 a mis cette entrée du menu en commentaire, faute de route. Rétablis-la en la faisant pointer vers `/civilisations` jusqu'au renommage de l'étape 5, comme le brief le demande.
- `/terroirs` et `/varietes`.
- Les **huit** adresses encore déclarées deux fois (et non neuf) : `/inventaire`, `/outils/editeur-formulation`, `/formules-reference`, `/ifra`, `/chemotypes`, `/matieres-premieres`, `/raw-materials`, `/statistiques`. `/san-andres/echantillon/new` est aussi masquée par `/san-andres/echantillon/:id` (rapport du lot E0, point 9).
- L'en-tête de la page Molécules, MoleculesHub, et les quatre pages sans en-tête. Le rapport du lot E0 (point 12) relève aussi deux en-têtes sur `/reseau-axes`, `/graphe-relations`, `/recettes` et `/outils-hub`.

## Les « treize pages en réparation »

- Les 8 pages qui plantaient sont réparées sur `main`.
- Les 5 pages en « erreur de procédure » le 16.11 (`/admin/data-quality`, `/conservation`, `/graphe-familles-chimiques`, `/reseau`, `/smiles`) n'ont pas été revérifiées depuis le lot B [H]. À l'étape 0, ouvre-les dans le garde-fou et dis ce qu'il en est.

## Tests ajoutés par le lot E0

Garde-les verts, et mets-les à jour quand une adresse change.

- `server/liens-internes.test.ts`, lancé par le workflow `liens-internes.yml`. Il vérifie deux choses :
  - toute adresse écrite en dur dans le menu, les visites guidées, Sourcing, la fiche matière première et les cartes du hub des outils mène à une route déclarée ;
  - la cible de chaque `SimpleRedirect` est une route qui n'est pas elle-même une redirection.
  Ta table de redirections unique (étape 3) doit passer par ce test, ou le test doit la lire.
- Le garde-fou (`server/standalone-garde-fou.test.ts`) ouvre, en plus de `MAP_PAGES`, les 8 pages réparées, les 2 redirections `/accords` et `/formules-reference`, et les 4 outils.
- La visite guidée « Accords » pointe vers `/accords-legacy` (décision du lot E0). Si cette page change d'adresse (`/anciennes/accords`), mets la visite à jour.

## Questions laissées à Ted

« Rétablir le générateur de formules ? » est réglé : le lot E0 l'a rétabli. Restent deux questions sur cette page : dépend-elle du modèle de langage, et doit-elle être publique ? La sauvegarde des formules est une écriture.

## Hors de ce lot, signalé par Cowork

- Avant toute ouverture publique, le lot D doit protéger la lecture des données fournisseurs (`extendedSuppliers.getAll` en tête).
