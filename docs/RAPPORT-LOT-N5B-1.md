# Rapport du lot N5b-1 — lire PubChem pour 158 molécules douteuses et 179 fiches sans nom (02.01.2027)

Branche `claude/lot-n5b-lecture-pubchem`, partie de `main` (`ec0734b`, après la fusion du lot N5a). Pull request en brouillon « Lot N5b-1 — lire PubChem (lecture seule) ». Aucune migration. **Rien n'est écrit dans la base, ni par la session, ni par le script livré** : il lit la base et PubChem, puis il imprime. Ni fusion, ni déploiement.

## En bref

- `deploy/nettoyage/n5b-pubchem-lecture.mjs`, deux familles :
  - `--famille=identites` : les 158 molécules de l'annexe (`deploy/nettoyage/n5b/n5b-identites.tsv`, copiée telle quelle), lues trois fois dans PubChem (par l'identifiant, par le numéro CAS, par le nom), puis un avis ;
  - `--famille=noms-qid` : les molécules dont le nom est leur identifiant Wikidata (`^Q[0-9]+$`), lues par leur InChIKey.
- Pas d'option `--appliquer` : le script la refuse, comme toute autre option (code 2). Il n'envoie à la base que des `SELECT`, et ferme sa connexion avant la première demande à PubChem.
- La sortie est faite pour être collée : une ligne d'en-tête, une ligne par fiche, des champs séparés par des tabulations, sans couleur ni barre de progression. Chaque ligne paraît dès que sa fiche est lue. Suivent les repères de la base, le compte des avis, la durée, et en dernier : « Fiches : n ; lues n ; sans réponse n » (et, pour `identites`, « absentes de la base n »).
- La comparaison des formules se fait élément par élément : `C10H16O` = `C₁₀H₁₆O` = `OC10H16`. Elle est écrite une seule fois, dans `deploy/nettoyage/formule-chimique.mjs` (le module du lot D2a), avec `elementsDeLaFormule` et `comparerFormules`.

## Les deux commandes, dans « Shell », sur Render

