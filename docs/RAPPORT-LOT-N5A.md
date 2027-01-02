# Rapport du lot N5a — nettoyage : ce qui a été posé sans source, ce qui est mal accroché, ce qui est en double (02.01.2027)

Branche `claude/lot-n5a-nettoyage`, partie de `main` (`d7117cd`). Pull request en brouillon « Lot N5a — nettoyage : sans source, mal accroché, en double ». Aucune migration. **Rien n'est écrit dans la vraie base** : une correction du site (partie A) et six scripts, que Ted lance dans « Shell », sur Render, après la mise en ligne. Ni fusion, ni déploiement.

## En bref

- **A.** Une molécule ou une plante que seule la file de lecture de la littérature désigne peut se supprimer. La fenêtre montre la file à part ; la ligne de file est archivée puis retirée avec la fiche.
- **B.** `n5-retraits.mjs`, huit familles : lignes d'essai, fragments et manuscrits sans édition, liens recette–molécule et recette–matière posés par d'anciens boutons, couples « auto-liaison » sans appui, SMILES rangés dans le nom IUPAC.
- **C.** `n5-fusions.mjs` : 196 fusions de notices (178 groupes) et une matière, par le moteur du lot N2.
- **D.** `n5-preparations.mjs` : 21 préparations rattachées à leur vraie plante, ou détachées.
- **E.** `n5-especes-enonces.mjs` : pour un énoncé relié à une matière, une proposition vers son espèce quand le texte la nomme. Rien n'est accepté.
- **F.** `n5-tables-non-lues.mjs` : les 70 tables que le site ne lit pas, avec leurs lignes et leur dernière écriture. Lecture seule.

Chaque script qui écrit (B à E) : `--liste` par défaut, qui n'écrit rien ; `--appliquer` pour écrire ; `--json` pour une sortie lisible par machine. Toute ligne modifiée ou retirée est d'abord copiée entière dans `archive_valeurs`, origine « nettoyage-N5a », avec sa raison. Rejouer ne fait rien. Une ligne qui n'est plus dans l'état attendu est refusée et nommée, sans rien écrire pour elle (code de sortie 3). La dernière ligne imprimée dit : « Lignes : n à écrire, m écrites. »

## Les étapes de Ted, dans l'ordre

1. **Sauvegarder** la base.
2. **Fusionner** la pull request, puis attendre la **mise en ligne**. Rouvrir « Shell » après la mise en ligne : un Shell ouvert avant garde l'ancienne image.
3. Contrôle, pour comparer avant et après :

   ```bash
   cd /app && node deploy/nettoyage/controle-integrite.mjs
   ```

4. **B, les retraits**, sauf les couples « auto-liaison » :

   ```bash
   cd /app && node deploy/nettoyage/n5-retraits.mjs --liste
   ```

   Comparer aux repères de la sauvegarde du 30.12 ; un écart de quelques lignes s'explique par un changement depuis, un écart plus grand : s'arrêter.

   | Famille | Repère |
   |---|---|
   | `essais` | 7 lignes : `leaf_economies` 5 (30001, 30002, 30003, 30004, 3240006), `curated_journeys` 2 (1, 120001) |
   | `fragments` | 20 fragments sur 29 |
   | `manuscrits` | 16 manuscrits sur 26 |
   | `non-verifie` | 9 fragments et 10 manuscrits |
   | `liens-recettes` | 1 892 lignes sur 2 720 (« auto-liaison » 1 560, « auto-générée » 249, « automatique » 83) ; après : 828 lignes, 243 recettes reliées au lieu de 342 |
   | `liens-matieres` | 6 lignes sur 63 |
   | `iupac-smiles` | 2 361 fiches sur 7 427, dix exemples de chaque côté |

   Puis :

   ```bash
   cd /app && node deploy/nettoyage/n5-retraits.mjs --appliquer
   ```

   Une famille seule : `--famille=essais` (ou `fragments`, `manuscrits`, `non-verifie`, `liens-recettes`, `liens-matieres`, `iupac-smiles`).

