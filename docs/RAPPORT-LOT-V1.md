# Rapport du lot V1 — un seul vocabulaire (29.12)

Branche `claude/project-thread-0z6we1`, partie de `main` (`af1d2be`, lots L0 et M1 compris). Le brief proposait `claude/lot-v1-vocabulaire` ; la branche est celle que l'environnement impose. Pull request en brouillon « Lot V1 — Vocabulaire ».

**Une migration**, quatre tables vides. **Rien n'est écrit dans la vraie base** : ce sera à Ted, après avoir décidé terme par terme. Ni fusion, ni déploiement.

## En bref

- Tant qu'aucun concept n'est publié, `/glossaire` montre les mêmes termes qu'avant.
- Trois scripts : lister les termes des trois glossaires, écrire les concepts décidés, poser les équivalences acceptées vers Odeuropa.
- `/glossaire/:cle`, la page d'un concept. La recherche générale trouve un concept par ses synonymes.
- `/exports/vocabulaire.ttl` : le vocabulaire public en SKOS, sous CC BY 4.0 (accord de Ted, 29.12).
- Les fiches plante et matière mènent aux concepts d'Odeuropa qui ont le même identifiant Wikidata.

## Ce qui s'écarte du brief

1. **Aucun fichier ni texte d'Odeuropa n'est dans le dépôt.** Le brief demandait de copier les quatre vocabulaires. Le message de Ted du 29.12 (essai SKOS dans l'explorateur) demande de vérifier les droits avant toute redistribution. Le dépôt garde donc `deploy/glossaire/odeuropa-wikidata.tsv` : 561 couples « identifiant Wikidata, adresse du concept ». Les pages nomment Odeuropa, le vocabulaire et le numéro, et mènent chez eux. Les fichiers Turtle ont été lus sur un clone, au commit `aa586b1`.
2. **L'objet 396 (« Oud ») est hors de l'index.** Sa définition parle d'un bois, son lien Wikidata d'un instrument de musique. S'il est proposé à Ted, il porte cet avertissement.
3. **« Poudré » ne propose pas « poudre ».** Un rapprochement demande les mêmes mots entiers, dans la même langue, accents compris.
4. **`definition_en` de `perfumum_glossary` n'est pas reprise.** Un concept a une définition, en français. La colonne reste dans sa table.
5. **Un brouillon ne s'affiche nulle part, pas même pour l'administration.** Le brief le voulait visible d'elle ; il se lit pour l'instant dans le fichier des décisions.
6. **Les liens entre concepts ne sont pas dans la vue `relations`.** Un concept n'est pas une fiche du site, et ses liens ne vont qu'à d'autres concepts ou à une adresse externe. La provenance, elle, est écrite comme ailleurs.

## Commit par commit

| Commit | Contenu |
|---|---|
| Les tests du vocabulaire, avant le code | Poussés en échec : rien n'existait. `n3` lit le Turtle, dépendance de développement |
| Quatre tables pour le vocabulaire | `2026-12-30-lot-v1-vocabulaire.sql`, son retour, le schéma Drizzle |
| Lister, écrire, aligner | `deploy/glossaire/`, `tools/odeuropa.ts` |
| Lire, chercher et exporter les concepts publiés | `server/concepts/`, `server/exports/vocabulaireTtl.ts`, `glossary.concepts`, `glossary.concept`, `glossary.odeuropa` |
| La page d'un concept, le glossaire et Odeuropa sur les fiches | `ConceptPage`, `DansOdeuropa` ; plan du site à 499 lignes (`/glossaire/:cle`, hors menu) |
| Le garde-fou vide ses lignes avant d'arrêter le site | Voir « Vérifications » |
| Rapport | Ce fichier, `CLAUDE.md`, les captures, l'inventaire des procédures, les tests des propositions |

**Un changement visible tout de suite.** Les filtres de `/glossaire` viennent maintenant des termes. Neuf catégories étaient écrites à la main ; sept n'existent pas dans la base et ne donnaient jamais rien. Le compteur « Concepts PERFUMUM », toujours à 0, laisse la place aux deux catégories les plus fournies.

## Les étapes de Ted

1. **Avant la fusion** : jouer `deploy/schema/migrations/2026-12-30-lot-v1-vocabulaire.sql` sur TiDB. Sans elle, le site marche et montre le glossaire d'avant.
2. Fusionner, laisser déployer.
3. Dans le Shell de Render : `node deploy/glossaire/v1-lister.mjs > /tmp/v1-decisions.tsv`. Lecture seule. Au relevé du 23.10, cela fait 183 lignes.
4. Remplir le fichier dans un tableur (colonnes ci-dessous), et le rendre dans le fil du projet. Il entrera dans le dépôt, sans le début des définitions, par une seconde pull request.
5. Après ce déploiement : `node deploy/glossaire/v1-ecrire.mjs`, lire la liste, puis `--appliquer`.
6. Ensuite seulement, décider les propositions d'Odeuropa (`v1-odeuropa.tsv`, préparé d'après les concepts gardés) : « oui » ou « non », puis `node deploy/glossaire/v1-odeuropa.mjs --appliquer`.

