# Rapport du lot L — la littérature reliée : API OpenAlex et pilote en lecture seule

État au 11.12.2026. Branche `claude/lot-l-litterature-179698267018417`, partie de `main` (`3ef8d26`, la fusion de la pull request #9). `main` n'a pas bougé pendant le lot : chaque fusion de `main` avant une étape a répondu « déjà à jour ».

## L'essentiel

- **Un seul client OpenAlex** (`server/_core/openalex.ts`). Toutes les procédures qui appelaient OpenAlex passent par lui : clé facultative (`OPENALEX_API_KEY`, envoyée en `Authorization: Bearer`), plus aucun `mailto`, délai de 12 s, nouvel essai sur 429 selon `Retry-After` (deux au plus), 8 requêtes par seconde sans clé et 25 avec, cache en mémoire (24 h pour une recherche, 30 jours pour une lecture par DOI), budget du jour suivi par les en-têtes. Sous 0,02 $ restant, une procédure publique répond depuis le cache ou par `SERVICE_UNAVAILABLE`. Les Topics remplacent les Concepts.
- **`/admin/services` montre OpenAlex** : clé présente ou non, budget du jour utilisé et restant (lus par `/rate-limit` quand une clé est là).
- **Le pilote, à `/admin/bibliographie/pilote`, ne fait que lire.** Pour une plante, une molécule ou un axe, cinq méthodes (A LOTUS par Wikidata, B OpenAlex et phrases exactes, C annotations Europe PMC, D liens déjà en base, E recherche sémantique pour un axe) rendent des candidats, affichés et téléchargés en TSV. Le lecteur de base du pilote refuse toute instruction qui n'est pas un `SELECT`. Aucun lien n'est créé, de quelque type que ce soit.
- **Sur le vrai réseau**, avec les réglages du site, chaque entité du jeu d'essai passe en moins de 9 s, pour 0,001 à 0,004 $ d'OpenAlex ; un second passage sort entièrement du cache (0 appel, 0 $).
- **L'inventaire** (`docs/bibliographie/inventaire.md`) : 54 tables, 34 retenues en six familles, procédures et pages qui les lisent et les écrivent, recommandation, 50 requêtes à rejouer, 82 appels sortants vers un service bibliographique.
- **Trouvé hors périmètre, non corrigé** : une injection SQL dans `bibliography.importFromPubMed`, ouverte à toute session (voir « Ce qui reste ouvert »).
- **Deux écarts au brief, à trancher** : le pilote n'est pas dans les dix entrées du menu d'administration (le tableur n'en admet pas plus de dix), mais au tableau de bord `/admin` ; la méthode C donne parfois une section du texte intégral dans `position`.

## Commit par commit

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| `7d04a5f` | Test : un seul client OpenAlex (24 essais sur des réponses enregistrées). | Rouge : le module n'existe pas. |
| `a122164` | `server/_core/openalex.ts`. | 24 essais verts ; `pnpm test`, `pnpm check`. |
| `88e7a20` | L'appel par défaut du client passe par `outboundSignal()` : le test des délais le voit. | `server/outbound-timeouts.test.ts` vert. |
| `7aad474` | Test : les procédures qui appellent OpenAlex passent par le client (12 essais). | Rouge. |
| `bdad4c2` | Test : aucune adresse d'OpenAlex hors du client ; `isOA` lu dans `open_access.is_oa`. | Rouge. |
| `1afb50d` | `bibliography`, `sparql`, `timeline` passent par le client ; `advanced-search` ne fait que nommer l'adresse. | 40 essais OpenAlex verts ; `pnpm test` (146 fichiers, 1 934 essais), `pnpm check`. |
| `fd7c387` | Pages d'administration : l'onglet SPARQL fédéré lit les Topics ; `BibliographicEnrichment` dit qu'OpenAlex est injoignable. | `pnpm check`. |
| `84b0879` | Test : `/admin/services` montre OpenAlex (7 essais). | Rouge (7 échecs). |
| `7f8738b` | `system.openAlex` (`adminProcedure`) et la carte OpenAlex de `/admin/services` ; `OPENALEX_*` dans `.env.example`, `.env.docker.example`, `docker-compose.yml`, `docs/DEPLOIEMENT.md`. | `pnpm test` (147 fichiers, 1 941 essais), `pnpm check`, `pnpm build:standalone`, `pnpm test:smoke` (31 essais). |
| `6353670` | Test : le dictionnaire du pilote (14 essais : frontières de mots, exclusions, accents, phrases). | Rouge : le module n'existe pas. |
| `986b39c` | `server/bibliographie/dictionnaire.ts`. | 14 essais verts. |
| `7fd8760` | Test : le pilote sur des réponses enregistrées (23 essais) et l'accès réservé (2 essais) ; base synthétique, rejeu, 17 réponses réelles. | Rouge : les modules n'existent pas. |
| `b405ff4` | Le pilote côté serveur : `server/bibliographie/{base,lotus,pilote}.ts`, `server/_core/europepmc.ts`, `bibliographyPilot.*` (4 `adminProcedure`), `tools/enregistrer-reponses-pilote.ts`. | 25 essais verts ; `pnpm test` (150 fichiers, 1 980 essais), `pnpm check`, `pnpm build:standalone`. |
| `d11440a` | Test : la page du pilote (5 essais sans navigateur, 2 dans le garde-fou). | Rouge : la page n'existe pas. |
| `a7a718f` | La page, sa route, sa ligne au tableur, son entrée au tableau de bord. | `pnpm test` (151 fichiers, 1 985 essais), `pnpm check`, `pnpm build:standalone`, `pnpm fil-ariane`, `pnpm redirections --verifier`, `pnpm rubriques --verifier`, `analyze-navigation.py`, garde-fou « lot L » (2 sur 2). |
| `5a6c321` | Étape 0 : `docs/bibliographie/` et `tools/inventaire-bibliographie.ts`. | L'outil retrouve les 1 494 procédures servies. |

Le dernier commit, ce rapport et `CLAUDE.md`, est vérifié dans la section « Vérifications ».

L'inventaire (étape 0) est commité en dernier parce que l'outil a été relancé après le pilote, qu'il compte ; son texte a été écrit avant, au commit `986b39c` (section 1 du document).

## Étape 0 — l'inventaire

Tout est dans `docs/bibliographie/` :

- `inventaire.md` : méthode et limites, résumé, une fiche par table, recommandation, requêtes à rejouer, appels sortants, relevé hors périmètre ;
- `inventaire-tables.tsv` : 54 tables, 19 colonnes (statut, colonnes clés, lignes sur la base de test, procédures qui lisent et écrivent avec leur accès, pages publiques et d'administration) ;
- `appels-sortants.tsv` : 82 couples procédure × service (fichier, accès, adresse, chaîne d'appels, cache, pages).

`tools/inventaire-bibliographie.ts` refait les deux tableurs (lecture statique du serveur ; la base de test ne sert qu'aux colonnes et aux comptes). La base de test porte trois lignes synthétiques par table : ses comptes n'ont pas de sens métier.

### Recommandation (section 4 de l'inventaire), sans rien changer

- **Articles** : `bibliography_entries`. C'est la plus lue (44 procédures), la seule qu'une procédure alimente encore, la seule qui porte `pmid` et le résumé. Il lui manque `openalex_id`, `pmcid`, une contrainte sur `doi`, une colonne de provenance et la correspondance avec `v3_references`.
- **Liens** : `bibliography_entity_links`, avec `bibliography_axis_links` pour les axes. La recommandation porte sur la table, pas sur son contenu. Il leur manque une provenance, un état de validation, l'extrait qui justifie le lien et une clé étrangère.
- **Extraits** : aucune table ne convient telle quelle. La plus proche est la paire `molecule_evidence` + `evidence_bibliography_links` ; il lui manque une entité quelconque, le texte exact et son emplacement, et la provenance.

### Appels sortants (section 6 de l'inventaire)

| Service | Procédures | Publiques | Connexion | Admin | Sans cache |
|---|---|---|---|---|---|
| OpenAlex | 9 | 5 | 0 | 4 | 1 (`system.openAlex`, `/rate-limit` gratuit) |
| Europe PMC | 1, plus le pilote | 0 | 0 | 1 | toutes |
| Semantic Scholar | 1 | 0 | 0 | 1 | toutes |
| Crossref | 4 | 2 | 1 | 1 | toutes |
| PubMed / NCBI | 8 | 3 | 0 | 5 | toutes |
| Wikidata | 59 | 13 | 0 | 46 | 57 |

L'outil ne rattache pas le pilote à ses sources (ses méthodes sont appelées par leur rang dans une liste) ; c'est dit et complété à la main dans l'inventaire.

### Ce que le brief disait, et ce que le code dit

- OpenAlex était appelé par **trois** routeurs, pas quatre : `advanced-search.ts` ne fait que nommer l'adresse d'OpenAlex dans une liste de sources.
- Les trois adresses `mailto` différentes sont confirmées ; elles sont retirées.
- Avant le lot, `bibliography.searchOpenAlex` répondait par une erreur 500 et `searchOpenAlexForMolecule` par une liste vide : les deux demandaient `select=is_oa`, qu'OpenAlex refuse (400).
- `v3_references.axis_primary_id` vise `thematic_axes`, pas `research_axes`.
- La base de test ne porte pas le doublon AX1 (trois axes, codes `code-1` à `code-3`) : il ne peut être montré que par une requête sur la copie de la vraie base (requête L.4 ci-dessous).

## Étape 1 — ce qui change dans les API

Toutes les réponses gardent leur forme. Ce qui change :

| Procédure | Accès | Avant | Après |
|---|---|---|---|
| `bibliography.enrichFromTitle` | publique | appel direct, `mailto` | par le client ; un DOI inconnu d'OpenAlex rend `[]` ; OpenAlex injoignable ou budget bas : `SERVICE_UNAVAILABLE` |
| `bibliography.searchOpenAlex` | publique | erreur 500 (`select=is_oa` refusé) | des résultats ; `isOA` lu dans `open_access.is_oa` ; `SERVICE_UNAVAILABLE` si OpenAlex manque |
| `bibliography.searchOpenAlexForMolecule` | publique | liste vide (même cause) | des résultats ; résumé rebâti d'`abstract_inverted_index`, coupé à 800 caractères comme avant |
| `timeline.getEntityTimeline`, `timeline.getTimelineData` | publique | appel direct | par le client ; si OpenAlex manque, la frise rend ses autres événements, comme avant |
| `sparql.federatedOpenAlex` | admin | `/concepts` (dépréciés) | `/topics` : la liste « concepts » porte des thèmes, sans `level`, avec `field` et `subfield` ; l'onglet l'affiche (colonne « Champ ») |
| `sparql.papersForMoleculeWithFallback` | admin | appel direct | par le client |
| `system.openAlex` | admin | — | nouvelle : clé présente, débit, seuil public, entrées en cache, budget du jour (limite, utilisé, restant, remise à zéro), erreur éventuelle ; ne rend jamais la clé |

Autres effets :

- `useCache: false` ne contourne plus le cache de 24 h du client : l'option ne fait plus que court-circuiter le cache propre à `sparql.ts`.
- Le cache et le budget vivent dans la mémoire du processus : ils repartent de zéro à chaque démarrage et ne sont pas partagés entre deux instances.
- Nouvelles variables, toutes facultatives : `OPENALEX_API_KEY`, `OPENALEX_PUBLIC_MIN_BUDGET_USD` (0,02 par défaut), `OPENALEX_TIMEOUT_MS` (12 000 par défaut). Valeurs fictives dans les exemples de configuration ; documentées dans `docs/DEPLOIEMENT.md`.

Les réponses enregistrées de l'étape 1 sont dans `server/test-support/openalex/` (12 fichiers, réponses réelles du 11.12.2026, sauf trois écrites d'après la documentation et marquées comme telles : `/rate-limit` avec une clé, et les deux refus 429).

## Étape 2 — le pilote

### Ce qu'il fait

| Méthode | Source | Ce qu'elle rend |
|---|---|---|
| A. LOTUS par Wikidata (plante, molécule) | une requête SPARQL par entité : les énoncés P703 et leurs références, puis, par fédération, le DOI, le titre et la date de chaque référence dans le graphe des articles (`query-scholarly.wikidata.org`) | un candidat par couple plante–molécule rapproché de la base et par référence, avec « notre lien existe ou non » |
| B. OpenAlex et phrases exactes | trois recherches au plus, 25 résultats chacune, filtre `title_and_abstract.search` sur articles et revues ayant un résumé | une phrase du titre ou du résumé qui nomme l'entité, et les autres entités qu'elle nomme |
| C. Annotations Europe PMC | les articles de B et de D qui ont un PMID ou un PMCID (24 au plus, 8 par demande) ; types `Chemicals` et `Organisms` | le texte exact annoté, son contexte (avant, après), rapproché par ChEBI ou par taxon NCBI, puis par nom |
| D. Liens déjà en base | `bibliography_entity_links`, `reference_entity_links`, `genomic_plant_links`, `genomic_molecule_links`, `publication_molecule_links`, `publication_molecules`, `bibliography_axis_links`, `axis_reference_links`, et les colonnes JSON `linked_plant_ids` / `linked_molecule_ids` de `bibliography_entries` | chaque lien (date, type, note) ; le DOI de chaque fiche lu dans OpenAlex par lots de 100 et classé : concordant, DOI d'un autre article, introuvable |
| E. Recherche sémantique (axe) | `search.semantic` d'OpenAlex sur la description de l'axe, à une requête par seconde | des articles marqués « suggestion » |

« Contrôler tous les DOI » lit tous les DOI de `bibliography_entries` par lots de 100 et exporte en TSV les désaccords de titre ou d'année, les DOI introuvables, les DOI illisibles et les DOI portés par plusieurs fiches.

Le TSV a les 19 colonnes du brief, une ligne par candidat. En tête, des lignes commentées (`# `) : entité, date, durée, coût OpenAlex du passage, appels, candidats, puis une ligne par méthode (candidats, état, bilan). `cout_openalex_usd` d'une ligne est le coût de l'appel OpenAlex qui l'a produite (une même réponse peut donner plusieurs lignes : la colonne ne s'additionne pas ; le total est en tête).

Limites d'un passage : 60 s (au-delà, la méthode en cours est « interrompue » et les suivantes « non lancées ») ; 20 appels OpenAlex, réglable de 0 à 50 dans la page. Les réponses de Wikidata et d'Europe PMC sont gardées 24 h par le pilote, celles d'OpenAlex par le client. Une source qui ne répond pas est dite (« source injoignable ») et les autres méthodes tournent. La page suit la progression du passage (méthode en cours, méthodes faites, candidats, appels, temps écoulé).

### Rapprochements

- Composés : par identifiant Wikidata, puis par InChIKey. Plantes : par identifiant Wikidata.
- Europe PMC : par ChEBI (`molecules.chebi_id`), par taxon NCBI (`plants.ncbi_tax_id`), puis par nom à travers le dictionnaire.
- Le dictionnaire de la méthode B réunit les noms et synonymes de toutes les plantes et de toutes les molécules : nom, nom latin et synonymes des plantes ; nom, numéro CAS et `pubchem_synonyms` des molécules (40 synonymes au plus par molécule, identifiants retirés). Casse et accents ramenés, lettres grecques écrites en toutes lettres, frontières de mots.

### Exclusions du dictionnaire

- **Termes de moins de 4 caractères** (espaces non comptés), sauf un numéro CAS.
- **Termes sans lettre** (suite de chiffres qui n'est pas un CAS).
- **Synonymes qui sont des identifiants** (`estUnIdentifiant`, `server/bibliographie/base.ts`) : InChIKey ; identifiant Wikidata ; une à trois majuscules suivies d'au moins quatre chiffres ; suite de chiffres qui n'est pas un CAS ; préfixes UNII, CHEBI, CHEMBL, SCHEMBL, DTXSID, DTXCID, NSC, EINECS, EC, FEMA, HSDB, CCRIS, BRN, AKOS, MFCD, ZINC, CAS, AI3, BIDD, BDBM, NCGC, TOX21, CS, HY, INCHI, STL, BBL, SBI, NCI, KBIO, SPECTRUM, PRESTWICK, GTPL, EN300, LMPR, LMFA, HMS, MLS, SMR, OPREA1, CCG, WLN, RTECS, DSSTOX, PUBCHEM, CID, SID suivis d'un chiffre.
- **191 mots génériques** (forme ramenée) : absolue, absolute, accord, acid, acide, alcohol, alcool, aldehyde, aldehydes, amber, ambre, amine, ammonia, arbre, argent, aroma, arome, azote, balm, balsam, bark, base, baume, bean, beans, bois, bourgeon, broom, calcium, caper, carbon, carbon dioxide, carbone, cendre, cereale, cetone, cire, colle, compound, concrete, copper, corn, cress, cuivre, date, dock, eau, ecorce, elder, encre, enzyme, epice, essential oil, essential oils, ester, esters, ethanol, ether, extract, extrait, fern, feuille, feuilles, flag, fleur, fleurs, flower, flowers, fragrance, fruit, fruits, fumee, glucose, glue, gold, gomme, goudron, grain, graine, graines, grass, herb, herbe, herbs, honey, huile, huile essentielle, huiles, hydrogen, hydrogene, incense, iron, ketone, lactone, lait, lead, leaf, leaves, legume, lilac, lime, lipid, mace, mate, metal, methane, methanol, miel, milk, mineral, mint, molecule, moss, mousse, musc, musk, nitrogen, note, notes, odeur, odor, odour, oil, oils, orange, oxide, oxyde, oxygen, oxygene, ozone, palm, parfum, pear, perfume, phenol, phenols, pigment, pine, plane, plant, plante, plants, plum, polymer, potassium, poudre, powder, protein, racine, racines, resin, resine, rhizome, rice, root, roots, rose, rush, sage, salt, savory, seed, seeds, silver, smoke, sodium, solvant, solvent, soufre, spice, spices, stem, sucre, sucres, sugar, sulfur, sulphur, tabac, tanin, tannin, terpene, terpenes, tige, tobacco, tree, vinaigre, vinegar, violet, water, wood, zinc.

Conséquence à connaître : une plante dont le nom courant est un de ces mots (« Rose », « Tabac », « Orange », « Sage ») n'est trouvée dans une phrase que par son nom latin ou un synonyme précis. C'est voulu : « rose » ou « orange » nomment une couleur aussi souvent qu'une plante. Les noms de matières comme « encens », « jasmin » ou « iris » restent admis (le test du dictionnaire vérifie « Encens ») ; « Pin », trois lettres, est exclu comme trop court.

### Écarts au brief, à trancher

1. **Menu d'administration.** Le brief demande d'y inscrire la page. Le menu a déjà dix entrées, et le tableur n'en admet pas plus de dix par rubrique (`server/plan-du-site.test.ts`, règle du lot E). La page est donc une ligne « rubrique » du tableur, et le tableau de bord `/admin` y mène, section « Bibliographie & Liaisons ». Pour l'avoir dans les dix entrées de tête : dire laquelle en sortir, ou lever la limite pour l'administration.
2. **`position` de la méthode C.** Le brief dit « titre ou resume ». Une annotation d'Europe PMC peut venir du texte intégral : la colonne porte alors le nom de la section (« Methods », « Results »…), que donne Europe PMC.
3. **Méthode A** : seuls les couples rapprochés de la base deviennent des candidats ; les autres sont comptés dans le bilan de la méthode (« 130 composés lus, 4 rapprochés »). Sans cela, un passage sur Linalol rendrait 698 lignes de taxons inconnus de la base.
4. **Linalol** (Q410932) ne porte que 698 taxons dans Wikidata : ses stéréoisomères, (R)- et (S)-linalol, sont des éléments à part, non lus.
5. **Méthode D** : quand le contrôle des DOI échoue (OpenAlex injoignable ou limite d'appels), la méthode est « source injoignable » ou « interrompue », mais ses liens restent rendus, avec « DOI non contrôlé ».
6. **Europe PMC** : la page de documentation (`europepmc.org/AnnotationsApi`) répond 403 depuis cette session ; je ne l'ai pas contournée. Les noms de champs (`annotations[].exact`, `prefix`, `postfix`, `type`, `section`, `tags[].uri`) ont été vérifiés sur des réponses réelles de l'API officielle (`www.ebi.ac.uk/europepmc/annotations_api`). L'API refuse plus de 8 identifiants par demande (400).

### Le tableur

Une ligne ajoutée à `docs/plan-du-site.tsv` (481 → 482 lignes ; `server/plan-du-site.test.ts` suit) :

| route | rubrique | adresse_canonique | sort | cible | titre | niveau | a_trancher | remarque |
|---|---|---|---|---|---|---|---|---|
| `/admin/bibliographie/pilote` | admin | `/admin/bibliographie/pilote` | rubrique | | Pilote de la littérature reliée | outil | non | ajoutée le 11.12 (lot L, étape 2) : candidats à relire, rien n'est écrit en base ; au tableau de bord, section « Bibliographie & Liaisons » (le menu d'administration a déjà dix entrées) |

`pnpm fil-ariane` a refait `client/src/config/filAriane.json` (404 pages : Accueil › Tableau de bord › Pilote de la littérature reliée). Redirections et rubriques : inchangées.

## Le pilote, passage par passage

### Sur la base de test, réseau coupé

Les identifiants du jeu d'essai n'existent pas sur la base de test (trois plantes, quatre molécules, trois axes synthétiques). Le pilote y a tourné sur ce qui existe, réseau coupé : A, B et E ne peuvent rien rendre, mais la méthode D lit les huit tables de liens sur le vrai schéma.

| Entité | A | B | C | D | E | Durée |
|---|---|---|---|---|---|---|
| plante 1 | injoignable | injoignable | sans objet | 1 (`genomic_plant_links`) | sans objet | 1,0 s |
| plante 2 | injoignable | injoignable | sans objet | 2 (`bibliography_entity_links`, `genomic_plant_links`) ; DOI non contrôlé | sans objet | 1,1 s |
| plante 3 | injoignable | injoignable | sans objet | 1 | sans objet | 1,2 s |
| molécule 1 | injoignable | injoignable | sans objet | 4 (`bibliography_entity_links`, `genomic_molecule_links`, `publication_molecule_links`, `publication_molecules`) | sans objet | 0,9 s |
| molécule 2 | injoignable | injoignable | sans objet | 4 (dont `reference_entity_links`) | sans objet | 1,1 s |
| molécule 4 (sans Wikidata) | sans objet | injoignable | sans objet | 0 | sans objet | 0,1 s |
| axe 1 | sans objet | injoignable | sans objet | 2 (`bibliography_axis_links`, `axis_reference_links`) | sans objet (pas de description) | 0,2 s |
| axe 2 | sans objet | injoignable | sans objet | 2 | sans objet | 0,2 s |

Le garde-fou refait le passage de la plante 2 dans Chromium, depuis la page, et télécharge les deux TSV.

### Sur la base synthétique, vrai réseau, réglages du site

La base synthétique (`server/test-support/pilote/base-synthetique.ts`) porte le jeu d'essai du brief avec ses identifiants Wikidata, quelques molécules (Limonène, acide élémolique sans Wikidata mais avec InChIKey, α-pinène, eau, acide boswellique), deux axes AX1, et des fiches de bibliographie choisies pour chaque verdict du contrôle des DOI. Passage du 11.12.2026, sans clé OpenAlex :

| Entité | A | B | C | D | E | Candidats | Appels OpenAlex | Coût | Durée |
|---|---|---|---|---|---|---|---|---|---|
| plante 150008, Boswellia sacra | 7 (130 composés lus, 4 rapprochés, dont 2 par InChIKey) | 132 (50 articles) | 130 (24 articles) | 6 (1 concordant, 1 d'un autre article, 1 introuvable) | sans objet | 275 | 4 | 0,0031 $ | 8,3 s |
| plante 30013, Santalum album | 0 (215 composés, aucun dans la base synthétique) | 50 | 17 | 1 | sans objet | 68 | 1 | 0,001 $ | 1,9 s |
| plante 270006, Iris pallida | 0 (21 composés) | 59 | 21 | 0 | sans objet | 80 | 2 | 0,002 $ | 1,0 s |
| molécule 30002, Linalol | 5 (698 taxons, 3 rapprochés) | 229 (51 articles) | 162 | 2 | sans objet | 398 | 3 | 0,003 $ | 5,3 s |
| axe 4, AX4 | sans objet | 120 | 18 | 1 (concordant) | 25 suggestions | 164 | 4 | 0,004 $ | 6,8 s |
| axe 30003, AX8 | sans objet | 48 | 5 | 0 | sans objet (pas de description dans la base synthétique) | 53 | 3 | 0,003 $ | 1,3 s |
| second passage, plante 150008 | | | | | | 275 | 0 | 0 $ | 0,0 s |

51 instructions envoyées à la base, toutes des `SELECT`. Le contrôle de tous les DOI : 1 désaccord de titre, 1 d'année, 1 DOI introuvable, 1 DOI porté par deux fiches.

Sur la vraie base, A rapprochera bien plus de couples (7 431 molécules sur 7 473 ont un identifiant Wikidata, contre une poignée ici) et B trouvera plus d'« autres entités ».

### Sur les réponses enregistrées (les tests)

Les tests rejouent 17 réponses réelles (`server/test-support/pilote/reponses/`, 780 Ko), enregistrées par `tools/enregistrer-reponses-pilote.ts` avec des réglages réduits (5 résultats par recherche, 150 énoncés LOTUS, 3 articles pour Europe PMC). Une demande qui n'a pas sa réponse enregistrée fait échouer le test ; aucun test ne touche le réseau.

## Vérifications

| Vérification | Résultat |
|---|---|
| `pnpm test` | 151 fichiers, 1 985 essais verts, 1 ignoré (déjà ignoré avant le lot) |
| `pnpm check` | vert |
| `pnpm build:standalone` | vert |
| `pnpm test:standalone` en entier (sur `4749b8d`) | 2 fichiers, 158 essais verts (garde-fou et garde de l'administration) |
| `pnpm fil-ariane`, `pnpm redirections --verifier`, `pnpm rubriques --verifier` | à jour |
| `python3 analyze-navigation.py` | sans erreur |
| `pnpm test:smoke` (sur `4749b8d`, base rechargée) | 4 fichiers, 31 essais verts |
| `pnpm inventaire:procedures` (base rechargée) | trois lignes de plus, toutes « réservée » : `bibliographyPilot.chercher`, `bibliographyPilot.progression`, `system.openAlex` (les deux mutations du pilote ne sont pas des lectures). Aucune autre procédure ne change d'accès ni de sort. Le reste du changement du fichier est la colonne des pages, qui portait encore les adresses d'avant le renommage du lot E (`/absorbe-scale` → `/methodologie/echelle-absorbe-8-axes`…) |
| Passage réel du pilote (vrai réseau, base synthétique) | ci-dessus |

**Le garde-fou en intégration continue, le 11.12.** Sur `7468bfc`, le garde-fou a tourné trois fois sur le même code : une fois vert, deux fois rouge, chaque fois sur des pages que ce lot ne touche pas. Premier échec : cinq pages (`/tableau-inventaire`, `/galerie`, `/gallery`, `/landraces-cannabis/slug-1`, `/fils-narratifs/slug-1`) avaient un `<main>` sans texte. Second : `/comparaison-molecules` n'avait pas encore son pied de page. Les deux tests lisaient la page une seule fois, à un délai fixe après le calme du réseau (`networkidle`) ; ce calme peut venir avant que la page ait rendu sa réponse, et la page n'affiche alors que son indicateur de chargement. Ce n'était pas le limiteur de débit : une requête refusée laisse une erreur dans la console, et la vérification de la console passait. Correctif (dans le test seulement) : le texte de la page est relu jusqu'à 15 s ; le compte des en-têtes et pieds de page est relu jusqu'à 10 s tant qu'il est en défaut, puis une dernière fois 500 ms après être devenu conforme. Ce que les tests exigent n'a pas changé ; un en-tête simulé en double sur `/comparaison-molecules` fait toujours échouer le test. L'échec n'a pas été reproduit sur le poste, même avec le processeur du navigateur ralenti six fois ou le processeur de la machine chargé.

Essais ajoutés par le lot : client OpenAlex 24, procédures OpenAlex 12, adresses d'OpenAlex 2, `/admin/services` 7, dictionnaire 14, pilote 23, accès réservé du pilote 2, page du pilote 5 ; dans le garde-fou, 2 (passage depuis la page, contrôle des DOI). La garde (page fermée sans session et à un compte ordinaire, ouverte à l'administrateur) est vérifiée par `server/garde-admin.test.ts`, qui lit les routes d'`App.tsx`.

## Ce qui n'a pas pu être vérifié

- **Le réseau depuis le site déployé.** Tous les appels réels ont été faits depuis cette session ; Render (Francfort) peut voir d'autres délais ou d'autres refus.
- **Une clé OpenAlex réelle.** Aucune n'a été demandée (le brief interdit de la mettre dans le dépôt, et l'obtenir demande une adresse électronique). La réponse de `/rate-limit` avec une clé est écrite d'après la documentation ; le débit de 25 requêtes par seconde n'a pas été essayé.
- **Le budget du jour sous charge** : le seuil public (0,02 $) n'a été essayé que sur des réponses construites.
- **La page de documentation d'Europe PMC** (403) : voir l'écart 6.
- **Crossref, Semantic Scholar et les E-utilities du NCBI** ne sont pas joignables depuis cette session : leurs appels sont inventoriés, pas essayés.
- **Le pilote sur la vraie base** : les identifiants du jeu d'essai, la taille du référentiel (7 473 molécules × 40 synonymes au plus) et le temps de sa construction n'ont été mesurés que sur des bases synthétiques. Ted lancera le pilote sur le site après le déploiement ; les requêtes L.1 à L.8 préparent ce passage.
- **Le cache et le budget entre deux instances** : ils vivent dans la mémoire du processus.

## Ce qui reste ouvert

- **Sécurité, hors périmètre, non corrigé** : `bibliography.importFromPubMed` (`server/routers/bibliography.ts`) est une `protectedProcedure` ; son entrée `pmid` (texte libre) est collée dans une requête passée à `sql.raw` (`… WHERE notes LIKE '%PMID:${pmid}%'`). Toute session peut donc faire exécuter du SQL. À corriger vite, dans un lot à part (une suggestion de tâche a été ouverte dans la session).
- **Les 10 923 liens du 4 mars** : non touchés. Le pilote les montre (méthode D) avec leur note « Lié automatiquement par LLM » et le contrôle de leur DOI ; leur sort vient avec le lot suivant.
- **`autoLinkByLLM`** écrit toujours « primary_source » : non touché (pas d'appel à `invokeLLM` dans ce lot, et rien à créer).
- **Doublon AX1** dans `research_axes` : signalé, non corrigé (requête L.4).
- **Le menu d'administration** : voir l'écart 1.
- Les 15 points du relevé hors périmètre de l'inventaire (`docs/bibliographie/inventaire.md`, section 7), parmi lesquels : `bibliography_entity_links.bibliography_id` joint à deux tables différentes ; `linkToRecette` et `linkToTerroir` écrivent des types absents de l'énumération ; 32 procédures écrivent dans une table bibliographique avec une simple session ; deux pages appellent une procédure qui n'existe pas (`/bibliographie/export`, `ImportCSV`).
- La ligne du lot E dans `CLAUDE.md` disait l'étape 7 « dans la pull request #9 » : corrigée dans ce lot (fusionnée le 11.12).

## Requêtes à rejouer sur une copie de la vraie base

Les 50 requêtes de l'inventaire (`docs/bibliographie/inventaire.md`, section 5) d'abord. Puis celles-ci, propres au pilote, toutes en lecture.

```sql
-- L.1 Le jeu d'essai existe-t-il, avec ses identifiants ?
SELECT id, name, latin_name, wikidata_qid, ncbi_tax_id, JSON_LENGTH(synonyms) AS synonymes
FROM plants WHERE id IN (150008, 30013, 270006);
SELECT id, name, cas_number, wikidata_qid, inchi_key, chebi_id, JSON_LENGTH(pubchem_synonyms) AS synonymes
FROM molecules WHERE id = 30002;
SELECT id, code, axis_code, name, CHAR_LENGTH(description) AS description, key_topics
FROM research_axes WHERE id IN (4, 30003);
```

```sql
-- L.2 Le référentiel du pilote : sa taille (noms et synonymes lus à chaque construction).
SELECT COUNT(*) AS plantes, SUM(COALESCE(JSON_LENGTH(synonyms), 0)) AS synonymes FROM plants;
SELECT COUNT(*) AS molecules,
       SUM(LEAST(COALESCE(JSON_LENGTH(pubchem_synonyms), 0), 40)) AS synonymes_lus,
       SUM(wikidata_qid IS NOT NULL AND wikidata_qid <> '') AS avec_wikidata,
       SUM(inchi_key IS NOT NULL AND inchi_key <> '') AS avec_inchikey,
       SUM(chebi_id IS NOT NULL AND chebi_id <> '') AS avec_chebi
FROM molecules;
SELECT SUM(ncbi_tax_id IS NOT NULL AND ncbi_tax_id <> '') AS avec_taxon_ncbi,
       SUM(wikidata_qid IS NOT NULL AND wikidata_qid <> '') AS avec_wikidata FROM plants;
```

```sql
-- L.3 Les colonnes de synonymes sont-elles des listes JSON ? (le pilote lit aussi du texte séparé)
SELECT JSON_VALID(pubchem_synonyms) AS json_valide, COUNT(*) FROM molecules
WHERE pubchem_synonyms IS NOT NULL GROUP BY 1;
SELECT JSON_VALID(synonyms) AS json_valide, COUNT(*) FROM plants WHERE synonyms IS NOT NULL GROUP BY 1;
```

```sql
-- L.4 Codes d'axe portés plusieurs fois (le brief signale AX1).
SELECT code, COUNT(*) AS axes, GROUP_CONCAT(id ORDER BY id) AS ids, GROUP_CONCAT(name ORDER BY id SEPARATOR ' | ') AS noms
FROM research_axes GROUP BY code HAVING COUNT(*) > 1;
SELECT axis_code, COUNT(*) FROM research_axes WHERE axis_code IS NOT NULL GROUP BY axis_code HAVING COUNT(*) > 1;
```

```sql
-- L.5 Ce que la méthode D lira pour le jeu d'essai, table par table.
SELECT 'bibliography_entity_links' AS t, entity_type, entity_id, COUNT(*) FROM bibliography_entity_links
WHERE (entity_type = 'plant' AND entity_id IN (150008, 30013, 270006)) OR (entity_type = 'molecule' AND entity_id = 30002)
GROUP BY entity_type, entity_id;
SELECT 'reference_entity_links' AS t, entity_type, entity_id, COUNT(*) FROM reference_entity_links
WHERE (entity_type = 'plant' AND entity_id IN (150008, 30013, 270006)) OR (entity_type = 'molecule' AND entity_id = 30002)
GROUP BY entity_type, entity_id;
SELECT 'bibliography_axis_links' AS t, axis_id, COUNT(*) FROM bibliography_axis_links WHERE axis_id IN (4, 30003) GROUP BY axis_id;
SELECT 'axis_reference_links' AS t, axis_id, COUNT(*) FROM axis_reference_links WHERE axis_id IN (4, 30003) GROUP BY axis_id;
SELECT 'publication_molecule_links' AS t, COUNT(*) FROM publication_molecule_links WHERE molecule_id = 30002;
SELECT 'genomic_plant_links' AS t, plant_id, COUNT(*) FROM genomic_plant_links WHERE plant_id IN (150008, 30013, 270006) GROUP BY plant_id;
```

```sql
-- L.6 Le contrôle des DOI : combien de lots de 100, et les DOI portés par plusieurs fiches.
SELECT COUNT(*) AS fiches_avec_doi, COUNT(DISTINCT LOWER(TRIM(doi))) AS doi_distincts,
       CEIL(COUNT(DISTINCT LOWER(TRIM(doi))) / 100) AS lots_openalex
FROM bibliography_entries WHERE doi IS NOT NULL AND doi <> '';
SELECT LOWER(TRIM(doi)) AS doi, COUNT(*) AS fiches, GROUP_CONCAT(id ORDER BY id) AS ids
FROM bibliography_entries WHERE doi IS NOT NULL AND doi <> ''
GROUP BY LOWER(TRIM(doi)) HAVING COUNT(*) > 1 ORDER BY fiches DESC;
SELECT id, doi FROM bibliography_entries
WHERE doi IS NOT NULL AND doi <> '' AND LOWER(doi) NOT REGEXP '(^|doi.org/|doi:)10\\.[0-9]{4,9}/';
```

```sql
-- L.7 Les liens du 4 mars, tels que le pilote les montrera (aucune écriture).
SELECT entity_type, link_type, notes, COUNT(*) AS liens, MIN(created_at), MAX(created_at)
FROM bibliography_entity_links WHERE DATE(created_at) = '2026-03-04'
GROUP BY entity_type, link_type, notes ORDER BY liens DESC;
SELECT b.id, b.title, b.doi, COUNT(*) AS plantes_liees
FROM bibliography_entity_links l JOIN bibliography_entries b ON b.id = l.bibliography_id
WHERE DATE(l.created_at) = '2026-03-04' AND l.entity_type = 'plant'
GROUP BY b.id ORDER BY plantes_liees DESC LIMIT 20;
```

```sql
-- L.8 Les liens plante–molécule que la méthode A compare, par source.
SELECT source, COUNT(*) FROM plant_molecules GROUP BY source ORDER BY 2 DESC;
SELECT COUNT(*) FROM plant_molecules WHERE plant_id IN (150008, 30013, 270006) OR molecule_id = 30002;
```

Pour mesurer le pilote lui-même, lancer depuis la page, après le déploiement, les six entités du jeu d'essai puis « Contrôler tous les DOI », et garder les sept TSV : l'en-tête de chacun donne les comptes par méthode, le coût et la durée.
