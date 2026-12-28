# Rapport du lot N4f — dix fiches d'espèce pour l'Asie centrale (27.12)

Branche `claude/lot-n4f-especes-asie-centrale`, partie de `main` (`b78ac00`, lot X1 fusionné) le 27.12.2026. Pull request en brouillon « Lot N4f — dix fiches d'espèce pour l'Asie centrale ».

**Aucune migration. Rien n'a été lancé sur la vraie base.** Les scripts ont tourné sur une base de test locale (MySQL 8, fiches synthétiques). TiDB n'a pas été essayé pour ce lot : les seules requêtes nouvelles sont une lecture simple de `plants`.

## En bref

- L'annexe `deploy/nettoyage/n4f/` porte les dix espèces, et `n2-creations.mjs --annexe=n4f` les crée. Aucun moteur nouveau.
- **Les dix QID sont « ok »** sur Wikidata. Wikidata n'en déclare aucun synonyme d'un autre nom.
- **La famille de *Lagochilus inebrians* est confirmée par Wikidata** : Lamiaceae. Aucune famille n'est vide.
- La note de chaque fiche dit d'où viennent le nom (article, DOI, endroit) et la famille.

## Deux choix à relire

**1. Les clés sont E156 à E165, pas F01 à F10.** Le brief proposait F01 à F10 en demandant de suivre la convention de `nettoyage_cles`. Cette convention est « E » et deux ou trois chiffres, et le code s'y appuie : `natureAttendueSql` (`nature-des-plantes.mjs`) ne donne la nature « espèce » à une fiche sans rattachement que si sa clé a cette forme. Avec F01, les dix fiches seraient restées de nature « non précisée », contre le point C du brief, et le générateur de rapprochements les aurait traitées comme des fiches « libres ». Les dix clés suivent la dernière du lot N3 (E155) ; aucun fichier du dépôt ne les emploie.

