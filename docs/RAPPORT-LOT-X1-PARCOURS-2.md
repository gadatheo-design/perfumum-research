# Lot X1, parcours 2 — les noms d'une matière, et l'entrée par une graphie

Consigne du 27.12. Branche `claude/lot-x1-parcours-2`, partie de `main` (`b78ac00`). Pull request en brouillon. **À ne pas fusionner avant l'essai de Ted.**

Ni migration, ni import, ni publication, ni écriture : le lot ne fait que lire. Rien n'a été lancé sur la vraie base. Les tests et les captures utilisent un jeu inventé (`server/test-support/x1-noms.ts`) ; rien des notes de Ted, ni aucune ligne d'un vrai jeu local, n'est dans le dépôt ou dans ce rapport.

> **Doublon tranché.** Une autre session avait construit en grande partie la même chose dans la pull request #43 (branche `claude/lot-x1-explorateur`). Ted garde la #44 (28.12) : la #43 ne se fusionne pas.

## Le chemin exact à essayer

Remplacer `<site>` par l'adresse du site d'essai. Faire le tour une fois en visiteur (fenêtre privée), une fois en administrateur.

| Étape | Adresse | Ce qu'on doit lire |
|---|---|---|
| 1. Le dossier | `<site>/plantes/150008?rendu=dossier` | la nature ; le taxon 3030020, avec la raison et l'origine du rattachement ; les préparations par catégorie ; les molécules par source de ligne, avec « aussi sur le taxon » ; les articles ; les énoncés publics ; les noms. Écrire dans « Ma question » : l'adresse prend `question=…`. Passer à « Liste » puis revenir : seul `rendu` change |
| 2. Les noms | la même page, tout en bas | pour chaque forme : écriture détectée, langue, source, statut. Sur une forme venue d'un énoncé, « voir le passage » ouvre la carte en volet ; y suivre un pont vers un axe ou une autre fiche, puis « retour » |
| 3. La graphie | « chercher cette graphie », ou `<site>/explorer?q=Aquilaria%20malaccensis&question=ma%20question` | les fiches, préparations, molécules et énoncés publics qui la portent, avec la colonne. Ouvrir un résultat, puis « retour » deux fois : 150008 revient avec la question, la sélection et le dossier |
| 4. Un nom latin | `<site>/explorer`, taper « Aquilaria », ou `<site>/explorer?q=Aquilaria` | matières, taxons, préparations, énoncés publics ; en ouvrir un : son dossier |
| 4. Une graphie han | `<site>/explorer?q=沉香` | ce que portent les énoncés publics, sinon la phrase d'absence ; la graphie intacte à l'écran et dans l'adresse |
| 4. Une graphie arabe | `<site>/explorer?q=عود` | de même, lue de droite à gauche, dans le champ aussi |

Avec le jeu local chargé, ses formes viennent dans leur bloc « jeu local privé (non publié) », sous la réponse de la base.

### Préparer le site d'essai

Pas à pas dans `docs/DEPLOIEMENT.md`, « Un site d'essai en lecture seule ». Le second service prend l'image `claude-lot-x1-parcours-2`, le compte TiDB qui n'a que `SELECT`, `SITE_LECTURE_SEULE=1`, `SITE_ACCESS_PASSWORD`, et `JEU_LOCAL_PRIVE=/etc/secrets/formes.json` pour le fichier que Ted dépose lui-même en fichier secret.

**Toute personne qui entre sur ce site voit le jeu local** : le code ne le charge qu'en lecture seule et derrière la porte d'accès (« Complément du 29.12 »). `JEU_LOCAL_PRIVE` ne se pose pas pour autant sur le site public. Le journal du démarrage dit combien de formes sont lues, que le fichier est absent ou illisible, ou que le jeu est ignoré et pourquoi.

## Ce qui était déjà posé, et réutilisé

La sélection dans l'adresse, `relations.sousGraphe`, `exploration.comparer`, la liste, le graphe, la frise, le fil d'enquête, la carte d'un énoncé et ses branches, le site en lecture seule. Les groupes « rattachement » et « préparations » existaient ; il y manquait la raison et l'origine du rattachement, et la catégorie d'une préparation. « Ma question » n'existait pas.

## Ce qui est construit

