# Poids du site avec les couples de LOTUS (lot L3, 14.12)

Mesures sur la base à l'échelle, `plant_molecules` porté à K fois le relevé du 14.11
(`TEST_DB_ECHELLE=reelle TEST_DB_COUPLES_FACTEUR=K pnpm test:db:load`), pour K = 3, 5 et 10.

- `k<K>-avant.md`, `k<K>-apres.md` : sortie de `tools/mesure-couples-lotus.ts`, avant le correctif
  (864e64a4) et après (9b448a3b) : couples, réponses au-dessus de 2 Mo, les 10 plus lourdes, les
  procédures qui parcourent les couples les plus lentes.
- `k<K>-pages-avant.tsv`, `k<K>-pages-apres.tsv` : `pnpm mesure:pages --sortie` sur la même base.

Lignes synthétiques seulement. Lecture : `docs/RAPPORT-LOT-L3.md`, « Suite du 14.12 (2) ».
