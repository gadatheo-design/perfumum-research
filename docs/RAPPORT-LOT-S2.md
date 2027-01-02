# Rapport du lot S2 — une seule règle de recherche (01.01)

Branche `claude/lot-s2-recherche`, partie de `main` (`eabaa6c`). Pull request en brouillon « Lot S2 — une seule règle de recherche ».

**Aucune migration, aucune table, aucune écriture en base, aucune dépendance.** `shared/dessin/`, `Explorateur.tsx` et `GrapheEnCorolle.tsx` ne sont pas touchés. Rien n'est fusionné.

## À lire d'abord : la recherche de l'en-tête n'est pas celle que dit le brief

Le brief dit que l'en-tête appelle `search.rapide` par `GlobalSearch.tsx`. **Ce composant n'est monté nulle part.** Le bouton de l'en-tête, l'onglet « Rechercher » du téléphone, « / » et Ctrl+K ouvrent tous le volet `GlobalSearchAdvanced`, qui appelle `search.global`.

- Tout ce que le brief demande est fait dans les deux, `GlobalSearch.tsx` compris.
- Je ne l'ai pas monté : deux fenêtres s'ouvriraient pour un même raccourci.
- **Ne se voient donc pas en ligne** : le groupe « Pages » (A5), les vingt lignes par type et les cinq mots de l'en-tête (C).
- **Se voient** : la règle, les champs, la raison, les trois lettres et les mots, dans le volet et sur `/recherche-globale`.
- Le garde-fou Chromium ouvre ce que l'en-tête ouvre vraiment. `GlobalSearch.tsx` a été essayé dans une copie du site où il était monté : les deux essais de l'en-tête y passent, à 1440 et à 390 px.

**À décider par Ted :** garder le volet seul (et retirer un jour `GlobalSearch.tsx`), ou revenir à l'en-tête rapide.

## Commit par commit

| Commit | Ce qu'il fait |
|---|---|
| `43a03a7` | Les tests, poussés en échec avant le code. |
| `f19324b` | D, E, F : un mot d'un nom composé retrouve son terme ; l'apostrophe sépare les mots d'une définition ; la page autonome reçoit les mêmes règles. |
| `7c7fb63` | A1 à A4, B, C côté serveur. |
| `60048c2` | A4, A5, C à l'écran. |
| le suivant | Ce rapport et `CLAUDE.md`. |

Les champs sont dans `server/db/champsDeRecherche.ts`, la mémoire dans `server/db/colonnesFouillees.ts`, le tri commun dans `server/db/meilleuresLignes.ts`, les mots dans `server/lexique/motsDeLaRecherche.ts`.

## Ce qui s'écarte de la demande, ou la précise

1. **Un masque met jusqu'à une minute à agir dans `search.rapide`.** La liste des plantes masquées est gardée avec les colonnes, parce qu'une frappe ne doit rien lire dans la base. Une plante qu'on vient de masquer peut donc y rester visible une minute. `search.global`, la recherche en ligne, relit cette liste à chaque appel.
2. **Une fiche modifiée se cherche sous son nouveau nom une minute plus tard au plus**, dans les deux. `search.global` affiche toujours la fiche relue.
3. **Une plante masquée n'est pas nommée par un mot**, pour un visiteur, comme le brief l'écrit. Mais `/mots` ne fait pas pareil : il la nomme, d'après le corpus, sans lien.
4. **La raison vaut pour les onze types** de la recherche globale, pas pour trois seulement. Elle dit aussi « nom latin », « catégorie », « formule »… Une ligne venue du dictionnaire dit par quel terme.
5. **Les mots comptent dans `total` et `correspondances`.**
6. **« Mot d'un nom composé » ne nourrit pas les raisons dérivées.** « tutatish » trouve « isiriq tutatish », mais n'amène pas tout ce que ce nom désigne.
7. **L'explorateur reçoit D et E**, puisqu'il passe par `chercherDesMots`. Un repère de ses tests a suivi : « isiriq » trouve aussi « isiriq tutatish » par l'écriture.
8. **Onglets de `/recherche-globale`.** Sur téléphone, la barre d'onglets élargissait la page, déjà avant ce lot. Un huitième onglet l'aggravait : elle défile maintenant dans sa largeur, sur cette page seulement.

## Temps d'une saisie

Base à l'échelle, MySQL 8 local, avec 1,3 Mo de synonymes inventés. Médiane de neuf appels, en millisecondes.