- **Le groupe « noms »** de `relations.sousGraphe`, pour une plante, une molécule ou un énoncé.
- **`exploration.chercher`**, publique, et l'entrée « Entrer par un nom » sur `/explorer` sans centre.
- **Le rendu « dossier »** d'une plante : la lecture de la liste, rangée par niveau. Il ne compte rien lui-même. Les catégories qu'il ne range pas (terroirs, recettes…) sont nommées en bas, avec leur compte.
- **Le jeu local privé** : un bloc à part, sigle P, une ligne par ligne du fichier.
- **« Ma question »** : 200 caractères au plus, clé `question`. Elle suit d'une vue à l'autre, revient avec « retour » et figure dans l'export Markdown du fil.
- **`dir="auto"`** sur toute graphie : noms, résultats, champ de recherche, carte d'un énoncé, fil.

## Ce qui est lu, ce qui est calculé, ce qui vient d'un exemple local

| Lu | Colonnes |
|---|---|
| `plants` | `name`, `latin_name`, `synonyms`, `nature` |
| `raw_materials` | `name` (cherché et montré) ; `category`, `plant_part`, `latin_name`, pays, méthode et emplois (détails du dossier) |
| `molecules` | `name`, `name_en`, `pubchem_synonyms` |
| `enonces` (publics seulement) | `sujet`, `objet`, `assertion` |
| `rapprochements_proposes` | les ponts acceptés |
| `plante_rattachements` | `type`, `raison`, `origine` |
| `plant_molecules` | `source`, `provenance`, et les molécules du taxon pour la trace |
| `plantes_masquees` | les fiches à écarter |

| Calculé, jamais enregistré | Règle |
|---|---|
| l'écriture | l'alphabet Unicode de chaque lettre : latine, han, arabe, devanagari, grecque, autre. La plus représentée d'abord, la première rencontrée à égalité, puis les autres. Sans lettre : « autre ». Les kana, le cyrillique et l'hébreu sont « autre » |
| la langue | jamais déduite du texte. La colonne la donne (`latin_name`, `synonyms` : latin scientifique ; `name_en` : anglais), sinon « non renseignée » |
| porter une graphie | la chaîne est contenue dans la forme ; casse et accents ignorés pour les lettres latines seulement. Le grec, l'arabe et le han se comparent à l'identique |
| « aussi sur le taxon » | la molécule a une ligne visible sur la fiche à laquelle celle-ci est rattachée. Rien n'est additionné |

**D'un exemple local** : le mécanisme seulement. Le fichier est lu une fois au démarrage et gardé en mémoire. Il n'entre ni en base, ni dans un compte, ni dans l'empreinte, ni dans un export. `.gitignore` et un test écartent tout `*formes*.json`.

## Les repères chiffrés

**Ils ne sont pas recalculés ici** : la règle 1 de `CLAUDE.md` interdit la vraie base à cette session, et aucun instantané ne lui a été donné. Aucun écart ne peut donc être expliqué. Les requêtes ci-dessous les refont ; elles passent sans erreur sur la base de test, en MySQL 8 et en TiDB v8.5.0.

| Repère (copie du 20.12) | Requête |
|---|---|
| 150008 : 10 préparations, dont une d'une autre espèce | 2 |
| 127 lignes citant LOTUS, 14 sans source | 3 |
| « aussi sur le taxon » : 126 | 4 |
| 3 articles, 3 énoncés publics | 5 |
| « Aquilaria » : quatre matières, des taxons visibles | 6 |
| 607 énoncés, dont 429 publics (27.12) | 7 |
| graphies han et arabes | 8 |

Un écart possible d'avance : le dossier compte des molécules, la requête 3 compte aussi des lignes. Un article relié par un énoncé ou par la littérature peut s'ajouter à ceux de la requête 5.