**2. Un QID « ok » n'est pas écrit si une autre fiche le porte déjà.** C'est la règle du lot N3b, que `n2-creations` n'appliquait pas : au lot N3, l'autre fiche était la matière rattachée, que `n3-qid` vidait ensuite. Ici rien n'est rattaché. Si une fiche de la vraie base porte déjà l'un des dix QID (une résine d'ase fétide, par exemple), l'espèce est créée sans QID et la liste nomme la fiche qui le porte. Les annexes n2 et n3 se comportent comme avant.

## Les dix fiches et ce qu'en dit Wikidata

Lu le 27.12.2026 par `n3-qid-verifier.mjs --annexe=n4f --ecrire`. Le candidat de chaque ligne est le seul élément de Wikidata dont le nom de taxon (P225) est ce binôme. Les dix sont de rang espèce.

| Clé | Nom | QID | Verdict | Famille du fichier | Famille selon Wikidata |
|---|---|---|---|---|---|
| E156 | *Ferula sumbul* | Q11175289 | ok | Apiaceae | Apiaceae |
| E157 | *Ferula assa-foetida* | Q111185 | ok | Apiaceae | Apiaceae |
| E158 | *Ferula foetida* | Q15577798 | ok | Apiaceae | Apiaceae |
| E159 | *Juniperus seravschanica* | Q38224022 | ok | Cupressaceae | Cupressaceae |
| E160 | *Artemisia absinthium* | Q25686 | ok | Asteraceae | Asteraceae |
| E161 | *Artemisia diffusa* | Q12832366 | ok | Asteraceae | Asteraceae |
| E162 | *Artemisia turanica* | Q15471317 | ok | Asteraceae | Asteraceae |
| E163 | *Artemisia sogdiana* | Q15471197 | ok | Asteraceae | Asteraceae |
| E164 | *Lagochilus inebrians* | Q1482659 | ok | Lamiaceae | Lamiaceae |
| E165 | *Onopordum acanthium* | Q30166 | ok | Asteraceae | Asteraceae |

La famille se lit en remontant les taxons parents (P171) jusqu'au rang famille :

```sparql
SELECT ?item ?nom ?famille WHERE {
  VALUES ?nom { "Lagochilus inebrians" "Ferula foetida" }
  ?item wdt:P225 ?nom ; wdt:P171* ?f . ?f wdt:P105 wd:Q35409 ; wdt:P225 ?famille .
}
```

**Synonymes.** Aucun des dix éléments ne porte ni ne reçoit de « synonyme du taxon » (P1420). Wikidata cite des noms de base (P566) : *Juniperus seravschanica* est celui de trois variétés (de *J. polycarpos*, *J. excelsa* et *J. turcomanica*), *Artemisia diffusa* celui de *Seriphidium diffusum*. Ce sont des liens de nomenclature, pas des noms acceptés.

**GBIF pense autrement pour trois noms** (lecture hors brief, pour information ; rien n'en est écrit). GBIF tient *Ferula sumbul* pour un synonyme de *Ferula moschata*, *Juniperus seravschanica* pour un synonyme rangé sous *Juniperus excelsa*, et *Artemisia sogdiana* pour un synonyme d'*Artemisia oliveriana*. Les sept autres sont acceptés.

***Ferula assa-foetida* et *Ferula foetida*.** Wikidata en fait deux espèces distinctes, sans les relier : Q111185 (nom de Linné, 1753) et Q15577798 (sans auteur). GBIF les accepte aussi toutes les deux. Mais Wikidata donne « asafoetida » comme autre nom aux deux : le nom de la résine ne permet pas de choisir entre elles. Les deux fiches sont créées, non réunies.

## La provenance (point D)

- `n4f-creations.tsv` garde, par ligne, le nom écrit par la source, l'article, le DOI, l'endroit et l'origine de la famille. Une colonne s'ajoute à celles du brief : « source (article) », pour que la note nomme l'article. Les noms écrits sont ceux du brief, à la lettre (« A turanica », sans point).
- La note de la fiche reprend tout cela.
- **`n4-provenance.mjs` ne sait pas porter la provenance d'un champ de `plants`.** Il ne connaît que la colonne `provenance` des tables de liens, et la nature des plantes. Il n'est donc pas employé.

Les deux articles n'ont pas été relus dans cette session : les citations viennent du brief.

## Ce que « brouillon » change pour un visiteur : rien

D'après le code, `plants.validation_status` ne filtre aucune lecture publique.

| Où | La fiche « brouillon » se voit-elle ? | Vérifié |
|---|---|---|
| Sa page `/plantes/<id>` | Oui, et **la note aussi**, sous « Notes de recherche ». Le mot « brouillon » n'y est pas affiché. | par un test, en visiteur |
| La liste `/plantes` | Oui, avec la nature « espèce ». | par un test, en visiteur |
| L'explorateur (`/explorer?centre=plante:<id>`) | Oui, comme centre, sans relation au départ. | par un test, en visiteur |
| L'administration | Le statut y sert : `/admin/validation`, rappels et mesures de qualité comptent ces fiches parmi celles à relire. | lu dans le code |

Seule la table `plantes_masquees` cache une plante. Le script qui la remplit (`n3-masquer.mjs`) ne vise que les fiches notées « Importé depuis Wikidata », les rangs C2 et des cultivars listés : relancé, il ne masquera pas ces dix fiches.

## Une conséquence à connaître : LOTUS

Avec un QID, ces dix espèces entrent dans « Lire les QID jamais lus » et dans la prochaine lecture complète de LOTUS. Rien ne part tout seul : la liste s'affiche avant de lancer.

## Commit par commit

| Commit | Ce qui est fait |
|---|---|
| `33d353d` | Les tests, poussés d'abord ; ils échouent faute d'annexe. |
| `93a233a` | Correction d'un test : la page d'une plante rend la fiche à plat. |
| `b824570` | L'annexe `n4f/` (créations, rattachements sans ligne, QID à vérifier, QID vérifiés) ; `n3-qid-verifier.mjs --annexe=n4f`. |
| `1d44cfa` | `n2-creations.mjs --annexe=n4f` : note par ligne, QID déjà porté non écrit ; le message d'une clé absente nomme la commande de son lot (scripts et LOTUS). |
| le suivant | Ce rapport et `CLAUDE.md` (ligne N4f ; ligne X1, qui disait encore « brouillon » alors que #41 est fusionnée). |

`n3-qid.mjs` n'est pas repris : il pose le QID sur les fiches du lot N2 et vide celui des matières rattachées. Ici, `n2-creations` écrit le QID dès la création, et il n'y a aucune matière. Limite : une fiche créée sans QID n'en recevra pas en relançant le script.

## Vérifications

| Vérification | Résultat |
|---|---|
| `pnpm test` | 2 674 tests réussis, 1 ignoré (déjà ignoré avant le lot) |
| `pnpm check` | sans erreur |
| `pnpm build:standalone` | réussi |
| `pnpm test:nettoyage` (base de test) | 125 réussis, les 5 du lot compris |
| `pnpm test:litterature` (base de test) | 57 réussis |
| `pnpm test:smoke` (base de test) | réussi |
| Les vraies lignes de l'annexe, sur la base de test vide de ces noms | liste : 10 à créer, 0 signalée, 10 avec QID ; appliqué : 10 créées ; rejoué : 10 déjà créées |
| `controle-integrite.mjs` ensuite | aucune nature en désaccord, aucune clé sans fiche |
| `n3-qid-verifier.mjs --annexe=n4f`, relancé | identique au fichier versionné |

**Pas vérifié ici** : `pnpm test:standalone` et `pnpm test:poids` n'ont pas été lancés localement (aucune page ni procédure ne change ; l'intégration continue les lance si leurs workflows s'appliquent). Sur la vraie base, je ne sais pas si l'un des dix QID est déjà porté par une autre fiche : la liste de l'étape 1 le dira.

## Marche à suivre de Ted

Après la fusion et le déploiement, dans le Shell de Render, une commande à la fois.

1. **Lire la liste.** Attendu : dix fiches « à créer », aucune signalée, et pour chacune son QID ou la raison de son absence.
   ```bash
   cd /app && node deploy/nettoyage/n2-creations.mjs --annexe=n4f
   ```
2. **Appliquer.** Attendu : dix créées. Relancée, la même commande répond dix déjà créées.
   ```bash
   cd /app && node deploy/nettoyage/n2-creations.mjs --annexe=n4f --appliquer
   ```
3. **Contrôler dans l'éditeur SQL.** Attendu : dix lignes, nature « espèce », statut « brouillon ».
   ```sql
   SELECT k.cle, p.id, p.latin_name, p.family, p.nature, p.category, p.validation_status, p.wikidata_qid, p.notes
     FROM nettoyage_cles k JOIN plants p ON p.id = k.ligne_id
    WHERE k.table_nom = 'plants' AND k.cle BETWEEN 'E156' AND 'E165' ORDER BY k.cle;
   ```
4. **Lire les rapprochements**, sans écrire :
   ```bash
   cd /app && node deploy/nettoyage/n4e-rapprochements.mjs
   ```

Avant l'étape 1, si vous voulez savoir d'avance quelles fiches portent déjà un des dix QID :

```sql
SELECT id, name, latin_name, nature, wikidata_qid FROM plants
 WHERE wikidata_qid IN ('Q11175289','Q111185','Q15577798','Q38224022','Q25686','Q12832366','Q15471317','Q15471197','Q1482659','Q30166');
```

## Relevé, non corrigé

- **Quatre fiches sans nature** vues par Ted le 27.12 : 2010688 (*Artemisia scoparia*), 2280003, 2280004 et 2280005.
- **2280004 « Peganum multisectum » et 2250002 « Peganum harmala var. multisectum »** sont peut-être la même plante. À décider par Ted ; rien n'est fait.
- Relancé avec `--appliquer` quand tout est créé, `n2-creations` termine par « Rien n'a été écrit (--liste) » : le « (--liste) » est trompeur, le reste est juste. Comportement d'avant le lot.