5. **B7, les couples « auto-liaison »** (décision de Ted du 02.01.2027 : ils se retirent aussi, archive à l'appui). Cette famille ne part jamais avec les autres : elle demande son nom en toutes lettres.

   ```bash
   cd /app && node deploy/nettoyage/n5-retraits.mjs --famille=couples-famille --liste
   ```

   Repères : 127 lignes « auto-liaison » sur 53 plantes ; à retirer 93 lignes sur 49 plantes ; gardées et listées : 26 qu'un article appuie, 8 qui portent une source. Puis :

   ```bash
   cd /app && node deploy/nettoyage/n5-retraits.mjs --famille=couples-famille --appliquer
   ```

   Ce que le site montre ensuite : voir « B7 sur le site ».

6. **C, les fusions** :

   ```bash
   cd /app && node deploy/nettoyage/n5-fusions.mjs --liste
   ```

   Repères : 196 fusions de notices à faire ; 165 absorbées sans aucun lien ; 37 lignes à rediriger (`bibliography_entity_links` 18, `bibliography_axis_links` 18, `evidence_bibliography_links` 1). Une matière : 510007 dans 120163. Aucune fusion refusée. Puis `--appliquer`. Une famille seule : `--famille=articles` ou `--famille=matieres`.

7. **D, les préparations** :

   ```bash
   cd /app && node deploy/nettoyage/n5-preparations.mjs --liste
   ```

   Repère : 21 à faire, dont 17 changent de plante et 4 sont détachées ; aucune refusée. Puis `--appliquer`.

8. **E, les propositions d'espèce** :

   ```bash
   cd /app && node deploy/nettoyage/n5-especes-enonces.mjs --liste
   ```

   Repères : 21 ponts acceptés vers une matière ; 19 propositions (17 binômes exacts, 2 contenus) ; 2 laissés, dont le texte ne nomme pas l'espèce. Le journal ne donne que des identifiants et le binôme, jamais le texte d'un énoncé. Puis `--appliquer`.

9. **F, les tables que le site ne lit pas** (lecture seule ; coller la sortie à Cowork) :

   ```bash
   cd /app && node deploy/nettoyage/n5-tables-non-lues.mjs
   ```

10. **Vider le cache** : `/admin/services`, bouton « Vider ». Sans cela, une fiche déjà lue garde l'ancienne valeur quelques minutes.
11. Relancer le contrôle d'intégrité (étape 3) et coller la sortie à Cowork.
12. **Décider des propositions d'espèce** dans `/admin/sources/rapprochements`, filtre « Méthode » : « espèce de la matière ». Le sujet ou l'objet d'un énoncé n'a qu'un pont accepté : pour passer de la matière à l'espèce, rejeter d'abord le pont accepté vers la matière (l'énoncé redevient « non rapproché »), puis accepter la proposition vers l'espèce. Le moteur refuse l'ordre inverse : « déjà un rapprochement accepté : le rejeter d'abord ».

Pour revenir en arrière : chaque ligne est entière dans `archive_valeurs`, origine « nettoyage-N5a », avant l'écriture ; `restituer()` (`deploy/nettoyage/commun.mjs`) la remet. Une fusion est aussi dans `fusions`, origine « nettoyage-N5a ».

## Commit par commit