```sql
-- 1. La fiche 150008 : ses noms, sa nature, son rattachement et sa raison.
SELECT p.id, p.name, p.latin_name, p.nature, JSON_LENGTH(p.synonyms) AS synonymes, r.type, r.espece_id, r.raison, r.origine
  FROM plants p LEFT JOIN plante_rattachements r ON r.plant_id = p.id WHERE p.id = 150008;

-- 2. Ses préparations par catégorie (repère : 10, dont une d'une autre espèce : lire latin_name).
SELECT category, COUNT(*) AS n, GROUP_CONCAT(CONCAT(id, ' ', name, ' [', COALESCE(latin_name, '—'), ']') ORDER BY id SEPARATOR ' ; ') AS preparations
  FROM raw_materials WHERE plant_id = 150008 GROUP BY category ORDER BY category;

-- 3. Ses lignes de molécules par source (repères : 127 citant LOTUS, 14 sans source).
SELECT COALESCE(source, 'sans source écrite') AS source, COUNT(*) AS n, COUNT(DISTINCT molecule_id) AS molecules
  FROM plant_molecules WHERE plant_id = 150008 GROUP BY 1 ORDER BY n DESC;

-- 4. La trace « aussi sur le taxon » (repère : 126), liens P et N écartés comme pour un visiteur.
SELECT COUNT(DISTINCT a.molecule_id) AS aussi_sur_le_taxon
  FROM plant_molecules a JOIN plante_rattachements r ON r.plant_id = a.plant_id JOIN plant_molecules b ON b.plant_id = r.espece_id AND b.molecule_id = a.molecule_id
 WHERE a.plant_id = 150008 AND a.provenance NOT IN ('P', 'N') AND b.provenance NOT IN ('P', 'N');

-- 5. Ses articles (repère : 3), puis ses énoncés publics à pont accepté (repère : 3), avec le côté où est posé le pont.
SELECT entity_id, bibliography_id, provenance FROM bibliography_entity_links WHERE entity_type = 'plant' AND entity_id = 150008;
SELECT e.id, e.cle, r.champ, e.sujet, e.objet FROM enonces e JOIN rapprochements_proposes r ON r.objet_table = 'enonces' AND r.objet_id = e.id
 WHERE e.publique = 1 AND r.statut = 'Acceptée' AND r.cible_type = 'Taxon' AND r.cible_id = 150008 ORDER BY e.id;

-- 6. « Aquilaria » : fiches plante visibles, par nature (repères : matières 210038, 240002, 600002, 1950002 ; taxon 2011071).
SELECT COALESCE(nature, 'non précisée') AS nature, COUNT(*) AS n, GROUP_CONCAT(id ORDER BY id) AS fiches FROM plants
 WHERE (name COLLATE utf8mb4_unicode_ci LIKE '%aquilaria%' OR latin_name COLLATE utf8mb4_unicode_ci LIKE '%aquilaria%' OR CAST(synonyms AS CHAR) COLLATE utf8mb4_unicode_ci LIKE '%aquilaria%')
   AND id NOT IN (SELECT plant_id FROM plantes_masquees) GROUP BY nature;

-- 7. Les énoncés, publics et non publics (repère du 27.12 : 607, dont 429 publics).
SELECT publique, COUNT(*) AS n FROM enonces GROUP BY publique;

-- 8. Où se lisent des lettres han ou arabes. Comptes seulement ; pour les énoncés, publics seulement.
SELECT 'plants' AS ou_, SUM(CONCAT_WS(' ', name, latin_name, CAST(synonyms AS CHAR)) REGEXP '[一-鿿]') AS han, SUM(CONCAT_WS(' ', name, latin_name, CAST(synonyms AS CHAR)) REGEXP '[؀-ۿ]') AS arabe FROM plants
UNION ALL SELECT 'raw_materials', SUM(name REGEXP '[一-鿿]'), SUM(name REGEXP '[؀-ۿ]') FROM raw_materials
UNION ALL SELECT 'molecules', SUM(CONCAT_WS(' ', name, name_en, CAST(pubchem_synonyms AS CHAR)) REGEXP '[一-鿿]'), SUM(CONCAT_WS(' ', name, name_en, CAST(pubchem_synonyms AS CHAR)) REGEXP '[؀-ۿ]') FROM molecules
UNION ALL SELECT 'enonces publics', SUM(CONCAT_WS(' ', sujet, objet, assertion) REGEXP '[一-鿿]'), SUM(CONCAT_WS(' ', sujet, objet, assertion) REGEXP '[؀-ۿ]') FROM enonces WHERE publique = 1;

-- 9. Le poids du balayage d'une recherche.
SELECT COUNT(*) AS molecules, ROUND(SUM(CHAR_LENGTH(CAST(pubchem_synonyms AS CHAR))) / 1e6, 1) AS millions_de_caracteres FROM molecules;
EXPLAIN SELECT id FROM molecules WHERE CAST(pubchem_synonyms AS CHAR) COLLATE utf8mb4_unicode_ci LIKE '%aquilaria%';
```

