# Rapport du lot L4 — relecture ciblée de LOTUS, et reprise de la #20

Branche `claude/lot-l4-relecture-lotus`, partie de `main` (`adb1007`, lot N3a fusionné) le 18.12.2026. Pull request en brouillon « Lot L4 — relecture LOTUS » (#29). La pull request du lot N3b (#28) a été fusionnée le 19.12 : `main` a été fusionnée dans la branche (`f633cb4`). Deux conflits : la ligne N3b et la ligne L4 du tableau des lots de `CLAUDE.md`, gardées toutes deux ; `docs/donnees/tables-lues-par-main.tsv`, refait par `pnpm tables-lues`. N3b ne touche aucun fichier du lot L4. Après la fusion : `pnpm check` 0, `pnpm test` 2 354 réussis, 1 ignoré (sans base : Docker n'était plus disponible dans le conteneur) ; les suites avec base tournent dans la CI.

**Aucune migration.** Le lot n'ajoute aucune colonne : la note « même QID que la fiche N » est écrite dans `litterature_lotus_lectures.erreur` (voir le point 2).

**Rien n'a été lancé sur la vraie base.** Les tests ont tourné sur la base de test (MySQL 8, conteneur local), avec des données synthétiques. La seule lecture extérieure est celle du service SPARQL public de Wikidata, pour enregistrer les réponses rejouées par les tests (`tools/enregistrer-reponses-lotus-pages.ts`). Aucun fichier de `deploy/nettoyage/` ni `n2-lotus-cibles.tsv` n'a été modifié (session N3b en parallèle).

## En bref

- **La vraie cause des délais dépassés.** Un énoncé de LOTUS sans référence laisse `?ref` libre quand il entre dans le `SERVICE` fédéré vers query-scholarly : le service parcourt alors tous les DOI. D'où les délais dépassés, les « SPARQL HTTP 502 » et les JSON coupés vers 237 Ko des gros taxons. La requête donne maintenant à ces énoncés une référence fictive, `urn:perfumum:sans-reference` (`BIND(COALESCE(?refLue, …) AS ?ref)`), qui ne correspond à aucun DOI. Vérifié en direct le 18.12 :
  - *Juniperus communis* (Q26325) en une seule requête : erreur 500 après 60 s avant, 260 lignes en 0,47 s après ;
  - *Cannabis sativa* (Q26726) : 751 lignes en 0,6 s ; *Salvia officinalis* (Q1111359) : 865 lignes en 0,7 s ;
  - chacun des gros taxons du brief répond en moins d'une seconde.
- **La lecture par pages** (point 1) reste en place comme filet : 500 lignes par page, une page en panne réessayée puis redécoupée jusqu'à 125 lignes.
- **Un QID lu une fois par lecture** (point 2) : les ~30 variétés de Cannabis ne font plus qu'une requête.
- **« Lire les QID jamais lus » et « Lire ces fiches »** (point 3) : une lecture limitée, après un coup d'œil sur la liste.
- **La #20 reprise** (point 4) : douze commits repris par `cherry-pick -x`, quatre écartés (points 1 et 2 de la #20, refaits par le lot N2), un refait (l'inventaire).
- **Le profil à l'échelle** suit le relevé de Cowork du 18.12, après l'application LOTUS 120001 : `plant_molecules` = 41 751, `bibliography_entries` = 6 706. Les deux anticipations sont retirées.

## Point 1 — Une requête par pages pour les gros taxons

- `lotusQueryForTaxonPage(qid, { offset, limit })` (`server/bibliographie/lotus.ts`) : sous-requête ordonnée sur le composé, la référence, l'InChIKey et le libellé, `LIMIT`/`OFFSET`, puis le bloc des références. La requête du pilote (`lotusQueryForTaxon`) n'est pas modifiée : les réponses enregistrées du pilote en dépendent.
- `lireTaxonParPages` (`server/litterature/lotusPages.ts`) lit jusqu'à une page incomplète ou au plafond `LIMITE_LOTUS_PAR_PLANTE` (3 000). Pour chaque page :
  - deux essais, sauf pour un délai dépassé ou un refus de débit, qui passent directement au redécoupage ;
  - une erreur 4xx ou un QID invalide arrête la plante tout de suite (redécouper ne servirait à rien) ;
  - sinon la page est redécoupée en deux moitiés, jusqu'à 125 lignes ;
  - au bout, la plante est « erreur » avec un message qui dit la page, la taille atteinte et le nombre de requêtes.
- Délai client de 55 s (`DELAI_SPARQL_LOTUS_MS`), un seul essai interne de `sparqlQuery` par appel, pause de 2 s avant chaque requête sauf la première.
- `shared/lectureLotus.ts` range « terminated » parmi les erreurs de réseau, et le message d'un JSON coupé parmi les réponses illisibles.
- **Même résultat qu'en une requête.** Le test compare les énoncés lus par pages à ceux d'une réponse enregistrée en une seule requête, comme des ensembles : le service ne garde pas l'ordre de la sous-requête après la fédération.

## Point 2 — Un QID lu une seule fois par lecture

- `groupesDeLecture` (`server/litterature/lotusParTaxon.ts`) regroupe les fiches d'une lecture par QID. La fiche lue est la cible du fichier des cibles (`decisionDuQid`, qui sait lire une clé E et suit les fusions) si elle est parmi les fiches, sinon la plus petite.
- Les autres fiches reçoivent une ligne « lu », 0 énoncé, et `même QID que la fiche N` dans `erreur`. Si la lecture du QID échoue, elles sont « erreur » avec `même QID que la fiche N : <message>`.
- **Pourquoi la colonne `erreur` plutôt qu'une colonne nouvelle :** la migration du lot L3 est appliquée sur TiDB et ne se modifie plus. Une note dans une colonne de texte libre existante (varchar 500) évite une migration pour une indication de lecture ; l'aperçu et la reprise ne lisent que `etat` et `enonces`.
- Un QID dont la cible est vide n'est pas lu : ses fiches reçoivent l'état « sauté » et `QID sauté (fichier des cibles) : <règle>`. La page compte les « sautées ».
- La reprise d'une lecture coupée ne relit ni un QID déjà lu, ni un QID sauté.
- `ciblerParTaxon` reçoit aussi les fiches qui ont partagé une lecture, pour que l'aperçu compte un QID une fois.

## Point 3 — « Lire les QID jamais lus » et « Lire ces fiches »

- `litterature.lotus.qidJamaisLus` (admin) : les fiches dont le QID actuel n'a aucune ligne « lu » dans `litterature_lotus_lectures`, toutes lectures confondues. Un QID lu avec 0 énoncé compte comme lu, comme un QID lu sur une autre fiche. N'écrit rien.
- `litterature.lotus.listeDesFiches` (admin) : la même liste pour des identifiants donnés. Les identifiants inconnus et les fiches sans QID sont listés à part.
- `lancerLecture` reçoit un `motif` (« jamais-lus » ou « choisies »), écrit dans la note du lot.
- Sur `/admin/bibliographie/lotus` : le bouton « Lire les QID jamais lus » et le champ « Lire ces fiches » (virgules ou espaces) montrent d'abord la liste : nombre de fiches, de QID, et pour chaque QID le nom, la clé E, la fiche lue et la cible. Rien ne part avant « Lancer la lecture de ces N fiches ».
- L'aperçu et « Appliquer » ne changent pas. Le test fait une lecture limitée, son aperçu, puis applique deux fois : aucun couple ni lien en double.

## Point 4 — La #20 reprise sur `main`

| Commit L4 | Commit #20 | Objet | Repris tel quel ? |
|---|---|---|---|
| `9a1ef1a` | `2a613b2` | Test : l'export BibTeX complet en fichier daté, la procédure bornée | oui |
| `e806a6e` | `487ce52` | Export BibTeX : `GET /exports/bibliographie.bib`, compressé, ETag, sans les fiches masquées | conflit dans `server/_core/index.ts` : seul l'enregistrement de la route est gardé ; `marquerLotsInterrompus` de la #20 est écarté, `main` a `interrompreLotsEnCours` (lot N2) |
| `0523881`, `f4c8551` | `8369a83`, `94d5c80` | Profil à l'échelle : volumes attendus après LOTUS | oui, puis remplacés par le relevé du 18.12 (`05e2e18`, `7392a0b`) |
| `24896a8`, `30f64a7` | `8d227e6`, `e90dad1` | Les deux grands réseaux : `plantMoleculeLinks.reseau`, « Charger plus », filtres par familles | conflit dans `package.json` (`test:smoke`) : la liste de `main` gardée, le test du réseau ajouté |
| `f3a9115`, `277e206` | `4ef9451`, `6a26e86` | `plants.getEndangered` par pages ; `tabacs.getWithMolecules` ; palette AX1–AX12 ; `.env.docker.example` ; ligne OAuth | conflit dans `package.json` : `finitions-l3-base.test.ts` ajouté à `test:smoke` |
| `06f5bce` | `32440a5` | Bibliographie globale : la requête d'export jamais lancée est retirée ; `CLAUDE.md` | conflit dans `CLAUDE.md` : la ligne « Finitions L3 » du tableau et la puce « Lectures de LOTUS (finitions L3) » sont écartées (elles décrivaient les points 1 et 2 de la #20) |
| `7dce389`, `15e5c49` | `6740b35`, `c51f857` | `tabacs.getWithMolecules` ne rend pas `internal_notes` | oui |
| `488bff1` | `0034806` | Test des pages de liste : un titre cherché unique | oui |
| `43d4ba0` | — | `docs/donnees/tables-lues-par-main.tsv` refait (`pnpm tables-lues`) | refait : la carte de `main` a des scripts que la #20 n'avait pas |
| `166d06b` | `5b5701d` | Inventaire des procédures publiques | refait par `pnpm inventaire:procedures` sur `main`, plutôt que repris (le fichier de la #20 date d'avant les lots N2 et N3a) |

**Non repris :** les commits `1f1e5da`, `d15db13`, `f247da9` et `d8c2c5b` de la #20 (lectures interrompues au démarrage, « Abandonner », aperçu juste). Le lot N2 les a refaits autrement sur `main` ; la version de `main` est gardée.

## Le profil à l'échelle

- `deploy/test-db/echelle-reelle.json` : `plant_molecules` = 41 751, `bibliography_entries` = 6 706, relevé de Cowork du 18.12.2026, après l'application LOTUS 120001. `anticipations` est vide ; l'origine du profil dit d'où viennent ces deux comptes. Leur taille moyenne d'une ligne reste celle du 12.12 (357 et 1 049 octets) : Cowork ne l'a pas relevée de nouveau.
- L'export BibTeX est pesé à toutes les fiches du profil, au lieu de 7 000 écrit en dur.
- **Au facteur 2,5**, `TEST_DB_COUPLES_FACTEUR` multiplie le nouveau compte : 41 751 × 2,5 ≈ 104 378 couples (et non plus 78 710). La mesure est donc plus sévère que les 79 000 couples attendus aux finitions L3.

## Commit par commit

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| `9a1ef1a` … `488bff1` | Reprise de la #20 (tableau du point 4). | `pnpm check` 0 ; `pnpm test` : 1 échec, `tables-lues` pas à jour, corrigé par le commit suivant. |
| `43d4ba0` | `tables-lues-par-main.tsv` refait. | `server/nettoyage-carte.test.ts` vert. |
| `d6cde0e` | Test rouge : lecture par pages (une page, trois pages, JSON coupé puis page redécoupée, délai, 502 puis succès, échec jusqu'au bout, même résultat qu'en une requête) ; réponses enregistrées `server/test-support/litterature/lotus-pages/`, outil d'enregistrement, requête par pages. | Rouge : `lireTaxonParPages` absent. |
| `55d3457` | Test rouge : « terminated », JSON coupé, message de redécoupage rangés dans la bonne sorte d'erreur. | Rouge, 3 cas. |
| `d60f84e` | `lotusPages.ts`, `lireLotus` par pages, `shared/lectureLotus.ts`, rejeu des pages dans `rejouerLeReseau`. | 34 tests sur 34 ; `pnpm test:litterature` 49 sur 49. |
| `8b13f30` | Test rouge : un QID lu une fois (trois fiches, une requête ; QID sauté ; reprise sans relecture), cas d'erreur et de relecture mis à jour. | Rouge. |
| `1efc230` | `decisionDuQid`, `groupesDeLecture`, boucle de lecture par groupe, état « sauté ». | `pnpm test:litterature` 53 sur 53 ; `pnpm test:nettoyage` 54 sur 54 ; `pnpm check` 0. |
| `a918622`, `2b0dafc` | Test rouge : liste des QID jamais lus (matière sans QID et espèce au QID jamais lu, QID lu sur une autre fiche, QID lu avec 0 énoncé), « Lire ces fiches », lecture limitée suivie de l'aperçu et de deux applications, accès réservé. `2b0dafc` : la catégorie des fiches d'essai (`resine`), refusée par l'`ENUM`. | Rouge : procédures absentes. |
| `536f0e6` | `listeDesQidJamaisLus`, `listeDesFiches`, procédures, `motif`, composant `LectureLimitee`. | `pnpm test:litterature` 57 sur 57 ; `pnpm check` 0. |
| `05e2e18` | Test rouge : le profil suit le relevé du 18.12, sans anticipation. | Rouge, 4 cas. |
| `7392a0b` | Profil, poids de l'export à toutes les fiches du profil, `CLAUDE.md`. | `server/profil-echelle.test.ts` 56 sur 56. |
| `c7165f3` | `CLAUDE.md` : lectures de LOTUS du lot L4, ligne du lot. | — |
| `25e57de` | `tables-lues-par-main.tsv` refait : `lotusEnMasse.ts` lit `nettoyage_cles`. | `server/nettoyage-carte.test.ts` 9 sur 9. |
| `166d06b` | `docs/admin/procedures-publiques.tsv` refait. | — |

Chaque test rouge a été poussé avant son correctif.

## Contrôles de fin

Joués le 18.12 sur le dernier état de la branche, base de test MySQL 8 rechargée avant chaque suite qui écrit.

| Contrôle | Résultat |
|---|---|
| `pnpm test` | 2 339 tests réussis, 1 ignoré, 1 échec : `tables-lues-par-main.tsv` pas à jour (point 3). Refait (`25e57de`) ; le test en cause passe ensuite (9 sur 9). |
| `pnpm test:litterature` | 57 sur 57 (2 fichiers). |
| `pnpm test:nettoyage` | 54 sur 54 (7 fichiers). |
| `pnpm test:sources` | 52 sur 52 (7 fichiers). |
| `pnpm test:smoke` | 146 sur 146 (15 fichiers). |
| `pnpm build:standalone`, puis `pnpm test:standalone` | construction réussie ; 158 sur 158 (garde-fou et garde de l'administration : 265 pages publiques sans refus). |
| `POIDS_EXIGER_ECHELLE=1 pnpm test:poids`, facteur 1 (41 751 couples) | 66 réussis, 1 ignoré (les couples LOTUS projetés, sans objet sans facteur). 726 procédures, 837 réponses pesées, 0 au-dessus de 2 Mo. Export BibTeX : 6 706 fiches, 2,92 Mo brut, 0,28 Mo compressé. |
| Même test, `TEST_DB_COUPLES_FACTEUR=2.5` | 67 sur 67. 62 627 couples LOTUS projetés, soit 104 378 couples ; 837 réponses pesées, 0 au-dessus de 2 Mo. |
| `pnpm check` | sortie 0. |
| `pnpm fil-ariane`, `pnpm rubriques --verifier`, `pnpm redirections --verifier` | à jour (413 pages ; 7 rubriques, 197 pages ; 205 redirections). |

Pendant le test du poids, le proxy du conteneur a refusé 20 connexions vers `exemple.test` : ce sont les adresses fictives de la base synthétique, attendues.

## Ce qui n'a pas pu être vérifié

- Rien sur la vraie base ni sur TiDB Cloud ; la durée de « Lire les QID jamais lus » en production est inconnue (la liste lit toutes les lignes « lu » de `litterature_lotus_lectures`, une requête).
- La vitesse du service SPARQL de Wikidata le jour où Ted lancera la lecture : la correction de la requête a été vérifiée en direct le 18.12, sur les gros taxons du brief seulement.
- La construction de l'image Docker.

## Ce qui reste ouvert, relevé hors périmètre

- Les requêtes du pilote (`lotusQueryForTaxon`, `lotusQueryForCompound`, `server/bibliographie/lotus.ts`) laissent `?ref` libre de la même façon. Non modifiées : les réponses enregistrées du pilote en dépendent. À reprendre sur brief. **Repris le 19.12** (petit lot « Pilote LOTUS : référence libre », rapport dans la description de sa pull request).
- Le relevé du 18.12 ne donne pas la taille moyenne d'une ligne de `plant_molecules` et `bibliography_entries` ; celle du 12.12 est gardée.

## Marche à suivre de Ted

1. **Fusionner** seulement quand aucune lecture ni application LOTUS ne tourne (une fusion redémarre le site), et après les scripts du lot N3b, qui posent des QID (rose de Damas, Cannabis, genres).
2. Sur `/admin/bibliographie/lotus`, **« Lire les QID jamais lus »**. Relire la liste : nombre de fiches et de QID, fiche lue et cible de chaque QID. Puis « Lancer la lecture de ces N fiches ».
3. **Attendre « fini »** (la page se met à jour seule).
4. **Coller à Cowork** la liste des plantes encore en erreur (« Plantes en erreur » de la lecture) et l'aperçu.
5. **« Appliquer »** seulement après l'accord de Cowork.
6. Une fois la pull request fusionnée, fermer la #20 sans la fusionner.

Pour relire seulement quelques fiches : le champ « Lire ces fiches », mêmes étapes 3 à 5.

## Requêtes à rejouer sur une copie de la vraie base

Les QID jamais lus avec succès (ce que montrera le bouton, sans les noms) :

```sql
SELECT UPPER(p.wikidata_qid) AS qid, COUNT(*) AS fiches, GROUP_CONCAT(p.id ORDER BY p.id) AS ids
  FROM plants p
 WHERE p.wikidata_qid REGEXP '^Q[1-9][0-9]*$'
   AND UPPER(p.wikidata_qid) NOT IN (SELECT DISTINCT UPPER(plante_qid) FROM litterature_lotus_lectures WHERE etat = 'lu')
 GROUP BY UPPER(p.wikidata_qid)
 ORDER BY fiches DESC;
```

Après la lecture limitée : son état et ses lignes par état.

```sql
SELECT l.id, l.etat, l.note, x.etat AS etat_ligne, COUNT(*) AS n, SUM(x.enonces) AS enonces
  FROM litterature_lots l JOIN litterature_lotus_lectures x ON x.lot_id = l.id
 WHERE l.nature = 'lotus-lecture' AND l.id = (SELECT MAX(id) FROM litterature_lots WHERE nature = 'lotus-lecture')
 GROUP BY l.id, l.etat, l.note, x.etat;
```

Après « Appliquer » : aucun couple plante–molécule en double.

```sql
SELECT plant_id, molecule_id, COUNT(*) AS n FROM plant_molecules GROUP BY plant_id, molecule_id HAVING n > 1 LIMIT 20;
```
