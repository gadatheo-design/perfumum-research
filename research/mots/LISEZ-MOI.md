# Naviguer par les mots

Un corpus de mots de l'odeur, dans leur langue et leur écriture. 69 mots, 24 langues, 9 écritures, 30 sources. État du 29 décembre 2026.

**Recherche en cours : aucun spécialiste n'a encore relu ces mots.** Les gloses françaises et les traductions des passages sont de PERFUMUM.

## L'idée

Un mot n'est pas l'étiquette d'une chose odorante. Il coupe dans un enchaînement : une matière, un geste, une fumée, une odeur, une trace. Le chinois 薰 dit la plante, le parfum, la fumée, l'action d'enfumer et l'influence qu'on exerce. Le français *parfumer* a d'abord voulu dire « fumiger ». Le corpus garde ces recouvrements au lieu de les ranger.

## Les fichiers

| Fichier | Contenu |
| --- | --- |
| `index.html` | La page à explorer. Un seul fichier, sans connexion. |
| `mots.json` | Le corpus complet (format `perfumum-mots/1`) |
| `mots.tsv` | Une ligne par sens, pour un tableur |
| `mots.ttl` | Le même corpus en OntoLex-Lemon (RDF, Turtle) |

## Lire une entrée

- **forme** : ce qui s'écrit, dans l'écriture d'origine. La translittération l'accompagne, elle ne la remplace pas.
- **sens** : un par source, avec la page. Dans `mots.tsv`, `definition_originale` cite la source telle quelle ; la colonne `extrait` dit quand ce n'est qu'une partie de la définition (`original` et `original_extrait` dans `mots.json`).
- **facettes** : ce que ce sens attrape (plante, matière, geste, fumée, odeur, trace…). C'est un classement proposé, à discuter.
- **désigne** : la chose visée. Un mot peut en désigner deux, ou aucune.
- **statut d'un lien** : constaté, rapporté, contesté, fautif, ou rapprochement. Un rapprochement est proposé ici et n'affirme aucune parenté.
- **lecture** : comment la source a été lue (en entier, par passages, par son résumé, par un moteur de recherche).
- **relecture** : `non relu` tant qu'une personne compétente n'a pas signé.

## Limites

- Les mots ont été choisis parce qu'ils réunissent plusieurs choses. Ce n'est pas une statistique des langues.
- Une case vide veut dire « pas trouvé dans les sources lues ».
- Les graphies sanskrites sont restituées : le dictionnaire donne une clé de translittération, pas l'écriture devanagari. Le mot le dit dans sa note.
- Les comptes de travaux viennent d'OpenAlex, le 29.12.2026. Ce sont des ordres de grandeur.

## Sécurité

Un nom ne garantit pas une plante. حرمل désigne deux plantes de familles différentes. 木香 se vend pour sept plantes au moins, dont une aristoloche toxique pour les reins et cancérogène. Les graines d'isiriq sont actives. Ne rien acheter, brûler ni avaler sur la foi d'un nom.

## Licences

**Ce qui est de PERFUMUM est sous licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr)** : les gloses françaises (sens, notes, mises en garde), les traductions des passages, le classement par facettes et les liens entre les mots. Vous pouvez les reprendre et les modifier, y compris pour un usage commercial, si vous citez PERFUMUM, signalez vos changements et gardez la même licence.

Pour citer : PERFUMUM, *Naviguer par les mots*, 2026, https://github.com/gadatheo-design/perfumum-research, CC BY-SA 4.0.

**Ce qui est cité garde la licence de sa source**, écrite dans `mots.json`, champ `licence` de chaque source. En particulier :

- les définitions chinoises viennent du Dictionnaire révisé du mandarin (ministère de l'Éducation, Taïwan), CC BY-ND 3.0 TW : elles sont citées sans modification ;
- les entrées tirées de Wiktionary relèvent de CC BY-SA 4.0 (extraction Wiktextract ; Ylonen, LREC 2022) ;
- le tableau d'association du mot адыраспан vient d'Akhmetova et Daniyar 2026, CC BY-NC : pas d'usage commercial.

Le code de la page et le reste du dépôt ne sont pas couverts.

## Corriger

Une erreur de sens, d'écriture ou de traduction est bienvenue, avec sa source. Un désaccord entre sources n'est pas effacé : il est ajouté.