## Vérifications

| Vérification | Résultat |
|---|---|
| `pnpm test` | 216 fichiers, 2 707 réussis, 1 ignoré, `main` (lot N4f) fusionné dans la branche |
| `pnpm check` | 0 erreur |
| `pnpm build:standalone` | construit |
| `lot-x1-noms` (nouveau), `lot-x1-base`, `lot-x1-parcours`, `lot-r4-base`, MySQL 8 | 59 sur 59 |
| `lot-x1-noms`, `lot-x1-base`, `lot-x1-parcours`, TiDB v8.5.0 | 43 sur 43, avant le dernier commit de code (le mot « espèce » ou « variété » dans un résultat) |
| Chromium, parcours 2 (`explorateur-noms-garde-fou`, nouveau) | 5 sur 5 : les quatre étapes en visiteur et en administrateur, l'adresse identique après « retour », l'arabe de droite à gauche, l'absence, le jeu local, 390 px |
| Chromium, parcours 1 (`explorateur-garde-fou`) | 15 sur 15 |
| Chromium, garde-fou complet et administration | 184 sur 184, avant le dernier commit de code |
| `pnpm test:smoke` | 152 sur 153, avec d'autres suites en parallèle sur le même serveur. L'échec, `champs-sensibles`, lit le journal général de ce serveur et y trouvait leurs requêtes ; rejoué seul : 5 sur 5 |
| `pnpm test:poids`, base à l'échelle | 66 réussis, 1 ignoré ; `exploration.chercher` rend 32 Ko au plus dans mes mesures |
| Inventaires (`inventaire:procedures`, `tables-lues`) refaits, `carte-des-references --verifier` | à jour |

Après cette fusion de `main`, ont été rejoués : `pnpm test`, `pnpm check`, la construction, les suites sur MySQL 8 et les deux suites Chromium de l'explorateur.

**Pas vérifié** : les repères chiffrés, le temps de réponse sur TiDB Cloud, les adresses du chemin sur le vrai jeu, l'image Docker (construite par le workflow à la poussée).

## Choix à relire

1. **`q` et la question ont deux clés.** `q` est la graphie cherchée, `question` le texte libre.
2. **Un énoncé ne nomme que d'un côté.** Si le pont vers la fiche est posé sur le sujet, seul le sujet entre dans ses noms : l'objet parle d'autre chose. Un énoncé au centre donne ses deux côtés.
3. **L'administration voit deux comptes d'énoncés.** La liste du parcours 1 lui montre encore les énoncés non publics ; le dossier et les noms, non, comme le demande la consigne. Le dossier le dit.
4. **Une plante masquée n'est jamais trouvée**, administrateur compris.
5. **Un résultat plante s'ouvre sur son dossier**, les autres en liste ; une préparation, sur sa page.
6. **L'ordre des résultats** : d'abord ceux que leur nom principal porte, puis l'alphabet. Aucun score.
7. **La recherche dans le jeu local** porte sur la graphie seule, pas sur la translittération ni la traduction.
8. **Les filtres de sigle et de date** ne touchent pas les noms : une forme n'est pas un lien.
9. **« Voir le passage »** ne s'affiche pas quand la source est la page ouverte : « lue sur cette fiche ».

## Limites