Après la fusion et la mise en ligne, rouvrir « Shell » (un Shell ouvert avant garde l'ancienne image), puis :

```bash
cd /app && node deploy/nettoyage/n5b-pubchem-lecture.mjs --famille=identites
```

```bash
cd /app && node deploy/nettoyage/n5b-pubchem-lecture.mjs --famille=noms-qid
```

Avant de lire les lignes, comparer les repères :

- `identites` : « Base : 158 fiches présentes, dont 15 sans numéro CAS et 1 sans identifiant PubChem. » Une fiche absente de la base a sa ligne, en fin de liste, avec l'avis « absente de la base ».
- `noms-qid` : « Base : 179 noms, dont 179 avec une InChIKey. »

Un écart de quelques fiches peut venir d'un changement depuis la sauvegarde du 30.12.2026.

Si PubChem bloque l'adresse de Render (voir plus bas), la sortie le dit, la lecture s'arrête et le code de sortie vaut 3 : relancer plus tard, pas tout de suite.

## Commit par commit

| Commit | Ce qu'il fait | Vérification |
|---|---|---|
| `b77f0f1` | Les tests, poussés avant le script (règle 9) : formules, service rejoué, reprise, réponse vide, blocage, un avis par fiche, noms Wikidata, base inchangée, ligne de commande. L'annexe des 158 molécules. Les réponses rejouées (`server/test-support/n5b/`) et l'outil qui les refait (`tools/enregistrer-reponses-n5b.ts`). La suite sur base est inscrite dans `DB_DEPENDENT_TESTS` et `pnpm test:nettoyage`. | `server/nettoyage-n5b-lecture.test.ts` échoue : le script n'existe pas encore. |
| `dee3238` | Le script ; `elementsDeLaFormule` et `comparerFormules` dans `formule-chimique.mjs` (le calcul des masses du lot D2a ne change pas) ; `docs/donnees/tables-lues-par-main.tsv` refait (`pnpm tables-lues` : le script s'ajoute aux lecteurs de `molecules`, 112 → 113 fichiers) ; l'outil d'enregistrement corrigé (il ne démarrait pas : `__dirname` dans un module ES, `await` au premier niveau) et arrêté sans écrire après un blocage ; le rapport ; dans `CLAUDE.md`, une règle et une ligne au tableau des lots, et la ligne du lot N5a passée à « fusionné ». | Voir « Vérifications ». |
| (ce commit) | L'identifiant du commit précédent, dans ce tableau. | — |

## Ce que lit le script

### `--famille=identites`

Pour chaque molécule de l'annexe, dans l'ordre de l'annexe, trois lectures de PubChem :

- **a.** par `pubchem_cid` : titre, formule brute, InChIKey, masse monoisotopique. Une fiche sans identifiant n'est pas lue par ce chemin.
- **b.** par `cas_number`, cherché comme un nom : les identifiants rendus (les trois premiers, puis « (+n) » s'il y en a plus), et pour le premier son titre, sa formule, son InChIKey. Une fiche sans CAS n'est pas lue par ce chemin. Un champ qui porte plusieurs numéros (« 110-41-8; 112-54-9 ») : le premier est lu, et la note le dit.
- **c.** par `name_en` s'il est renseigné, sinon par `name` : de même.

Colonnes de la sortie :

| Colonne | Sens |
|---|---|
| `molecule` | l'identifiant de la fiche sur le site |
| `name`, `chemicalFormula`, `formula`, `pubchem_cid`, `cas_number`, `inchi_key` | la fiche, telle que la base la porte |
| `motif` | le motif de l'annexe (« formule ou CID partagé », « lot des 17-18 mars », « CAS en conflit », « nom en double », séparés par « ; ») |
| `cid_titre`, `cid_formule`, `cid_inchikey`, `cid_masse` | la lecture a. « sans identifiant » si la fiche n'en a pas ; « aucun résultat » si PubChem ne connaît pas l'identifiant |
| `cas_cids`, `cas_titre`, `cas_formule`, `cas_inchikey` | la lecture b. « sans CAS » si la fiche n'en a pas ; « aucun résultat » si PubChem ne connaît pas ce CAS |
| `nom_cherche` | le texte cherché en c. (`name_en`, sinon `name`) |
| `nom_cids`, `nom_titre`, `nom_formule`, `nom_inchikey` | la lecture c. |
| `avis` | conforme, formule, identifiant, à regarder, sans réponse (ou « absente de la base ») |
| `raison` | pourquoi cet avis, en clair ; vide pour « conforme » |
| `notes` | ce qui ne change pas l'avis mais aide à le lire (voir plus bas) |

Dans une cellule, une tabulation ou un retour à la ligne devient une espace : une ligne de la sortie est toujours une fiche, avec le même nombre de champs que l'en-tête.

L'avis, d'après les trois lectures :

- **sans réponse** : l'une des lectures n'a pas eu de réponse, même après la reprise. La raison dit laquelle.
- **formule** : le CAS rend, en premier, l'identifiant de la fiche, mais la formule de PubChem n'est pas `chemicalFormula`. Raison : « PubChem C15H24 ; chemicalFormula C15H26 ». Si seule la charge diffère, la raison ajoute « (même composition, charge différente) ».
- **identifiant** : le CAS rend un autre identifiant que celui de la fiche, et sa formule est `chemicalFormula`. Raison : « le CAS rend le CID 61031 « 2-Methylundecanal » », précédé de « la fiche n'a pas d'identifiant PubChem ; » ou de « l'identifiant de la fiche est inconnu de PubChem ; » quand c'est le cas.
- **conforme** : le CAS rend l'identifiant de la fiche, et la formule de PubChem est `chemicalFormula`.
- **à regarder** : tout le reste, avec la raison. Cinq cas :
  - « sans numéro CAS » ;
  - « CAS inconnu de PubChem » ;
  - le CAS rend plusieurs identifiants, et celui de la fiche n'est pas le premier ;
  - le CAS rend un autre identifiant, d'une autre formule : « le CAS rend le CID 442911 « Humulone », de formule C21H30O5, pas chemicalFormula (C15H24) » ;
  - une formule illisible (`chemicalFormula` vide, ou un texte qui n'est pas une formule).

Les notes :

- ce que porte la colonne `formula` quand elle n'est pas `chemicalFormula` : « la colonne formula porte la formule de PubChem (…) » ou « la colonne formula (…) n'est pas chemicalFormula » ;
- l'InChIKey de la fiche quand elle n'est pas celle de son identifiant ;
- un CAS qui rend plusieurs identifiants ;
- ce que rend le nom : « le nom est inconnu de PubChem », « le nom rend le CID du CAS (…) », « le nom rend un autre CID (…) ».

Le nom ne décide jamais de l'avis : un nom anglais rend souvent un isomère ou un mélange. Il est une indication pour la relecture.

### `--famille=noms-qid`

Les molécules dont `name` est un identifiant Wikidata (`^Q[0-9]+$` ; la règle est relue en JavaScript, pour que « q123 » ou « Q12a » n'entrent pas si la base compare sans la casse). Pour chacune, une lecture par InChIKey : l'identifiant, le titre, le nom IUPAC.

| Colonne | Sens |
|---|---|
| `molecule`, `name`, `inchi_key`, `pubchem_cid` | la fiche |
| `lu_cids` | les identifiants rendus par l'InChIKey, ou ce qui l'a empêché (« aucun résultat », « sans InChIKey », « sans réponse ») |
| `lu_titre`, `lu_iupac` | le titre et le nom IUPAC du premier |
| `accord` | « même CID » ; « autre CID » ; « fiche sans CID » ; « InChIKey inconnue de PubChem » ; « refusée par PubChem » ; « sans InChIKey » ; « sans réponse » |

Le titre de PubChem est souvent un nom commercial ou court (« Guaiacol »), le nom IUPAC un nom systématique (« 2-methoxyphenol ») : les deux sont imprimés, le choix du nom à afficher reste à décider.

## Comment le script parle à PubChem

Le modèle est le serveur (`server/pubchem.ts`) et le lot N3b (`deploy/nettoyage/n3b-verifier.mjs`). Les adresses ont été vérifiées dans la documentation de PUG REST et de « Dynamic Request Throttling » :

- `compound/cid/<cid>/property/Title,MolecularFormula,InChIKey,MonoisotopicMass/JSON` ;
- `compound/name/<texte>/property/Title,MolecularFormula,InChIKey/JSON`, le texte encodé par `encodeURIComponent`. Un texte qui porte une barre oblique part par POST, dans le corps (`name=…`), parce que la barre couperait l'adresse ;
- `compound/inchikey/<clé>/property/Title,IUPACName/JSON`.

Une seule demande par lecture : les propriétés viennent avec les identifiants, sans second aller-retour.

- **Débit.** Cinq demandes par seconde au plus, donc une toutes les 200 ms, l'une après l'autre. Plus lentement si l'en-tête `X-Throttling-Control` passe au jaune (400 ms) ou au rouge (1 s).
- **Reprise.** Une seule, 2 s après l'échec. Comptent comme échec : le réseau, pas de réponse en 30 s, un statut 429 ou 5xx, un corps vide ou illisible. Après deux échecs, la lecture est « sans réponse » et le script passe à la suite.
- **Statuts.** 404 : aucun résultat, sans reprise. 400, 405, 501 : demande refusée, sans reprise ; le message de PubChem est gardé.
- **Blocage.** Si PubChem refuse l'adresse (« On the blacklist », ou un statut Black du compte des demandes), le script s'arrête : insister prolonge le blocage, selon la documentation. Les fiches non lues comptent « sans réponse » ; la sortie le dit ; code de sortie 3.

## Où le site lit `formula`, et où il lit `chemicalFormula`

Relevé sur `main` (`ec0734b`).

- **La fiche d'une molécule** (`/molecules/:id`) ne montre que `chemicalFormula`. `molecules.getById` passe par `getMoleculeById` (`server/db/molecules.ts`), qui lit la table par Drizzle ; le schéma Drizzle ne déclare pas `formula` (`drizzle/schema-modules/molecules.ts`), donc la colonne n'arrive pas. L'en-tête, la fiche à imprimer et la vue en 3D lisent `chemicalFormula` (`MoleculeDetail.tsx`), l'onglet scientifique aussi.
  - L'onglet « Nomenclature » (`MoleculeNomenclatureTab.tsx`) lit `mol.formula`, qui n'arrive jamais : son encadré « Formule moléculaire » et son lien ChemSpider ne s'affichent pas. Relevé, non corrigé.
- **La liste** (`/molecules`, `molecules.catalogue`) : `chemicalFormula`.
- **Trois pages publiques montrent `formula`**, et elle seule :
  - `/correlations` (`server/db/verifiableQueries.ts`, `CorrelationsParfumTabacCannabis.tsx`) ;
  - `/genes-tps` (`server/db/molecules-tps-genes.ts`, `TpsGenesExplorer.tsx`) ;
  - `/graphe-publications-molecules` (`server/routers/research.ts`, `PublicationMoleculeGraph.tsx`).
- **Administration.** `moleculeManager` lit `COALESCE(NULLIF(chemicalFormula, ''), formula)` : `chemicalFormula` l'emporte. La page de remédiation de la qualité des données lit `formula`. `p5data` rend `chemicalFormula` sous le nom `formula`.
- **Qui écrit `formula`.** `pubchemIupac.fetchAndUpdateIupac` et `fetchBatchServer` (`server/routers/pubchem-iupac.ts`) y écrivent la formule de PubChem, trouvée par le CAS ou par le nom, sans toucher `chemicalFormula` ; `n3-molecules.mjs` (lot N3b) aussi. C'est une explication possible des 38 fiches à deux formules ; ce lot ne le vérifie pas.
- **Qui écrit `chemicalFormula`.** L'enrichissement par PubChem ou ChEBI, les imports LOTUS et CSV, la création d'une molécule et la modification par l'administration.

## Combien de temps

Non mesuré : PubChem refuse l'adresse de la session (voir plus bas). Estimation d'après le nombre de demandes :

- `identites` : au plus 158 + 143 + 157 = 458 demandes, moins les lectures sans objet (pas d'identifiant, pas de CAS), plus les reprises. À 200 ms au moins chacune, l'une après l'autre, il faut au moins 1 min 32 s ; avec le temps de réponse habituel de PubChem, compter **2 à 5 minutes**.
- `noms-qid` : 179 demandes, au moins 36 s ; compter **1 à 2 minutes**.

La sortie donne la durée réelle et le nombre de demandes.

## Vérifications

| Vérification | Résultat |
|---|---|
| `server/nettoyage-n5b-lecture.test.ts` (sans base, 25 cas) | vert |
| `server/nettoyage-n5b-lecture-base.test.ts` (base de test MySQL 8, 5 cas) | vert |
| `server/formule-chimique.test.ts` (lot D2a, inchangé) | vert |
| `pnpm check` | vert |
| `pnpm test` | vert (3 128 passés, 1 ignoré), après `pnpm tables-lues` : au premier passage, `server/nettoyage-carte.test.ts` demandait que le script entre dans `tables-lues-par-main.tsv` |
| `pnpm test:nettoyage` (base de test MySQL 8, 27 fichiers) | vert (174) |
| `pnpm build:standalone` | vert |
| `tools/enregistrer-reponses-n5b.ts`, depuis la session | bloqué par PubChem à la première demande : « rien n'est écrit », code 3, `reponses.json` inchangé. Au premier essai, l'outil ne démarrait pas (un `__dirname` dans un module ES) : corrigé. |
| Le vrai PubChem, depuis la session | refusé : « On the blacklist ». Le script s'arrête à la première demande, dit pourquoi (« PubChem refuse cette adresse (…) : lecture arrêtée. Fiches non lues : n, comptées sans réponse. Relancer plus tard. ») et compte les fiches sans réponse. |
| Le script sur la base de test | `identites` : 158 fiches absentes de la base, aucune demande ; `noms-qid` : aucune fiche. |

Ce que couvrent les tests :

- **Formules.** Indices en exposant bas, ordre des éléments, éléments à deux lettres (`CO` n'est pas `Co`), parties séparées par un point, parenthèses, charge. Un texte qui n'est pas une formule est « illisible », jamais égal.
- **Annexe.** 158 lignes, une fois chacune, les quatre motifs.
- **Service.** 200 ms au moins entre deux demandes ; un échec (503, réseau) puis la reprise ; deux échecs : sans réponse, et la suite continue ; un corps vide, une table vide ; 404, 400 ; un nom avec une barre oblique par POST ; un statut rouge qui ralentit ; le blocage qui arrête tout.
- **Avis.** Une fiche par avis ; un champ CAS à deux numéros ; une sans CAS, une sans identifiant, une dont l'identifiant est inconnu de PubChem, une dont le CAS est inconnu ; les notes ; la sortie (en-tête, même nombre de champs, tabulation nettoyée, aucune couleur, le résumé, la dernière ligne) ; une fiche sans réponse ; le blocage en cours de lecture.
- **Noms Wikidata.** Les sept valeurs d'accord ; « q123 », « Q12a », « Q5 » précédé d'une espace et « Guaiacol » ne sont pas retenus.
- **Base.** Les fiches de l'annexe dans son ordre, les absentes à part ; l'annexe du dépôt se lit en entier ; le script n'envoie que des `SELECT`, et la base (molécules et `archive_valeurs`) est la même après.
- **Ligne de commande.** `--appliquer`, une famille inconnue ou absente, une option inconnue : code 2, avant toute connexion. Le texte du script ne porte aucune requête qui écrit.

## Ce qui s'écarte de la demande, ou la précise

- **Arrêt sur blocage.** La demande dit qu'une fiche sans réponse n'arrête pas les autres. C'est le cas. Mais si PubChem refuse l'adresse, le script s'arrête au lieu de continuer : continuer ne rendrait que des « sans réponse », et prolongerait le blocage. Les fiches restantes comptent « sans réponse » dans la dernière ligne.
- **Une colonne `notes`.** Elle s'ajoute aux colonnes demandées. Elle porte ce que la demande ne range dans aucun avis : la colonne `formula`, l'InChIKey, ce que rend le nom.
- **Un état « refusé ».** Une demande que PubChem refuse (400) n'est ni « aucun résultat » ni « sans réponse » : la cellule le dit, avec le message de PubChem. Dans `noms-qid`, cela donne l'accord « refusée par PubChem ».
- **Un champ CAS à plusieurs numéros.** Cherché tel quel, il rendrait « CAS inconnu de PubChem ». Le script lit le premier numéro et le note. La colonne `cas_number` de la sortie garde le champ entier.
- **Une ligne « Base : … ».** Avant le compte des avis, elle donne les repères de la demande (sans CAS, sans identifiant ; noms avec une InChIKey), pour comparer avant de lire.
- **Les réponses rejouées ne sont pas enregistrées.** PubChem refuse l'adresse de la session. Les réponses de `server/test-support/n5b/reponses.json` sont donc construites d'après celles que le lot N3b a enregistrées le 19.12 (`server/test-support/n3b/reponses-molecules.json`) : mêmes identifiants, titres, formules, InChIKey. La masse monoisotopique est recopiée de la masse exacte, qui lui est égale pour ces composés (C, H, O). Les 404 suivent le format de la documentation. `NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-n5b.ts` les refera depuis une adresse que PubChem accepte, en faisant lire les fiches des tests par le script lui-même ; s'il est bloqué, il n'écrit rien.

## Ce qui n'a pas été vérifié

- **Le vrai PubChem.** Aucune réponse réelle n'a été lue par ce script : ni le temps de réponse, ni la forme exacte d'une réponse au POST par nom, ni l'en-tête de limitation sur un vrai passage.
- **La durée.** Estimée, pas mesurée.
- **La base réelle.** Aucun repère n'a été recompté : le script les imprime.
- **TiDB.** `name REGEXP '^Q[0-9]+$'` n'a tourné que sur MySQL 8. TiDB connaît `REGEXP`, et la règle est relue en JavaScript, mais aucun essai n'a été fait.
- **L'adresse de Render.** Rien ne dit si PubChem la bloque aussi. Si c'est le cas, le script le dit dès la première demande.

## Requêtes à rejouer sur une copie de la vraie base

Pour retrouver les repères sans PubChem (lecture seule) :

```sql
SELECT COUNT(*) AS noms, SUM(inchi_key IS NOT NULL AND inchi_key <> '') AS avec_inchikey
  FROM molecules WHERE name REGEXP '^Q[0-9]+$';
```

Pour l'annexe, remplacer `…` par les 158 identifiants de `deploy/nettoyage/n5b/n5b-identites.tsv` :

```sql
SELECT COUNT(*) AS presentes,
       SUM(cas_number IS NULL OR TRIM(cas_number) = '') AS sans_cas,
       SUM(pubchem_cid IS NULL) AS sans_cid
  FROM molecules WHERE id IN (…);
```

## Relevé, hors du lot

- L'onglet « Nomenclature » de la fiche d'une molécule lit `formula`, que `molecules.getById` ne rend pas : son encadré et son lien ChemSpider ne paraissent jamais.
- Trois pages publiques (`/correlations`, `/genes-tps`, `/graphe-publications-molecules`) montrent `formula` et non `chemicalFormula` : pour les 38 fiches à deux formules, elles ne disent pas la même chose que la fiche.
- `pubchemIupac.fetchAndUpdateIupac` écrit dans `formula` la formule trouvée par le CAS ou par le nom, sans contrôle de l'identifiant.
