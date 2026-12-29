# Rapport du lot I1 — l'import transporte trois champs, la publication se fait par import (28.12)

Branche `claude/lot-i1-import`, partie de `main` (`28ed092`, parcours 2 de X1 fusionné). Pull request en brouillon « Lot I1 — import : trois champs, énoncés masqués, publication par import ».

**Rien n'a été lancé sur la vraie base** : ni import, ni publication, ni migration. Tout a tourné sur des bases locales (MySQL 8.0.46 et TiDB v8.5.0, conteneurs), avec des énoncés inventés. Ce rapport ne cite aucune clé d'énoncé réelle.

## En bref

- Un paquet peut dire d'un énoncé la nature du lien, la portée et la référence vérifiée. Les trois se lisent sur le site public, pour un énoncé public seulement.
- Un paquet peut marquer un énoncé « masqué » ; il le reste jusqu'à un geste à la main.
- La règle de publication ne s'applique plus qu'à un import choisi, après sa liste. Ni la page, ni le serveur, ni le script ne publient toute la base d'un coup.
- **À lire avant de jouer une migration : sur TiDB 8.5.0, rejouer `ADD INDEX IF NOT EXISTS` crée un second index, sans nom.** Le fichier de ce lot l'évite ; ceux des lots N4 et S1 l'écrivent (voir « Relevé »).

## Pour Ted, dans l'ordre

1. Jouer `deploy/schema/migrations/2026-12-28-lot-i1-import.sql` sur TiDB (Cowork en prépare la copie à coller). **Avant la fusion** : sans les colonnes, les énoncés ne se lisent plus, ni en public ni en administration.
2. Jouer la première requête de contrôle, et garder son résultat.
3. Fusionner, attendre le déploiement.
4. Repasser les paquets refaits sur `/admin/sources/import` : l'aperçu, puis « Appliquer ». L'aperçu liste les énoncés publics que le paquet masquera.
5. Lire la table par import sur `/admin/sources/enonces`, rejouer la requête, puis publier un import à la fois.

Un énoncé réécrit par un paquet passe sous le numéro du nouvel import ; un énoncé « inchangé » garde l'ancien. Les nombres par import bougent donc après l'étape 4.

## Ce qui est construit, commit par commit

| Commit | Contenu |
|---|---|
| `8804349` | Les tests, poussés avant le code (règle 9). Lancés alors : 21 échecs dans les deux fichiers sans base. |
| `6d212a0` | La migration, son retour, le schéma Drizzle. |
| `f422a9c` | Les trois champs sur la carte, la page et la liste publiques. |
| `a757876` | Le paquet, le plan, l'import, l'aperçu. |
| `7b4b589` | La règle par import : serveur, script, page ; les filtres. |
| `820f77e` | L'index retiré puis ajouté, pour se rejouer sans effet sur TiDB. |
| `98ffe1c` | `CLAUDE.md`, deux tests qui suivent. |
| `1f42cdf` | Une donnée d'essai du garde-fou, la taille d'un titre. |
| dernier | Ce rapport. |

## La migration

| | |
|---|---|
| Fichier | `deploy/schema/migrations/2026-12-28-lot-i1-import.sql` |
| Retour | `deploy/schema/migrations/2026-12-28-lot-i1-import-retour.sql` (retire les colonnes avec leur contenu) |
| `enonces` | `nature_du_lien` varchar(100), `portee` text, `reference_verifiee` text ; facultatives, vides |
| `litterature_liens` | index `litterature_liens_entite2_idx` (`entite_type`, `entite_id2`) |
| Vue `relations` | **pas refaite** : elle nomme ses colonnes une à une et n'en lit aucune des trois |
| La rejouer | en entier, sans effet ; l'index du lot est reconstruit |

**L'index, vérifié par `EXPLAIN`** sur une base à l'échelle (37 820 couples), pour les plantes d'une molécule lues par la vue :

| | Avant | Après |
|---|---|---|
| MySQL 8 | `litterature_liens_uq`, environ 51 900 lignes estimées | nouvel index, 6 lignes |
| TiDB 8.5 | `litterature_liens_uq`, 37 817 lignes parcourues | nouvel index, 5 lignes |

**Jouée deux fois, retirée deux fois, rejouée deux fois**, dans une base jetable, avec comparaison des colonnes et des index à chaque pas : sur TiDB, les fichiers tels quels. MySQL 8 ne connaît pas `IF [NOT] EXISTS` dans un `ALTER` : le test y ôte ces mots et tait la seule erreur qu'ils tairaient. Les fichiers tels quels ne se jouent donc que sur TiDB, comme aux lots N4 et S1.

