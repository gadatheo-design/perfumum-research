#!/usr/bin/env python3
"""Fabrique deploy/schema/schema-2026-11-14.sql à partir du lot Dumpling du 14.11.2026.
Structures seules ; mêmes adaptations que perfumum-restore.sh (restauration MySQL 8 conforme du 15.11.2026).
Usage : python3 -I fabriquer-schema.py <dossier dump du lot Dumpling> <fichier .sql à écrire>
Le lot Dumpling lui-même n'est pas dans le dépôt (kit de récupération, hors ligne)."""
import os, re, sys
dump, out = sys.argv[1], sys.argv[2]
files = sorted(os.listdir(dump))
create = [f for f in files if f.endswith('-schema-create.sql')]
assert len(create) == 1, create
src = create[0][:-len('-schema-create.sql')]          # nom de la base d'origine, jamais écrit dans la sortie
tables = [f for f in files if f.endswith('-schema.sql') and f.startswith(src + '.')]
views  = [f for f in files if f.endswith('-schema-view.sql') and f.startswith(src + '.')]
SKIP = re.compile(r'^/\*!(40014 SET FOREIGN_KEY_CHECKS=0|40101 SET NAMES binary|50503 SET NAMES binary) ?\*/;$')
journal = []
def adapte(lines):
    t, longs, res = None, set(), []
    for l in lines:
        m = re.match(r'^CREATE TABLE `([^`]+)`', l)
        if m: t, longs = m.group(1), set()
        if t:
            m = re.match(r'^\s*`([^`]+)` varchar\((\d+)\)(.*)$', l)
            if m and int(m.group(2)) > 768 and not re.search(r'(CHARSET|COLLATE)[= ](latin1|ascii|binary)', m.group(3), re.I):
                longs.add(m.group(1))
            m = re.search(r'CONSTRAINT `(fk_\d+)` FOREIGN KEY', l)
            if m:
                old, new = m.group(1), f"{t}_{m.group(1)}"
                if len(new) <= 64: l = l.replace(f"CONSTRAINT `{old}` FOREIGN KEY", f"CONSTRAINT `{new}` FOREIGN KEY")
                else: l = l.replace(f"CONSTRAINT `{old}` FOREIGN KEY", "FOREIGN KEY"); new = "(nom automatique)"
                journal.append(f"cle_etrangere\t{t}\t{old} -> {new}")
            m = re.match(r'^(\s*(?:UNIQUE )?KEY `[^`]+` )\(`([^`]+)`\)(.*)$', l)
            if m and m.group(2) in longs:
                l = f"{m.group(1)}(`{m.group(2)}`(768)){m.group(3)}"
                journal.append(f"index_prefixe\t{t}\t{m.group(2)} (768 premiers caracteres)")
        res.append(l)
    return res
def lire(f):
    with open(os.path.join(dump, f), encoding='utf-8') as h:
        return [l.rstrip('\n') for l in h if not SKIP.match(l.rstrip('\n'))]
o = ["-- PERFUMUM : structure de la base au 14.11.2026, sans aucune donnée.",
     "-- Source : export Dumpling du 14.11.2026, 21 h 30 UTC (kit de récupération, SHA256SUMS vérifié).",
     f"-- Contenu : {len(tables) - len(views)} tables, {len(views)} vues ; clés primaires, index, clés étrangères.",
     "-- Adaptations, identiques à la restauration MySQL 8 du 15.11.2026 (verdict conforme) :",
     "--   SET NAMES binary retiré ; clés étrangères fk_N préfixées du nom de leur table ;",
     "--   index sur varchar > 768 caractères limité à 768 ; vues : DEFINER=CURRENT_USER, nom de base retiré.",
     "-- Les commentaires /*T![...] */ sont propres à TiDB ; MySQL les ignore.",
     "-- À charger dans une base vide : mysql --database=<base_test> < schema-2026-11-14.sql",
     "", "SET FOREIGN_KEY_CHECKS=0;", "SET NAMES utf8mb4;", ""]
for f in tables:
    o += [f"-- table {f[len(src)+1:-len('-schema.sql')]}"] + adapte(lire(f)) + [""]
for f in views:
    body = [re.sub(r'DEFINER=`[^`]*`@`[^`]*`', 'DEFINER=CURRENT_USER', l).replace(f"`{src}`.", "") for l in lire(f)]
    o += [f"-- vue {f[len(src)+1:-len('-schema-view.sql')]}"] + body + [""]
o += ["SET FOREIGN_KEY_CHECKS=1;", ""]
txt = "\n".join(o)
assert src not in txt, "nom de la base d'origine présent"
with open(out, 'w', encoding='utf-8') as h: h.write(txt)
with open(re.sub(r"\.sql$", "-adaptations.tsv", out), "w", encoding="utf-8") as h: h.write("type\ttable\tdetail\n" + "\n".join(journal) + "\n")
print(f"tables+placeholders={len(tables)} vues={len(views)} adaptations={len(journal)} octets={len(txt.encode())}")