| Saisie | Rapide, avant | Rapide, après | Globale, avant | Globale, après |
|---|---|---|---|---|
| oud | 58,4 | 9,2 | 74,0 | 51,2 |
| rose | 66,3 | 11,8 | 64,9 | 57,8 |
| thé | 30,1 | 8,4 | 64,7 | 32,5 |
| or | 46,0 | 7,0 | 61,7 | 31,5 |
| lav | 52,9 | 11,3 | 71,6 | 33,1 |
| lavande | 70,0 | 8,7 | 72,0 | 48,2 |
| linalol | 54,6 | 9,6 | 67,9 | 33,4 |
| name | 28,7 | 14,5 | 82,8 | 41,2 |

- Une saisie par minute remplit la mémoire : **152 ms** pour la toute première (connexion comprise, 96 avant), puis 72 à 100 ms par relecture.
- La mémoire pèse **23 Mo** dans le serveur, sur cette base.
- Sur TiDB, à la même échelle mais sans les synonymes inventés : 5 à 14 ms en rapide, 25 à 46 ms en globale, après ce lot. Il n'y a pas de mesure « avant » sur TiDB, et la base est ici sur la même machine que le serveur.

## Vérifications

| Commande | Résultat |
|---|---|
| `pnpm check` | vert |
| `pnpm build:standalone` | vert |
| `pnpm test` | 3 105 tests passent, un ignoré |
| `pnpm test:smoke` | 195 passent |
| `pnpm test:standalone` | 268 passent (14 fichiers) |
| `pnpm test:poids` (`POIDS_EXIGER_ECHELLE=1`) | 66 passent, un ignoré |

`test:standalone` et `test:poids` ont été lancés en plusieurs parts, en parallèle ; chaque fichier de la commande a tourné.

**Repères du corpus, tenus par des tests :** les 32 mots des noms composés retrouvent leur terme ; « rue », « syrie », « tutatish » aussi ; « agar » trouve 12 termes par leur définition ; « encens » en trouve 11, contre 8 ; « rue de Syrie » reste « forme exacte ».

## Ce qui n'est pas vérifié

- **La vraie base**, par cette session. La relecture a rejoué depuis le tableau de repères du brief, pour `search.rapide` (section « Relecture du 2 janvier »). La recherche globale reste à rejouer sur une copie.
- **TiDB, en partie.** Les neuf essais de la recherche rapide y passent. Ceux de `lot-s2-base.test.ts` et de `recherche-generale-base.test.ts` n'y tournent pas : leur outil de copie écrit `CREATE TABLE … SELECT`, que TiDB refuse. Les deux recherches y répondent sans erreur pendant la mesure des temps.
- **La mémoire sur Render** : 23 Mo mesurés ici.

Requête de contrôle, sur la copie, pour le poids de ce qui est gardé :

```sql
SELECT COUNT(*), SUM(LENGTH(name) + COALESCE(LENGTH(name_en), 0) + COALESCE(LENGTH(iupac_name), 0)
  + COALESCE(LENGTH(pubchem_synonyms), 0) + COALESCE(LENGTH(olfactiveProfile), 0)) AS octets FROM molecules;
```

## Relecture du 2 janvier

Le code de la branche a été rejoué par la relecture, hors de cette session, sur une copie de la vraie base du 30.12, en visiteur, par `search.rapide` : `colonnesFouillees`, `champsDeRecherche`, `classerLesLignes` et `comparerLesMots` tels quels, la lecture de la base remplacée par les colonnes de la copie.

- **Les treize requêtes de la demande :** molécules, 13 nombres justes sur 13 ; plantes, 13 sur 13 ; les six premiers résultats nommés sont justes.
- **Recettes : 8 sur 13.** Les cinq écarts viennent de la demande, pas du code. Sa partie A2 demande de lire aussi le champ « formula », mais son tableau de repères avait été compté sans lui. Sans ce champ, la branche rend les treize nombres du tableau.

| Saisie | Recettes, bon nombre | Dans le tableau de la demande |
|---|---|---|
| oud | 12 | 6 |
| rose | 24 | 18 |
| pin | 14 | 9 |
| linalol | 3 | 1 |
| linalool | 11 | 3 |

- **Non rejoués par la relecture :** la recherche globale et les repères du corpus.

Le code n'a pas changé pour cela.