| Colonne | À écrire |
|---|---|
| `decision` | `garder`, `réunir` ou `écarter`. Obligatoire pour chaque ligne `glossary:…` ; vide ailleurs, le terme reste dehors |
| `cle` | L'adresse du concept, **définitive** : minuscules sans accent et tirets. `propose_cle` en donne une. Pour `réunir`, la clé du concept gardé |
| `terme_prefere` | Seulement s'il change. « Enfleurage \| Enfleurage@en » donne un terme par langue |
| `synonymes`, `caches` | Séparés par « \| ». Une forme cachée aide la recherche sans s'afficher. `@?` : langue non renseignée |
| `definition` | `oui` sur la ligne dont la définition est gardée, quand deux termes réunis en ont deux différentes |
| `note` | Précision d'emploi, facultative |
| `plus_large`, `associes` | Des clés, séparées par « \| » |
| `statut` | Vide : publié pour un terme de `glossary`, brouillon sinon. Ou `publié`, `brouillon`, `retiré` |
| `remplace_par` | Pour un concept retiré, la clé de celui qui le remplace |

**Attention** : dès le premier concept publié, `/glossaire` ne montre plus que le vocabulaire. Un terme écarté n'y paraît plus ; sa ligne reste dans `glossary`.

Une seule faute refuse le fichier entier, et toutes sont montrées : deux termes préférés dans une langue, une forme à la fois préférée et synonyme, une boucle de termes plus larges, un terme à la fois plus large et associé, une clé inconnue, un terme affiché sans décision, une ligne changée depuis la liste, une clé qui changerait.

## Vérifications

Base de test MySQL 8.0.46, données synthétiques, termes inventés. Tout est vert sur la version poussée.

| Vérification | Résultat |
|---|---|
| `pnpm test` | 2 847 passés, 1 ignoré ; puis les 3 tests des propositions, ajoutés après, passés à part |
| `pnpm check`, `pnpm build:standalone` | sans erreur |
| `pnpm test:vocabulaire` | 13 passés : idempotence, archive, refus, brouillons et retirés absents, export relu par un lecteur de Turtle |
| `pnpm test:standalone`, lancé en deux moitiés | 175 (garde-fou principal), et 56 dans les sept autres fichiers |
| `pnpm test:smoke` | 161 passés |
| `pnpm test:nettoyage` | 125 passés |
| `pnpm test:poids`, base à l'échelle | 66 passés, 1 ignoré. Le passage à cinq fois les couples LOTUS est laissé à l'intégration continue |
| Image Docker | non construite ici, laissée à l'intégration continue |

**Les liens vers Odeuropa, corrigés.** L'accès à leur site, ouvert par Ted en fin de lot, a montré que les liens vers les objets olfactifs menaient à une page d'erreur : leur site écrit `olfactory_objects`, l'adresse du concept `olfactory-objects`. Corrigé, puis 63 pages tirées de l'index, une sur neuf, ont été ouvertes : toutes répondent.

**Un échec, corrigé.** Le garde-fou du lot retirait ses lignes après l'arrêt du site, qui ferme les connexions. Il les retire maintenant avant.

## Ce qui n'a pas pu être vérifié

- **TiDB.** La migration a été jouée sur MySQL 8.0.46 seulement. Elle n'emploie que `CREATE TABLE IF NOT EXISTS`.
- **Le vrai contenu des glossaires.** Doublons, nombre de lignes à trier et recouvrement avec Odeuropa se verront à l'étape 3.
- **La qualité des autres liens Wikidata d'Odeuropa.** Un seul conflit est connu ; les 560 autres ne sont pas relus. Les fiches les disent « calculé (D), à vérifier ».

## Relevé hors périmètre, sans correction

- `glossary.search` ne trouve qu'un terme écrit à l'identique ; aucune page ne l'appelle.
- `/glossaire` annonce « 448 molécules documentées », un nombre écrit à la main.
- Menu du téléphone (`client/src/components/MobileMenu.tsx`, non touché par ce lot) : appuyé pendant qu'il glisse, le panneau s'arrête en route et reste décalé de quelques pixels hors de l'écran. framer-motion arrête l'animation d'un élément `drag` au premier appui et ne la reprend que si `dragSnapToOrigin` est posé. Reproduit sur `/glossaire`, `/mots` et `/traditions-olfactives`, avec un appui 200 ms après l'ouverture. Le test « au menu du téléphone (380 px) » de `server/lexique-garde-fou.test.ts` échoue quand son clic tombe dans cette fenêtre : une exécution sur deux de l'intégration continue pour le commit `d42bb784`. Piste, non essayée : `dragSnapToOrigin` sur le panneau.

## Requêtes à rejouer sur une copie de la vraie base

```sql
SELECT 'glossary' t, COUNT(*) n FROM glossary UNION ALL SELECT 'glossary_terms', COUNT(*) FROM glossary_terms UNION ALL SELECT 'perfumum_glossary', COUNT(*) FROM perfumum_glossary;
SELECT category, COUNT(*) FROM glossary GROUP BY category ORDER BY 2 DESC;
-- après l'écriture : aucune ligne attendue
SELECT c.cle, l.langue, COUNT(*) FROM concepts c JOIN concept_libelles l ON l.concept_id = c.id AND l.genre = 'préféré' GROUP BY c.cle, l.langue HAVING COUNT(*) > 1;
SELECT l.id FROM concept_liens l LEFT JOIN concepts c ON c.id = l.cible_concept_id WHERE c.id IS NULL AND l.cible_uri IS NULL;
```

## Captures (concepts inventés)

- `/glossaire` : [ordinateur](captures/lot-v1/glossaire-1440.png), [téléphone](captures/lot-v1/glossaire-390.png)
- `/glossaire/:cle` : [ordinateur](captures/lot-v1/concept-1440.png), [téléphone](captures/lot-v1/concept-390.png)