## Le paquet et l'import

| Clé | Absente | Présente et vide | Autre valeur que prévu |
|---|---|---|---|
| `nature_du_lien` | valeur du site gardée | colonne vidée, après archive | gardée telle quelle, signalée |
| `portee`, `reference_verifiee` | valeur du site gardée | colonne vidée, après archive | — |
| `publication` | rien ne change | rien ne change ; signalé si l'énoncé est masqué | ignorée, signalée |

« masqué », selon l'état de l'énoncé sur le site :

| État | Ce que fait l'import |
|---|---|
| nouveau | créé non public, `publie_le` et `publie_par` renseignés |
| jamais décidé | même marquage, après archive |
| public par la règle | masqué, après archive ; compté à part, avec sa liste |
| réglé à la main | publication jamais touchée ; signalé s'il est public |

Un paquet qui porte des marques est refusé si le compte est inconnu. Le journal a une ligne « masqué » par énoncé, avec son état d'avant.

## La règle de publication

| | |
|---|---|
| En attente | non rejeté, non public, jamais décidé (inchangé) |
| Périmètre | les énoncés en attente **d'un import**, le dernier qui a écrit l'énoncé |
| Sans import | l'aperçu rend une ligne par import ; appliquer est refusé |
| Avec un import | la liste entière (clé, statut, début de l'affirmation) et le compte par statut |
| Condition pour écrire | l'import, et le nombre que la liste a montré ; sinon refus, rien d'écrit |
| Ce qui est écrit | archive de la ligne, puis `publique = 1`, `publie_par = 0` (inchangé) |
| Jamais publiés | les rejetés, les masqués, ceux d'un autre import |

```bash
node deploy/sources/s1-publier-enonces.mjs
```

```bash
node deploy/sources/s1-publier-enonces.mjs --import=12
```

```bash
node deploy/sources/s1-publier-enonces.mjs --appliquer --import=12
```

Le bouton « publier » d'un énoncé seul, à la main, n'a pas changé.

## Les colonnes publiques de la carte

Liste écrite dans `server/test-support/champs-sensibles.ts` (`COLONNES_PUBLIQUES_D_UN_ENONCE`). Un test remplit toutes les colonnes d'un énoncé, lit la carte en visiteur et échoue si une autre sort.

`id`, clé courte, `assertion`, `sujet`, `predicat`, `objet`, `type_relation`, **`nature_du_lien`**, **`portee`**, `statut`, `niveau_preuve`, `confiance`, **`reference_verifiee`**, `date_verification`, `date_verification_texte`, `justification`, `conditions`, `mecanisme`, `type_transformation`, `entree_avant_transformation`, `entree_apres_transformation`, `produits_emissions`, `effet_olfactif`, `echelle`, `reversibilite`, `processus_central`, `etiquettes`, `methode`, `sujet_type`, `sujet_ref_id`, `objet_type`, `objet_ref_id`, `extrait`, `cree_le`, `modifie_le`, `statut_modifie_le`, `publique`, `publie_le`.

Jamais : `sources_texte`, `import_id`, `sujet_sur_le_site`, `objet_sur_le_site`, `publie_par`, la clé entière.

## Choix à relire

1. **« Réglé à la main » protège la publication, pas le texte.** Les autres champs d'un tel énoncé suivent le paquet, comme avant.
2. **Un énoncé sans import ne se publie qu'un par un.** Il a sa ligne dans la table, sans bouton.
3. **Le filtre « site public » partage les énoncés en trois** : publics, en attente, « masqués ou rejetés ». Un rejeté jamais décidé n'est ni en attente, ni masqué par quelqu'un : il est dans le troisième groupe.
4. **« Masqué par décision »** remplace « masqué à la main » sur le badge : rien en base ne distingue un masque posé par un paquet, sauf le journal de l'import.
5. **Dans la liste `/enonces`**, la portée et la référence sont coupées à 300 caractères ; la page les donne entières.
6. **Le nombre attendu ne prouve pas que la liste est la même** : un énoncé sorti et un autre entré entre l'affichage et le clic se compensent. Le brief demandait le nombre ; la fenêtre est courte.

## Requêtes de contrôle (lecture seule)

L'état par import, avant et après :

```sql
SELECT e.import_id, COUNT(*) AS enonces, SUM(e.publique = 1) AS publics,
       SUM(e.publique = 0 AND e.publie_par IS NULL AND e.statut <> 'Rejetée') AS en_attente,
       SUM(e.publique = 0 AND e.publie_par IS NOT NULL) AS masques
  FROM enonces e GROUP BY e.import_id ORDER BY e.import_id;
```

Ce que portent les trois champs :

```sql
SELECT SUM(nature_du_lien <> '') AS nature_du_lien, SUM(portee <> '') AS portee,
       SUM(reference_verifiee <> '') AS reference_verifiee
  FROM enonces;
```

```sql
SELECT nature_du_lien, COUNT(*) AS n FROM enonces GROUP BY nature_du_lien ORDER BY n DESC;
```

Les index sans nom laissés par une migration rejouée (aucune ligne attendue) :

```sql
SELECT TABLE_NAME, SEQ_IN_INDEX, COLUMN_NAME FROM information_schema.STATISTICS
 WHERE TABLE_SCHEMA = DATABASE() AND INDEX_NAME = '' ORDER BY TABLE_NAME, SEQ_IN_INDEX;
```

## Vérifications

Rejouées sur le dernier commit de code, `1f42cdf` ; le commit d'après n'ajoute que ce rapport.

| Vérification | Résultat |
|---|---|
| `pnpm test` (accès réservé compris) | 2 730 réussis, 1 ignoré |
| `pnpm check` | sans erreur |
| `pnpm build:standalone` | construit |
| `pnpm test:smoke` (champs sensibles compris) | 154 sur 154 |
| `pnpm test:standalone`, ses cinq fichiers lancés en deux groupes | 206 sur 206, dont le parcours Chromium du lot (2) |
| `pnpm test:sources`, où entre la suite du lot (11), sur MySQL 8 et TiDB 8.5 | 84 sur 84, deux fois |
| `lot-s1-base`, sur MySQL 8 et TiDB 8.5 | 26 sur 26, deux fois |
| `pnpm test:poids`, base à l'échelle | 66 réussis, 1 ignoré |
| Inventaire des procédures | inchangé : aucune procédure publique de plus |
| Carte des références, tables lues | à jour |

Jouées avant ce commit, non rejouées depuis (il ne touche qu'une donnée de test et la taille d'un titre) :

- les suites sur base des lots R1, R4, X1, L3, des couples et des relations, sur MySQL 8 : 179 sur 180 ; l'échec existe déjà sur `main` (point 4 du relevé) ;
- les types des pages touchées, par un contrôle à part : aucune erreur dans leurs fichiers. `pnpm check` ne lit pas les pages (choix écrit dans `tsconfig.check.json`).

Le parcours du brief, sur base : A a trois énoncés en attente, B deux, plus un masqué par le paquet et un à la main. La règle sur A en publie trois ; les lignes de B sont identiques avant et après ; B repassé sans la marque ne démasque rien ; B à l'identique rend « inchangé ».

## Ce qui n'a pas été vérifié

- La vraie base, les vrais paquets : le nombre de masques et d'énoncés en attente se lira dans l'aperçu.
- La version de TiDB Cloud : tout a été joué sur TiDB v8.5.0 en conteneur.
- La suite d'intégration entière (`pnpm test:integration`) : seules les suites citées ont tourné.
- L'intégration continue, à lire sur la pull request.

## Relevé, non corrigé (règle 11)

1. **Migrations N4 et S1 : `ADD INDEX IF NOT EXISTS`.** Si l'une a été rejouée sur TiDB, la table porte un index de plus, sans nom, sur les mêmes colonnes. Sans effet sur les résultats ; il ralentit un peu les écritures. La requête ci-dessus le dit. S'il y en a un, ``ALTER TABLE `<table>` DROP INDEX ``;`` l'a retiré sur TiDB v8.5.0, sans toucher à l'index nommé. Le rapport du lot S1 disait « jouée deux fois » : sans erreur, mais les index n'avaient pas été recomptés.
2. **Un énoncé public que le paquet passe à « Rejetée » reste public.** Le changement de statut fait sur le site le masque ; l'import, non. Antérieur au lot.
3. **Un énoncé rejeté alors qu'il était public, puis rétabli, redevient « en attente »** : le changement de statut efface `publie_par`. La règle peut donc le publier avec son import.
4. **`server/lot-r1-base.test.ts` échoue sur `main`** (1 cas sur 35) : la carte rend depuis X1 un champ `fiche` que le test n'attend pas. Aucun workflow ne lance cette suite.