**`main` dans la branche.** Les lots X2b (#59) et X2c (#61), tête `d7117cd`, sont entrés par une fusion (`24a4e81`). Un seul conflit, dans le tableau des lots de `CLAUDE.md`. Vérifications rejouées ensuite :

| Commande | Résultat |
|---|---|
| `pnpm check` | vert |
| `pnpm build:standalone` | vert |
| `pnpm test` | 3 129 tests passent, un ignoré |
| `pnpm test:smoke` | 195 passent |
| `pnpm test:standalone` | 276 passent (14 fichiers) |

**`main` dans la branche, seconde entrée.** Le même jour, `main` a reçu le lot N5a (#62) et le lot X2d (#63, puis #64). Sa tête `ec0734b` est entrée par une fusion (`af2570e0`). Trois conflits :

- `CLAUDE.md`, le tableau des lots : lignes X2c, X2d et N5a de `main`, ligne S2 de la branche ;
- `package.json` : `test:nettoyage` de `main` (suites N5a), `test:standalone` de la branche (garde-fou S2) ;
- `docs/donnees/tables-lues-par-main.tsv` : refait par `pnpm tables-lues`, pas résolu à la main. `deploy/nettoyage/n5/n5-tables-non-lues.tsv`, que la même commande écrit, n'a pas changé.

Aucun code du lot S2 n'a changé. L'écart avec `main` porte sur 30 fichiers, tous du lot S2 :

- `CLAUDE.md`
- `client/src/components/GlobalSearch.tsx`
- `client/src/components/GlobalSearchAdvanced.tsx`
- `client/src/components/ResultatsDeRecherche.tsx`
- `client/src/lib/pagesDeLaRecherche.ts`
- `client/src/pages/RechercheGlobale.tsx`
- `docs/RAPPORT-LOT-S2.md`
- `docs/donnees/tables-lues-par-main.tsv`
- `package.json`
- `research/mots/index.html`
- `server/concepts/lecture.ts`
- `server/db/analytics.ts`
- `server/db/champsDeRecherche.ts`
- `server/db/colonnesFouillees.ts`
- `server/db/meilleuresLignes.ts`
- `server/db/recherche-rapide.ts`
- `server/lexique/chercher.ts`
- `server/lexique/motsDeLaRecherche.ts`
- `server/lot-s2-base.test.ts`
- `server/lot-s2-garde-fou.test.ts`
- `server/lot-s2.test.ts`
- `server/mots-explorateur.test.ts`
- `server/plantes-masquees.test.ts`
- `server/recherche-generale-base.test.ts`
- `server/recherche-rapide.test.ts`
- `server/routers/search.ts`
- `shared/comparerLesMots.ts`
- `shared/lexique.ts`
- `shared/raisonDuResultat.ts`
- `vitest.config.ts`

**Le rendu par défaut de l'explorateur (lot X2d).** Aucune page et aucun essai du lot S2 n'ouvre une fiche ni ne compte sur la liste de l'explorateur : rien à adapter.

Vérifications rejouées :

| Commande | Résultat |
|---|---|
| `pnpm check` | vert |
| `pnpm build:standalone` | vert |
| `pnpm test` | 3 140 tests passent, un ignoré |
| `pnpm test:smoke` | 195 passent |
| `pnpm test:standalone` | 296 essais (14 fichiers), en trois parts parallèles : 295 passent du premier coup, un échoue |

L'essai qui a échoué est « une catégorie décochée et un témoin exclu réécrivent l'adresse… » (`server/explorateur-garde-fou.test.ts`, ligne 192), un essai de l'explorateur, hors du lot S2. Il laisse une seconde au dessin pour retirer deux marques, et trois navigateurs tournaient alors sur la même machine. Rejoué seul, le fichier passe trois fois sur trois (15 essais sur 15). La charge est la cause probable, non démontrée ; l'essai n'a pas été modifié.

**`GlobalSearch.tsx`** n'est ni monté ni retiré : Ted tranchera après son essai.

## Croisé, non corrigé

- `docs/admin/procedures-publiques.tsv` n'est pas refait : aucune procédure n'est ajoutée ni renommée, et `pnpm inventaire:procedures` a rendu ici un relevé faux, les autres suites écrivant dans le même journal du serveur MySQL.
- Le volet et `/recherche-globale` demandent deux signes : « 香 » seul n'y est pas cherché. `/mots` le trouve.
- `/recherche-globale` compte les matières premières et les terroirs dans son total, sans section pour les montrer.
- Le surlignage des deux fenêtres marque encore une suite de lettres, même au milieu d'un mot.

## Le chemin d'essai de Ted

Après le déploiement, en visiteur :

1. Ouvrir la recherche de l'en-tête (Ctrl+K), taper **oud**. « Oud de Papouasie » est la seule plante ; aucun « goudron ». Un groupe « Mots » montre عود. Une ligne dont le nom ne porte pas « oud » dit pourquoi elle est là.
2. Taper **lav** : « Lavande aspic » vient en tête des plantes. Taper **peg** : Peganum harmala.
3. Taper **linalool** : les molécules trouvées par un synonyme donnent ce synonyme.
4. Taper **isiriq**, puis **沉香** : le groupe « Mots » s'affiche ; un clic mène à la page du mot.
5. Sur `/recherche-globale`, taper **حرمل**, ouvrir l'onglet « Mots ».
6. Sur `/mots`, taper **rue** (trouve « rue de Syrie »), puis **agar** (12 termes, par leur définition).