| Commit | Contenu | Vérification |
|---|---|---|
| `d92f90a` Tests d'abord | Les tests de A à E, poussés en échec ; l'annexe `deploy/nettoyage/n5/` (`n5-articles.tsv`, `n5-preparations.tsv`, `n5-matieres.tsv`, recopiés de la demande) ; les suites ajoutées à `DB_DEPENDENT_TESTS` et à `pnpm test:nettoyage`. Les types échouent jusqu'au correctif, comme au lot D2a | Rouges : modules absents, `citations.file` absent |
| `bd6156a` A | `litterature_file` n'est plus une citation (`RETIREES_AVEC_LA_FICHE`, `server/db/citationsFiche.ts`) ; `supprimerFiche()` l'archive puis la retire dans la transaction de la fiche ; la fenêtre la montre à part (`CeQuiCiteLaFiche.tsx`) ; `CitationsDUneFiche` gagne `file`. Le chemin d'essai du lot D2a gagne une étape | `lot-n5a-suppression` (base), `lot-n5a-fenetre` (rendu), `lot-d2a-suppression` (12 tests, le linalol refusé) verts |
| `2a2f3d6` B | `n5-retraits.mjs` et `n5-commun.mjs` (pli, bornes, archive par identifiants, ligne finale) | `nettoyage-n5a-retraits` : 11 tests ; essai en ligne de commande sur la base de test |
| `9c626f6` C à E | `n5-fusions.mjs`, `n5-preparations.mjs`, `n5-especes-enonces.mjs` | `nettoyage-n5a-fusions` (6), `-preparations` (5), `-especes` (5) ; essais en ligne de commande |
| `a16be61` F | `pnpm tables-lues` écrit aussi `deploy/nettoyage/n5/n5-tables-non-lues.tsv` ; `n5-tables-non-lues.mjs` le lit dans l'image ; `docs/donnees/tables-lues-par-main.tsv` refait (les scripts du lot y entrent) | `lot-n5a-tables-non-lues` (4), `nettoyage-carte` (9) |
| `b7b98a5`, `d2fe5b9` | Ce rapport ; `CLAUDE.md` (une ligne, et celle du lot) | — |
| `0ee63ca` B7 décidée | Décision de Ted du 02.01.2027 : `couples-famille` entre dans les étapes (étape 5), garde son nom en toutes lettres ; « B7 sur le site » ; la requête des plantes qui n'auront plus de couple | `nettoyage-n5a-retraits` : 11 tests ; le site avant et après, dans Chromium, sur des fiches inventées puis retirées (aucune ne reste) ; la requête, sur la base de test, dans une transaction annulée |

## A — la file de lecture

`litterature_file` est une file d'attente : une ligne par molécule et par plante. `citationsDeLaFiche()` la comptait comme une citation ; aucune molécule ne pouvait donc se supprimer depuis l'administration.

- `citationsDeLaFiche()` range ses lignes dans `file`, hors de `total` et hors de la liste des citations.
- `supprimerFiche()` refuse tant que `total` n'est pas nul, comme avant. Sinon, dans la même transaction, elle archive la fiche et ses lignes de file (origine « administration-D2a », celle de la suppression, raison « N5a : file de lecture de la littérature, retirée avec la fiche … »), puis retire les unes et l'autre.
- `litterature_lots` et `litterature_lotus_lectures` restent des citations.
- La fenêtre : « File de lecture : 1 ligne, retirée avec la fiche. », sous la liste, comme les journaux.

Repères de la demande : molécules supprimables, 0 avant, 7 après (dont la 1380011) ; plantes, 7 avant, 7 après.

## B — les retraits

Avant tout, la demande voulait savoir si une procédure ou une page lisait `text_fragments` ou `perfumum_manuscripts`. Aucune : ni export Drizzle, ni `FROM`, ni `JOIN` dans `server/`, `client/` ou `shared/` (`docs/donnees/tables-lues-par-main.tsv`, « non, 0 » avant ce lot ; le rapport du parcours 2 du lot X1 les disait déjà « non lues »). Les familles B2 à B4 sont donc livrées.

| Famille | Ce que fait le script | Refus |
|---|---|---|
| `essais` | archive puis retire les lignes dont `sample_id` commence par « TEST-IMG » ou `code` par « TEST-JOURNEY » | une ligne que `journey_items`, `leaf_economy_molecules` ou `sample_images` désigne |
| `fragments` | archive puis retire les fragments dont le manuscrit est absent | — |
| `manuscrits` | archive puis retire les seize codes de la demande ; nomme les codes absents de la base | un manuscrit qu'un fragment désigne encore |
| `non-verifie` | fragments : `confirmed` → `hypothetical`, phrase en tête de `notes` ; manuscrits : phrase en tête de `notes`. Une ligne qui porte déjà la phrase ne change pas | un fragment qui n'est pas `confirmed` |
| `liens-recettes`, `liens-matieres` | archive puis retire les liens dont `notes` porte l'une des trois marques ; compte par marque, recettes reliées avant et après | — |
| `couples-famille` | pour chaque couple « auto-liaison » : gardé s'il a un lien de littérature non rejeté sur le même couple, ou une source ; sinon archivé puis retiré | — |
| `iupac-smiles` | archive la fiche, puis `iupac_name` = NULL | — |