- **La recherche balaie les tables** : aucun index ne sert un « contient ». Sur la base à l'échelle, elle prend 20 à 40 ms, et environ 0,25 s quand chaque molécule reçoit 4 000 caractères de synonymes inventés. Le temps sur TiDB Cloud n'est pas mesuré ; la requête 9 donne le volume réel.
- **80 caractères au plus** par recherche. Une forme plus longue (un sujet d'énoncé, souvent) a son bouton désactivé, avec la raison.
- **Un accent écrit en deux caractères** dans la base (forme décomposée), au milieu d'un mot, peut échapper à la présélection SQL.
- **Un énoncé dont le texte porte un lien vers l'espace de notes** est montré sans ce lien, comme partout depuis le lot S1.
- **Non lus** : `text_fragments`, `perfumum_manuscripts`, `olfactory_term_pilot_proposals` et les glossaires. Ils peuvent porter des graphies.
- **`raw_materials.latin_name`** se lit dans le dossier, mais n'est ni un nom compté ni une colonne cherchée : la consigne ne la cite pas.

## Pas commencé, comme demandé

Les fiches peut-être équivalentes, les axes par voie nommée, le portrait dans l'explorateur, la recherche globale (S2), l'index sur `litterature_liens`.

## Commits

Les tests sont poussés avec le code : ce sont des ajouts, pas des correctifs.

| Commit | Objet |
|---|---|
| `43fbb0d2` | Formes : détecter une écriture, dire une langue sans la deviner, comparer une graphie telle quelle |
| `abe7557a` | Adresse : la question et la graphie y vivent, le dossier est un rendu d'une plante |
| `d9063868` | Dossier : la même lecture que la liste, rangée par niveau, sans compter ailleurs |
| `aa2e283f` | Jeu local privé : lu d'un fichier du serveur (JEU_LOCAL_PRIVE), jamais en base ni dans le dépôt |
| `a0ad7908` | Noms et recherche : le groupe « noms » de relations.sousGraphe et exploration.chercher |
| `f31a5957` | Explorateur : le dossier, les noms, l'entrée par une graphie, « Ma question » |
| `35c569ae` | Tests des noms : unitaires et sur la base, données inventées |
| `f320cbf5` | Explorateur : étiquettes au-dessus des champs, le statut nommé ; une lecture plafonnée n'est pas dite une absence |
| `051a7c55` | Chromium : le parcours 2 rejoué, en visiteur puis en administrateur, avec et sans jeu local |
| `e1760d00` | Inventaires refaits : exploration.chercher, tables lues |
| `59aae77a` | Déploiement : JEU_LOCAL_PRIVE sur le site d'essai, en fichier secret |
| `cef9e626` | Recherche : un taxon dit s'il est espèce ou variété |
| ce commit | Rapport et consignes |

## Complément du 29.12

Branche `claude/lot-x1-garde-jeu-local`, partie de `main` (`600e6fb`). Ni migration, ni import, ni publication.

### Le jeu local ne se charge que sur un site d'essai

**Construit** (`c59024d`). Le jeu n'est lu que si le site est en lecture seule **et** derrière la porte d'accès. Les deux conditions ont déjà une lecture commune dans le serveur, employée telle quelle : `siteEnLectureSeule()` (`server/_core/lectureSeule.ts`) et `isAccessGateEnabled()` (`server/_core/accessGate.ts`). Sinon le jeu est « ignoré » : fichier pas ouvert, pas de clé `jeuLocal`, pas de bloc, pas de mention au bandeau, une ligne au journal avec ce qui manque.

La porte est « active » dès que `SITE_ACCESS_PASSWORD` n'est pas vide : c'est la définition existante, un mot de passe fait d'espaces compte donc comme renseigné.

### Le test de la garde `/admin`

**Cause.** Elle est dans le test, pas dans la garde. `visit()` lisait l'écran une fois, 0,3 s après le « calme du réseau ». Or ce calme peut venir trop tôt, de deux façons reproduites ici :

- **`auth.me` lente** : le service worker du site (`/sw.js`) relaie la requête, et Playwright ne la voit pas tant qu'elle n'a pas répondu. Retardée de 3 s, le calme est annoncé après 1 s environ et le test lit « Vérification de l'accès » : même échec, sur les deux mêmes pages.
- **Processeur lent** (ralenti quinze fois) : le calme est annoncé avant que la page soit montée ; l'écran est vide.

Dans les deux cas, « Accès réservé » vient ensuite. Le journal de l'exécution en échec ne dit pas laquelle des deux s'est produite.

**Construit** (`09a5117`). L'écran est attendu 15 s au plus avant d'être lu. Aucune page retirée, aucune relance. Un échec dit ce que la page affichait et les appels vus, avec leur réponse. Un cas nouveau retient `auth.me` : pendant l'attente, rien d'autre que l'attente et aucun autre appel ; ensuite, « Accès réservé ».

**Contre-épreuves** (hors dépôt) : `auth.me` retardée de 3 s, le test échoue sans l'attente et passe avec elle ; avec une session administrateur à la place du compte ordinaire, donc des pages réellement ouvertes, il échoue toujours.

**Relevé, non corrigé** : le test « avec une session administrateur, la garde laisse passer » lit lui aussi l'écran sans attendre. Sur une page encore en attente, il pourrait passer à tort.

La pull request #47 corrigeait déjà ce test, sans le message ni le cas demandés ici. Ce complément la remplace.

### Deux questions

**1. Une espace au début ou à la fin est-elle gardée ?** Oui, partout : elle est cherchée telle quelle. Ni le champ (`ChercherUneGraphie.tsx`), ni l'adresse (`adresseDeLaRecherche`, `lireRecherche`), ni la procédure (`estCherchable` ne regarde que si la graphie est vide), ni la comparaison (`motifContient`, `contient`) ne la retirent. Essayé dans Chromium, sur le jeu inventé :

| Saisie | Adresse | Réponse |
|---|---|---|
| `Lignaria` | `?q=Lignaria` | 4 résultats |
| `Lignaria` et une espace à la fin | `?q=Lignaria%20` | 4 résultats : dans chacun, une espace suit le mot |
| une espace, puis `Lignaria` | `?q=%20Lignaria` | 1 résultat |
| `Lignaria ficta` | `?q=Lignaria%20ficta` | 2 résultats |
| `Lignaria ficta` et une espace à la fin | `?q=Lignaria%20ficta%20` | aucun |

- **Ce que lit le visiteur quand rien ne la porte** : sa graphie, puis « Aucune fiche, aucune préparation, aucune molécule, aucun énoncé public ne porte cette graphie. » Rien ne lui dit qu'une espace est en cause, et elle ne se voit guère à l'écran. Un copier-coller avec une espace de trop donne donc une fausse absence.
- **Deux exceptions.** Une espace tapée telle quelle au bout de l'adresse est ôtée par le navigateur, avant le site ; écrite `%20` ou `+`, elle est gardée. Une graphie faite seulement d'espaces n'est pas cherchée : le bouton est inactif, l'adresse est lue comme sans graphie.

**2. Un plafond de débit s'applique-t-il à `exploration.chercher` ?** Oui, le plafond général de l'API : 300 appels par quart d'heure et par adresse IP (`RATE_LIMITS.generale`, `server/_core/rateLimiter.ts`), posé sur `/api/trpc` dans `server/_core/index.ts`, avant tRPC. Mesuré : le 301e appel reçoit 429, avec `Retry-After`.

- Ce compte est partagé avec toutes les lectures ordinaires du visiteur. Aucun plafond n'est propre à cette recherche.
- Un appel groupé compte pour un, quel que soit le nombre de procédures qu'il porte.
- Le compteur vit en mémoire, par processus : il repart à zéro au redémarrage. Derrière un proxy, il ne distingue les visiteurs que si `TRUST_PROXY` est renseignée.

### Vérifications

Rejoué après le dernier commit de code (`09a5117`) ; seul ce commit de documents vient ensuite.

| Vérification | Résultat |
|---|---|
| `pnpm test` | 2 741 réussis, 1 ignoré, dont `jeu-local-garde` (nouveau) |
| `pnpm check`, `pnpm build:standalone` | sans erreur |
| `lot-x1-noms`, `lot-x1-base`, `lot-x1-parcours`, `lot-x1-suite`, `lot-r4-base`, MySQL 8 | 70 sur 70 |
| Chromium : `explorateur-noms-garde-fou` | 6 sur 6, dont la variable sans la lecture seule, puis sans la porte d'accès |
| Chromium : `explorateur-garde-fou`, `explorateur-suite-garde-fou`, `lot-i1-garde-fou` | 20 sur 20 |
| Chromium : `garde-admin` | 10 sur 10 : 141 pages `/admin`, 270 pages publiques |

**Pas vérifié** : le site d'essai réel sur Render ; TiDB (aucune requête n'a changé) ; ici, `standalone-garde-fou`, `test:smoke` et `test:poids`, que la CI joue.
