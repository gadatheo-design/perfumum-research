# Correctif — injection SQL dans `bibliography.importFromPubMed`

Branche `claude/great-galileo-fu4ahm`, partie de `main` (`3ef8d26`, fusion de la pull request #9).

## D'où vient ce correctif

L'inventaire du lot L (`docs/bibliographie/inventaire.md`, « Relevé hors périmètre », point 1 : section 6 dans la version d'où vient le brief, section 7 dans celle arrivée dans `main` avec la pull request #11, fusionnée dans ce correctif le 11.12.2026) a relevé que `bibliography.importFromPubMed` (`server/routers/bibliography.ts`), une `protectedProcedure`, collait son entrée `pmid` (`z.string()`, sans forme imposée) dans une requête `sql.raw` quand aucun DOI n'est fourni :

```ts
`SELECT id FROM bibliography_entries WHERE notes LIKE '%PMID:${pmid}%' LIMIT 1`
```

Une apostrophe dans `pmid` sortait de la chaîne : tout compte connecté pouvait écrire du SQL. Le lot L l'a laissé tel quel (règle 11) ; ce correctif le traite, avec un brief écrit pour lui.

Les droits des procédures ne changent pas : « 32 procédures écrivent avec une simple session » (même section, point 9) relève du lot D.

## Commit par commit

### 1. `Test : injection SQL par le PMID de bibliography.importFromPubMed` (4d3e088)

`server/bibliography-injection-sql.test.ts`, sans base. La procédure est appelée par un compte ordinaire (session, rôle `user`) sur une connexion remplacée : `db.getDb()` rend un objet dont `execute` rend chaque requête Drizzle en texte et paramètres (`MySqlDialect.sqlToQuery`) et la garde ; `db.createBibliographyEntry` est remplacé.

Le test exige :
- qu'un PMID qui n'est pas fait de chiffres (`1' OR '1'='1`, `UNION SELECT`, `DROP TABLE`, barre oblique inverse, lettres, vide, espaces) soit refusé (`BAD_REQUEST`) avant toute requête et toute écriture ;
- que le PMID envoyé par le site (`String(art.pmid)`, `client/src/pages/MoleculeDetail.tsx`) passe ;
- que le PMID, le DOI (avec guillemets et SQL) et les identifiants du lien molécule ne soient pas écrits dans le texte de la requête, mais passés en paramètres ;
- qu'un `moleculeId` non entier ou négatif soit refusé.

Vérification : avant le correctif, 12 cas sur 13 échouent, chacun pour la raison attendue (le texte envoyé contient `'%PMID:12345678%'`, le DOI échappé par `JSON.stringify`, `entity_id = 9876`). Poussé seul (règle 9).

### 2. `Bibliographie : importFromPubMed n'écrit plus son entrée dans le SQL` (e2b6514)

- `pmid` : `z.string().regex(/^\d{1,10}$/)` ;
- `moleculeId` : `z.number().int().positive().optional()` ;
- les quatre requêtes de la procédure (recherche par DOI, recherche par PMID, recherche du lien, insertion du lien) passent par le gabarit `` sql`…` `` de Drizzle : chaque valeur part en paramètre lié. Le motif `LIKE` est construit en JavaScript (`%PMID:<pmid>%`) et lié comme une seule valeur, comme le fait déjà `importFromOpenAlex`.

Vérification : le test du commit 1 passe, 13 sur 13.

Ce commit a été poussé avec le commit 3, avant que `pnpm test`, `pnpm check` et `pnpm build:standalone` aient tourné sur lui : écart à la règle 6. Les trois vérifications ont tourné ensuite sur le commit 4, qui le contient (voir plus bas).

### 3. `Test : les autres requêtes du routeur bibliographie, valeurs liées` (202a298)

Relevé des autres `sql.raw` du fichier :

| Procédure | Droits | Valeur venue de l'entrée | Risque avant correctif |
|---|---|---|---|
| `getByMolecule`, `getByPlant`, `getByTerroir`, `getByResearchAxis` | publique | identifiant (`z.number()`) | pas d'injection (zod rend un nombre), mais `Infinity` ou un décimal partait tel quel dans le texte |
| `getByRecette` | administration | identifiant | idem |
| `searchOpenAlexForMolecule` | publique | `moleculeId` | idem |
| `autoLinkByLLM` | session | `batchSize`, `offset` dans `LIMIT … OFFSET …` ; identifiants lus en base dans les insertions | `offset` sans borne ni entier : un décimal ou un négatif donnait une erreur SQL |
| `linkToRecette`, `linkToTerroir`, `linkToPlant`, `linkToMolecule` | administration | `linkType`, `notes` (texte libre) échappés par `JSON.stringify` | `JSON.stringify` n'est pas un échappement SQL : sous `NO_BACKSLASH_ESCAPES`, `\"` ferme la chaîne ; sous `ANSI_QUOTES`, `"…"` devient un identifiant. Injection possible selon le mode du serveur |
| `getLinkStats`, et les deux lectures de `plants` et `molecules` dans `autoLinkByLLM` | — | aucune (texte constant) | aucun ; laissés en `sql.raw` |

`importFromOpenAlex` et `search` étaient déjà paramétrés.

Le test ajoute : chaque `linkTo*` appelé par un administrateur avec un `linkType` et des `notes` piégés, chaque `getBy*` et `searchOpenAlexForMolecule` avec un identifiant ; aucune valeur ne doit apparaître dans le texte de la requête, toutes dans ses paramètres. Une garde relit `server/routers/bibliography.ts` et refuse tout `sql.raw(` dont l'argument contient une interpolation `${`.

Vérification : avant le correctif, 11 cas échouent (le texte contient `DROP TABLE`, `entity_id = 9876`, et la garde relève 13 appels). Poussé avant le correctif (règle 9).

### 4. `Bibliographie : les autres sql.raw du routeur passent en paramètres liés` (41b0a9e)

Les 13 appels `sql.raw` à interpolation deviennent des gabarits `` sql`…` `` ; les `${JSON.stringify(x)}` deviennent `${x}`. Dans `autoLinkByLLM`, `LIMIT` et `OFFSET` passent par `sqlInt()` (`server/db/sqlInt.ts`) : entiers bornés (1 à 20, 0 à `SQL_OFFSET_MAX`), puis liés. `db.execute` de Drizzle passe par `client.query` de mysql2 (valeurs insérées côté client), donc un `LIMIT ?` lié y est accepté par MySQL 8 ; `server/sql-limit-placeholder.test.ts` reste vert.

Vérifications (sur ce commit) :
- `server/bibliography-injection-sql.test.ts` : 25 sur 25 ;
- `pnpm test` : vert, 144 fichiers, 1 921 tests passés, 1 ignoré (déjà ignoré sur `main`) ;
- `pnpm check` : vert (`tsc --noEmit`) ;
- `pnpm build:standalone` : vert.

### 5. `Rapport du correctif : injection SQL dans le routeur bibliographie` (05c95d4)

Ce fichier.

### 6. Fusion de `main` (lot L, pull request #11)

`main` a reçu le lot L pendant que ce correctif attendait. Conflit dans `server/routers/bibliography.ts`, aux seuls imports (`sqlInt` d'un côté, client OpenAlex de l'autre) : les deux sont gardés. Le lot L n'a ajouté aucun `sql.raw` à interpolation (la garde du test le vérifie).

Vérifications après fusion : `pnpm test` vert (152 fichiers, 2 010 tests passés, 1 ignoré), `pnpm check` vert, `pnpm build:standalone` vert.

## Ce qui n'a pas pu être vérifié

- Aucune des requêtes modifiées n'a tourné contre une base MySQL ou TiDB dans cette session : le test remplace la connexion. Le texte SQL est inchangé hors des valeurs, et le gabarit `sql` est déjà employé ainsi dans le même fichier (`importFromOpenAlex`, `search`). `pnpm test:smoke` et `pnpm test:standalone` n'appellent pas ces mutations.
- `autoLinkByLLM` n'est pas appelé par le test (il demande le modèle de langage) ; seule la garde statique le couvre.

## Ce qui reste ouvert (relevé, non corrigé)

1. **Droits.** `importFromPubMed`, `autoLinkByLLM`, `importFromOpenAlex`, `applyEnrichment`, `linkToAxis`, `unlinkFromAxis` écrivent avec une simple session : lot D.
2. **Recherche par PMID trop large.** `notes LIKE '%PMID:123%'` trouve aussi `PMID:1234…` : un article peut être pris pour un autre déjà importé. Comportement d'origine, gardé tel quel.
3. **Jokers dans `importFromOpenAlex`.** `openAlexId` est lié, mais ses `%` et `_` gardent leur sens dans `LIKE` : pas d'injection, une correspondance trop large possible.
4. **`search`** (administration) : `limit` n'a ni borne ni contrainte d'entier.
5. Les autres routeurs n'ont pas été relus dans ce correctif.

## Requêtes à rejouer sur une copie de la vraie base

Avant le correctif, une valeur quelconque pouvait entrer par `pmid`, `linkType` ou `notes`. Lecture seule :

```sql
-- Références PubMed dont la clé n'est pas « pubmed_<chiffres> »
SELECT id, entry_key, LEFT(notes, 200) AS notes, created_at
FROM bibliography_entries
WHERE entry_key LIKE 'pubmed\_%' AND entry_key NOT REGEXP '^pubmed_[0-9]+$';

-- Notes d'import PubMed dont le PMID n'est pas fait de chiffres
SELECT id, entry_key, LEFT(notes, 200) AS notes
FROM bibliography_entries
WHERE notes LIKE '%PMID:%' AND notes NOT REGEXP 'PMID:[0-9]+';

-- Liens dont le type ou la note portent des caractères de SQL
-- (à relire à l'œil : une apostrophe est normale dans une note en français)
SELECT id, bibliography_id, entity_type, entity_id, link_type, LEFT(notes, 200) AS notes, created_at
FROM bibliography_entity_links
WHERE link_type REGEXP '[\'";\\\\]|--' OR notes REGEXP '[\'";\\\\]|--';

-- Mode SQL du serveur (JSON.stringify n'était sûr que sans NO_BACKSLASH_ESCAPES ni ANSI_QUOTES)
SELECT @@GLOBAL.sql_mode, @@SESSION.sql_mode;
```

Une ligne trouvée par l'une de ces requêtes ne se corrige pas à la main : script dans `deploy/`, archive d'abord (règle 7).
