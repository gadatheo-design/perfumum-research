# Lot X1, parcours 3 — entrer dans l'explorateur par un mot

Brief du 29.12. Branche `claude/lot-x1-parcours-3`, partie de `main` (`af1d2be`, où la #50, lot M1, est fusionnée ; le corpus est celui du brief, `ab49da26…`). Pull request en brouillon « Lot X1, parcours 3 — entrer par un mot ». **À ne pas fusionner avant l'essai de Ted.**

Ni migration, ni table, ni écriture : le lot ne fait que lire. Rien n'a été lancé sur la vraie base. Les lignes des tests et des captures sont inventées (`server/test-support/x1-mots.ts`), sous les identifiants que le corpus nomme.

La règle du lot : **un mot n'est pas une plante**. L'écran dit toujours par quel chemin on passe, et n'additionne jamais le corpus et la base.

## Le chemin à essayer

| Étape | Ce qu'on doit lire | Captures (données inventées) |
|---|---|---|
| 1. `/explorer?q=حرمل` | un mot, « peut désigner » *Peganum harmala* (espèce) ou *Rhazya stricta* (pas de fiche) | [ordinateur](captures/lot-x1-parcours-3/1-harmal-1440.png), [téléphone](captures/lot-x1-parcours-3/1-harmal-380.png) |
| 2. Ouvrir *Peganum harmala* | le dossier ; « Les noms » commence par dix mots. Le fil montre recherche, mot, plante | [ordinateur](captures/lot-x1-parcours-3/2-noms-1440.png), [téléphone](captures/lot-x1-parcours-3/2-noms-380.png) |
| 3. `/explorer?q=oud` | عُود d'abord ; « Oud de Papouasie » parmi les matières ; « Loudon » replié | [ordinateur](captures/lot-x1-parcours-3/3-oud-1440.png), [téléphone](captures/lot-x1-parcours-3/3-oud-380.png) |
| 4. `/explorer?q=熏籠` | deux mots, un panier à parfumer les vêtements, aucune fiche ; ouvrir la fiche du mot, revenir | [recherche](captures/lot-x1-parcours-3/4-xunlong-1440.png), [fiche du mot](captures/lot-x1-parcours-3/4-fiche-du-mot-1440.png) ; téléphone : [recherche](captures/lot-x1-parcours-3/4-xunlong-380.png), [fiche](captures/lot-x1-parcours-3/4-fiche-du-mot-380.png) |
| 5. `/plantes/3030020?rendu=dossier` | aucun mot pour l'arbre, dix pour la matière Oliban, dits à part | [ordinateur](captures/lot-x1-parcours-3/5-boswellia-1440.png), [téléphone](captures/lot-x1-parcours-3/5-boswellia-380.png) |
| 6. Exporter le fil | les mots y sont, avec leur adresse | [le fil](captures/lot-x1-parcours-3/6-fil-1440.png) |

En plus : `/matieres-premieres/120183` montre [ses noms dans d'autres langues](captures/lot-x1-parcours-3/preparation.png).

## Ce qui est construit

1. **« mot » est un objet du site** : `/mots/<clé>`, étape du fil, épingle (`ep=mot:harmal`), ligne des deux exports. Il n'est pas un centre.
2. **La recherche par un nom rend les mots, à part** (`server/db/motsDesFiches.ts`) : ceux que leur écriture fait trouver, avec leur raison et ce qu'ils peuvent désigner. Le bouton nomme la fiche qu'il ouvre et sa nature. Une préparation propose aussi le dossier de la fiche dont elle est issue. Les autres mots sont un nombre et un lien vers `/mots?q=…`.
3. **Le fil garde le chemin** : recherche, mot, fiche. `/mots/:cle` a le bouton du fil, l'épingle et « ouvrir son dossier » ; ouverte seule, elle ne démarre pas un fil.
4. **Les noms d'une plante commencent par ses mots**, sur trois lignes au plus : ceux de la fiche, ceux d'une préparation qui en est issue, ceux de la fiche rattachée (un seul pas).
5. **Un nom court ne se noie plus** : les résultats qui portent la graphie comme mot, puis « dans un mot plus long », replié. Tout est lu, rangé, puis coupé à vingt par groupe. Les totaux sont maintenant exacts : « au moins » disparaît de cette recherche.
6. **La saisie** : espaces de bord retirés (champ, adresse, serveur), recherche en NFC, six écritures nommées de plus.
7. **Deux corrections** : voir plus bas.

**Lu** : le corpus (fichier, en mémoire), le nom et la nature des fiches, `raw_materials.plant_id`, `plante_rattachements`, `plantes_masquees`. **Calculé** : le rangement comme mot ou dans un mot plus long, l'écriture d'une forme, les comptes, l'empreinte (les clés des mots y entrent ; elle ne change pas pour une plante sans mot). Rien n'est enregistré.

Une plante masquée n'est atteinte par aucun mot, administration comprise ; le masque et le statut public d'un énoncé sont relus à chaque recherche.

## Temps mesurés

Lecture complète, sans index en mémoire : un index aurait pu garder une fiche masquée depuis. Base à l'échelle, contenu synthétique (7 474 molécules, 3 782 plantes, 1,2 million de caractères de noms ; la vraie base en porte 1,9), MySQL 8 sur la même machine, cinq appels par graphie, dans le serveur seul :

| Graphie | Résultats lus et rangés | Médiane |
|---|---|---|
| oud, acid, حرمل, 沉香, rose | 0 (aucun dans ce contenu) | 23 à 38 ms |
| thé | 7 473 | 223 ms |
| a | 11 887 | 233 ms |
| e | 11 887 | 365 ms, 374 au plus |

La réponse ne dépasse pas 24 Ko. Sur TiDB Cloud, s'ajoute le trajet des lignes lues : à mesurer sur le site d'essai, avec « thé » et « a ».

## Les deux corrections

- **La première visite rechargeait la page** (`client/src/main.tsx`). Cause du brief vérifiée : en retardant l'installation du service worker de 600 ms, le formulaire de connexion est vidé et la page reste sur `/connexion`, quatre fois sur quatre quand le clic vient après. La page ne se recharge plus que si un service worker la tenait déjà. Test poussé d'abord (`b78427b`), rouge, puis la correction.
- **`server/garde-admin.test.ts`**, session administrateur : l'écran est lu quand « Vérification de l'accès » est finie, 15 s au plus ; une page restée en attente fait échouer le test et est nommée.

## Choix à relire

- **« dans un mot plus long » s'ouvre d'emblée** quand il n'y a ni mot ni autre résultat : replié, il aurait laissé croire à une absence.
- **« Comme mot » suit la règle du lot L0** : un début de mot ne compte qu'à partir de quatre lettres. « oud » ne prend donc pas « oudh ».
- Dans un dossier, « Les noms (n formes relevées) » ne compte que la base ; les mots ont leur propre nombre sur leur ligne.
- « Ma question » ne paraît sur la fiche d'un mot que si l'on arrive par le fil ou avec une question.
- Une chose sans fiche (le panier à parfumer) porte la même mention qu'une fiche masquée : « pas de fiche sur le site ».

## Vérifications

Toutes jouées sur le dernier état du code ; après elles, seuls ce rapport, les captures, `CLAUDE.md` et deux tableaux générés (`docs/admin/`, `docs/donnees/`) ont changé. `pnpm test` et `pnpm check` ont été rejoués ensuite.

| Vérification | Résultat |
|---|---|
| `pnpm check`, `pnpm build:standalone` | sans erreur |
| `pnpm test` | 2 842 sur 2 842, 1 ignoré |
| Lots X1, R1, R4, S1, I1, plantes masquées et voisins, sur base (MySQL 8) | 170 sur 170 |
| Les cinq fichiers du lot X1 sur TiDB v8.5.0 | 70 sur 70 |
| `pnpm test:smoke`, champs sensibles et accès compris | 161 sur 161 |
| `pnpm test:standalone` (Chromium) : garde-fou, garde de l'administration, explorateur, mots | 236 sur 236 |
| Le chemin d'essai, à 1440 et 380 px, au clavier pour la recherche | vert (dans la ligne précédente) |
| `pnpm test:poids`, base à l'échelle | 66 sur 66, 1 ignoré |
| Inventaire des procédures, tables lues, carte des références, redirections, rubriques, fil d'Ariane | à jour |

Non rejoués ici : `pnpm test:sources`, `test:litterature`, `test:nettoyage`, `test:integration` ; le lot n'y touche pas.

**Après la fusion de `main` (30.12, `1e628eb`).** `main` (`7797d39`) porte les pull requests #52 (nom des axes) et #56 (menu du téléphone). Deux conflits, `package.json` (`test:standalone`) et `vitest.config.ts` (`DB_DEPENDENT_TESTS`) : les tests des deux côtés sont gardés. Rejoués sur cette fusion : `pnpm check` et `pnpm build:standalone`, sans erreur ; `pnpm test`, 2 842 réussis, 1 ignoré ; `pnpm test:standalone`, 242 sur 242, en trois files ; `pnpm test:smoke`, 161 sur 161 ; lots X1, R1, R4 et I1 sur base, 132 sur 132. Non rejoués : le poids et TiDB.

## Non vérifié

- Les nombres du brief sur la vraie base (oud 8 et 15, thé 3 et 438, rose 51 et 9…) : à lire sur le site d'essai.
- Le temps d'une recherche sur TiDB Cloud.
- L'affichage de chaque écriture sur un vrai téléphone : le site n'embarque aucune police.

## Relevé, sans corriger

- Hors du lot, d'après le brief : le mot au centre d'un graphe, comparer deux mots, les mots dans la recherche générale, toute table, toute correction du corpus, la qualité des liens entre notices et axes.
- Sur `/mots`, la précision d'une raison (« حرمل : sans voyelles ») peut s'afficher à l'envers quand elle commence par de l'arabe (`client/src/pages/Mots.tsx`). Le même texte est corrigé dans l'explorateur.
- `CLAUDE.md` présente encore comme brouillons des lots fusionnés.
- Le nom des axes (partie 8 du brief) est une pull request à part, fusionnée le 30.12 : [#52](https://github.com/gadatheo-design/perfumum-research/pull/52).

## Commits

| Commit | Objet |
|---|---|
| `b78427b` | Test de la première visite, rouge |
| `22a56a7` | La première visite ne recharge plus la page |
| `be80396` | Test de la garde de l'administration |
| `5b1dcb6` | « mot », un objet du site |
| `2ce561b` | L'explorateur s'ouvre par un mot |
| ensuite | Ce rapport, les captures, `CLAUDE.md` |