Sans `--famille`, les sept familles passent dans cet ordre, chacune dans sa transaction ; `couples-famille` n'y est jamais : elle part seule, par son nom (étape 5).

### B7 sur le site

Une plante ou une molécule n'a aucun compte enregistré : chaque nombre se calcule à la lecture, dans `plant_molecules`. Un couple retiré disparaît donc partout à la fois, une fois le cache vidé (étape 10). Les couples « auto-liaison » portent la provenance B (« présent dans la base, sans preuve attachée », valeur par défaut du lot N4b) : un visiteur les voit aujourd'hui, à côté des autres.

Joué dans Chromium sur la base de test, avec des fiches inventées puis retirées : une plante qui garde une molécule sur deux, une plante qui n'avait que son couple « auto-liaison », une molécule citée par trois plantes, dont une garde son couple parce qu'il porte une source. Avant, puis après `--famille=couples-famille --appliquer` et le cache vidé :

| Où | Plante qui perd une molécule sur deux | Plante qui n'avait que ce couple |
|---|---|---|
| Portrait, échelle moléculaire | « Moléculaire · 2 » → « · 1 » | « Moléculaire · 1 » → « · 0 », et la phrase de l'absence, hachurée : « Moléculaire — aucune molécule, aucun gène relevé, aucun énoncé public à cette échelle. » |
| Explorateur, liste | « Molécules qu'elle contient · 2 » → « · 1 » ; la molécule retirée et sa phrase (« … contient …, d'après une ligne de composition sans source écrite, 1 % (B) ») disparaissent | « aucune molécule · 0 », puis « Aucune marque dans cette sélection. » ; les commandes du groupe (« elle seule », « masquer », « exclure du calcul les lignes B ») partent avec lui |
| Corolle (`?rendu=graphe`) | 2 marques → 1 ; « Molécules · 2 » → « · 1 » en marge ; les autres marques gardent leur direction | Le dessin reste : le centre, les cercles des articles, la règle de lecture, « Aucune marque à dessiner dans cette lecture. » La catégorie des molécules devient une loge vide, en pointillé (« Vides · 20 » → « · 21 », « Molécules qu'elle contient (aucune molécule) ») |
| Section « Liens et provenance » | non relevée à part | « Aucun lien enregistré. » ; le « pourquoi ? » de la ligne part avec elle |
| Onglet « Réglementation » | « 2 Molécules documentées » → « 1 » | « Aucune molécule documentée pour cette plante. Les associations molécules-plantes permettent d'afficher le profil réglementaire. » |
| Bas de page, « Explorer les connexions de cette plante » | le groupe « Molécules identifiées » perd la molécule | le bloc entier disparaît : il ne portait que ce groupe |

Les plantes qui n'auront plus aucun couple, sur une copie de la vraie base (lecture seule ; essayée sur la base de test, dans une transaction annulée) :

```sql
SELECT p.id, p.name, COUNT(pm.molecule_id) AS couples
  FROM plants p JOIN plant_molecules pm ON pm.plant_id = p.id
 WHERE EXISTS (SELECT 1 FROM plant_molecules a WHERE a.plant_id = p.id AND LOWER(a.notes) LIKE '%liaison%')
   AND NOT EXISTS (
     SELECT 1 FROM plant_molecules b
      WHERE b.plant_id = p.id
        AND NOT (LOWER(COALESCE(b.notes, '')) LIKE '%liaison%'
                 AND (b.source IS NULL OR TRIM(b.source) = '')
                 AND NOT EXISTS (SELECT 1 FROM litterature_liens l
                                  WHERE l.entite_type = 'couple' AND l.entite_id = b.plant_id
                                    AND l.entite_id2 = b.molecule_id AND l.statut <> 'rejeté')))
 GROUP BY p.id, p.name;
```

La fiche de la molécule qui citait ces plantes : « Plantes qui la contiennent · 3 » → « · 1 » dans l'explorateur et dans sa liste ; sa corolle passe de 3 marques à 1. La plante dont le couple porte une source reste, à la même place. Une molécule dont tous les couples partiraient montrerait la même loge vide, côté plantes.

Aucune page ne plante : aucune erreur de script dans la console, avant comme après. Les seules lignes d'erreur relevées sont des ressources externes que le réseau de la session refuse, les mêmes avant et après.

D'autres lectures comptent les mêmes lignes, et baissent avec elles ; je les ai lues dans le code, pas dans Chromium : la liste « Conservation » des plantes (`plants.catalogueConservation`, colonne des molécules), les réseaux plantes–molécules (une plante sans couple en sort, `plantMoleculeLinks.reseau`), les pages de qualité et d'audit de l'administration. Le vérificateur (`deploy/verifier-tidb.mjs`) compte les molécules propres aux plantes menacées (135 et 134 au relevé du 14.11) : un couple retiré peut faire entrer ou sortir une molécule de ce compte. Ces deux nombres ne se corrigent pas pour suivre le nettoyage (consigne de `CLAUDE.md`) ; un écart après B7 se lit dans la liste que le vérificateur imprime.

La fiche d'une recette sans molécule s'affiche sans erreur : voir « Le chemin d'essai ».

## C — les fusions

Le moteur du lot N2 (`fusionner()`, une transaction par fusion) fait tout : archive des deux fiches, champs vides complétés, références de la carte redirigées ou, en conflit, archivées puis retirées, journaux jamais touchés, ligne dans `fusions`. Le script ajoute ses vérifications avant chaque fusion :

- notices : titres égaux une fois pliés (sans accents, en minuscules, tout signe autre qu'une lettre ou un chiffre changé en espace) ; pas d'entrée décrite (`entrees_notion`) sur les deux notices ;
- matière : noms égaux une fois pliés.

Une fiche déjà absorbée donne « déjà faite » ; une fiche absente, un refus nommé.

## D — les préparations

Pour chacune des 21 lignes de `n5-preparations.tsv` : si `plant_id` vaut déjà la plante proposée, « déjà faite » ; s'il ne vaut plus la plante actuelle, refus avec la valeur lue ; si la plante proposée n'existe pas ou est dans `plantes_masquees`, refus. Sinon, la ligne de `raw_materials` est archivée, puis `plant_id` change (ou passe à NULL pour les quatre détachées), sous condition de la valeur lue.

## E — les propositions d'espèce

Pour chaque pont accepté (`rapprochements_proposes` : objet « enonces », champ sujet ou objet, cible « Taxon », statut « Acceptée ») vers une fiche de nature « matière » :

1. l'espèce est celle de `plante_rattachements` (type `matiere_de`) ; une seule, sinon le pont est laissé avec sa raison ;
2. le binôme est le genre et l'épithète du `latin_name` de l'espèce, sans auteur ni « × » (`nomSansAuteur`, lot N3b), plié ;
3. si le texte du champ, plié, est le binôme (« exact ») ou le contient en mots entiers (« contenu »), une ligne « Candidate » est écrite vers l'espèce : méthode « espèce de la matière », indice « matière M ; espèce E (binôme exact | contenu dans le texte) », libellé « nom (nom latin) » comme ailleurs ;
4. rien n'est écrit si une ligne existe déjà pour ce champ et cette espèce (même `cible_cle`, ou cible Taxon de même identifiant), quel que soit son statut.

Le pont accepté vers la matière ne bouge pas ; `enonces.sujet_ref_id` et `objet_ref_id` non plus. La page des rapprochements tire ses méthodes de la base : « espèce de la matière » y paraît sans rien déclarer.

## F — les tables que le site ne lit pas

`pnpm tables-lues` lit le dépôt, sans base. Il cherche, pour chaque table du schéma (le schéma du 14.11 et les migrations), un export `mysqlTable` dans `drizzle/`, puis dans chaque fichier de `server/` (tests exclus) un `FROM` ou un `JOIN` qui la nomme, ou une lecture Drizzle de son export (`.from(x)`, `…Join(x)`, `db.query.x`). Une table sans l'un ni l'autre entre dans `deploy/nettoyage/n5/n5-tables-non-lues.tsv`, avec une phrase qui dit comment c'est établi, et ce que d'autres fichiers en font (nommée dans un outil, écrite par un script de `deploy/`…). Limite : un nom de table calculé (`FROM \`${table}\``) n'est pas vu ; la phrase le signale quand le nom est écrit entre guillemets dans `server/`.

Les 70 tables, au dépôt de ce lot :

`__drizzle_migrations`, `axis_source_nez`, `bibliographie`, `biotech_molecules`, `citizen_observations`, `civilizational_timeline`, `climate_axis_matrix`, `evidence_bibliography_links`, `field_archive_molecule_links`, `genealogy_extended`, `genome_samples`, `genome_sequences`, `gestion_agenda`, `gestion_budget`, `gestion_mentorat`, `glossary_terms`, `heritage_chemotypes_timeline`, `historical_cigarettes`, `historical_trade_routes`, `impact_metrics`, `lost_molecules`, `lost_varieties`, `material_sources`, `memory_olfaction_concepts`, `molecular_comparisons`, `molecular_markers`, `molecule_evidence`, `molecule_recettes`, `olfaction_memory`, `olfaction_memory_article_concepts`, `olfaction_memory_article_sources`, `olfaction_memory_sources`, `olfactory_memories`, `partner_institutions`, `perfumum_fellowships`, `perfumum_fermentation_runs`, `perfumum_gcms_runs`, `perfumum_glossary`, `perfumum_herbarium_samples`, `perfumum_manuscripts`, `perfumum_molecules`, `perfumum_plants`, `perfumum_research_axes`, `projets_artistiques`, `protocol_steps`, `regions`, `research_axes_innovants`, `research_axis_nez`, `research_content`, `research_edges`, `research_entry_axes`, `research_entry_sources`, `research_entry_tags`, `research_tags`, `scent_blends`, `source_article_nez`, `supplier_alternative_links`, `text_fragments`, `tissue_culture_lines`, `tobacco_blends`, `tobacco_cannabis_accord_recettes`, `tobacco_extinct_varieties`, `tobacco_hybrids`, `tps_molecule_links`, `trade_routes`, `variety_historical_records`, `variety_molecular_profiles`, `variety_molecules`, `verified_suppliers`, `vr_scenes`.

À lire avec leur phrase, dans le fichier :

- `glossary_terms` et `perfumum_glossary` sont lus par les scripts du lot V1 (`deploy/glossaire/`), pas par le site ; `molecule_recettes` par `n4-recettes.mjs` (lot N4a, qui l'a vidée) ; `perfumum_manuscripts` et `text_fragments` par `n5-retraits.mjs`.
- `regions` est nommée entre guillemets dans `server/import-utils.ts` et `server/routers/import-export.ts` : un import peut l'écrire par un nom calculé.
- Plusieurs tables ont un export Drizzle sans lecture (par exemple `leaf_economy_molecules`, écrite par les anciennes fusions désactivées) : elles ne sont pas dans cette liste, qui suit la demande (ni déclaration, ni lecture).

Le script du Shell ajoute, pour chacune, le nombre de lignes et la dernière date d'écriture (colonne de mise à jour d'abord, sinon de création), puis les tables de la base que le schéma du dépôt ne connaît pas. Rien n'est retiré.

## Ce qui s'écarte de la demande, ou la précise

1. **Les marques des liens (B5, B6) se lisent sans accents ni casse** : « auto-generee » compte comme « auto-générée ». La colonne `molecules_recettes.notes` est en `utf8mb4_unicode_ci`, où un `LIKE` ignore déjà les accents : le compte de Cowork est sans doute fait ainsi.
2. **B7 se lit sans casse** (« Auto-Liaison » compte), alors que `plant_molecules.notes` est en `utf8mb4_bin`, où un `LIKE` distingue la casse. Si le repère de 127 a été compté avec la casse, le `--liste` peut en trouver davantage : le comparer avant d'écrire.
3. **B7, « non rejeté » est pris à la lettre** : un lien de littérature « retiré » compte comme un appui, et garde le couple. Seuls les liens « rejeté » ne comptent pas.
4. **B4 ne touche pas un fragment dont le manuscrit est refusé par B3** : il reste à décider avec son manuscrit.
5. **C2 vérifie aussi les noms** des deux matières (égaux une fois pliés), comme les titres des notices ; la demande ne le disait que pour les notices.
6. **E ne propose jamais une espèce masquée** (`plantes_masquees`) ; le pont est laissé, avec sa raison.
7. **F** : la liste est un fichier de `deploy/` (le code du site n'est pas dans l'image, la liste si), tenu à jour par `pnpm tables-lues` et par un test.

## Le chemin d'essai

Après les étapes ci-dessus, sur le site en ligne :

1. `/admin/molecules`, supprimer la molécule 1380011 : la fenêtre ne liste aucune citation et dit « File de lecture : 1 ligne, retirée avec la fiche. » ; le bouton « Supprimer définitivement » est actif. (La suppression elle-même est au choix de Ted.)
2. Même page, le linalol : refus, avec la liste de ce qui le cite.
3. Une recette que B5 laisse sans molécule : sa fiche `/recette/<id>` s'ouvre sans erreur.
4. Une molécule dont le nom IUPAC était un SMILES : la fiche n'affiche plus de « Nom IUPAC » ; « (Z)-hex-3-en-1-ol » reste sur sa fiche.
5. `/matieres-premieres/510007` répond 301 vers `/matieres-premieres/120163`.
6. `/admin/sources/rapprochements`, méthode « espèce de la matière » : 19 propositions. Témoin : l'énoncé 11, sujet relié à la fiche 1890009 (une huile), proposé vers l'espèce 3000014.

Les étapes 1 à 4 ont été jouées dans Chromium, sur la base de test, avec des lignes inventées puis retirées :

- 1 : une étape de plus au chemin d'essai du lot D2a (`server/lot-d2a-garde-fou.test.ts`, « 2 bis ») : une molécule que seule la file désigne, la phrase de la file, le bouton actif ;
- 2 : le même fichier, et `server/lot-d2a-suppression.test.ts` ;
- 3 et 4 : une recette sans aucune ligne dans `molecules_recettes`, et une molécule sans `iupac_name`, ouvertes à 390 et à 1 440 px : page servie, titre affiché, aucune erreur dans la console, « Nom IUPAC » absent de la fiche de la molécule (onglet ouvert par défaut). Les seules erreurs vues venaient de l'environnement : PubChem injoignable (le réseau du serveur est coupé ; la page le dit) et une police refusée. Ce passage n'est pas un test du dépôt : il a été joué une fois.

## Vérifications

Toutes jouées après le dernier changement du code et des scripts ; ensuite, seuls ce rapport et `CLAUDE.md` ont changé.

| Vérification | Résultat |
|---|---|
| `pnpm check` | sans erreur |
| `pnpm test` | 233 fichiers, 3 099 réussis, 1 ignoré |
| `pnpm test:nettoyage` | 26 fichiers, 169 réussis |
| `pnpm build:standalone` | construit |
| `pnpm test:standalone` | 13 fichiers, 274 réussis, dont les 14 du chemin d'essai du lot D2a avec son étape « 2 bis » |
| `pnpm test:smoke` | 17 fichiers, 161 réussis |
| Les six scripts en ligne de commande, sur la base de test | `--liste` n'écrit rien ; une option inconnue donne le code 2 ; un refus le code 3 ; sur la base de test, qui n'a aucune des fiches de l'annexe, C et D refusent chaque ligne en la nommant (« fiche absorbée … absente », « préparation absente ») |

## Ce qui n'a pas été vérifié

- **Aucun repère du 30.12 n'a été recompté** : la sauvegarde n'est pas dans cet environnement. C'est l'objet de chaque `--liste`.
- La grammaire des SMILES (B8) a été essayée sur les quatre témoins de la demande et sur des valeurs inventées, pas sur les 7 427 noms réels.
- Les textes des énoncés (E) ne sont ni dans le dépôt ni dans un test : le 19 / 2 de la demande se compare au `--liste`.
- TiDB : les scripts ont tourné sur MySQL 8 seulement. La durée sur la vraie base n'est pas connue ; B8 écrit par paquets de 500, B7 par paquets de 200.

## Relevé, hors du lot

- **L'adresse d'une notice absorbée** (`/articles/<id>`) répondra « introuvable », pas 301 : `server/_core/fichesAbsorbees.ts` ne couvre que les plantes, molécules, recettes et matières. 196 notices sont concernées après C1. Un lien extérieur vers l'une d'elles se perd.
- `regions` n'est lue par aucun `FROM` de `server/`, mais un import la nomme : à regarder avant de la classer « non lue ».
