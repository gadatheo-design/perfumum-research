/**
 * Retire de la base de test ce qu'a écrit l'import d'un paquet
 * `paquetVariante(nom)` : documents, énoncés, liens, termes, lieux, fiches
 * créées, imports et leur journal, archives et rapprochements.
 */
import type { PoolConnection } from "mysql2/promise";

export async function nettoyerVariante(conn: PoolConnection, nom: string): Promise<void> {
  const enonces = `corpus-v0.1#${nom}-%`;
  const docs = `${nom}-%`;
  const dois = `10.5555/${nom}.%`;
  const titres = `%(${nom})`;
  const [imports] = await conn.query("SELECT id FROM sources_imports WHERE paquet_origine = ?", [
    `paquet synthétique de test (${nom})`,
  ]);
  const ids = (imports as { id: number }[]).map(r => r.id);
  const [e] = await conn.query("SELECT id FROM enonces WHERE cle LIKE ?", [enonces]);
  const enonceIds = (e as { id: number }[]).map(r => r.id);
  const [d] = await conn.query("SELECT id FROM documents_travail WHERE notion_id LIKE ?", [docs]);
  const docIds = (d as { id: number }[]).map(r => r.id);
  const [f] = await conn.query(
    "SELECT id FROM bibliography_entries WHERE entry_key LIKE 'notion-ted-%' AND (doi LIKE ? OR title LIKE ?)",
    [dois, titres]
  );
  const ficheIds = (f as { id: number }[]).map(r => r.id);

  if (enonceIds.length) {
    await conn.query("DELETE FROM enonce_document_liens WHERE enonce_id IN (?)", [enonceIds]);
    await conn.query("DELETE FROM enonce_entree_liens WHERE enonce_id IN (?)", [enonceIds]);
    await conn.query(
      "DELETE FROM archive_valeurs WHERE table_nom = 'rapprochements_proposes' AND ligne_id IN (SELECT id FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id IN (?))",
      [enonceIds]
    );
    await conn.query("DELETE FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id IN (?)", [enonceIds]);
    await conn.query("DELETE FROM archive_valeurs WHERE table_nom = 'enonces' AND ligne_id IN (?)", [enonceIds]);
    await conn.query("DELETE FROM enonces WHERE id IN (?)", [enonceIds]);
  }
  if (docIds.length) {
    await conn.query("DELETE FROM document_entree_liens WHERE document_id IN (?)", [docIds]);
    await conn.query("DELETE FROM archive_valeurs WHERE table_nom = 'documents_travail' AND ligne_id IN (?)", [docIds]);
    await conn.query("DELETE FROM documents_travail WHERE id IN (?)", [docIds]);
  }
  if (ficheIds.length) {
    await conn.query("DELETE FROM rapprochements_proposes WHERE objet_table = 'bibliography_entries' AND objet_id IN (?)", [ficheIds]);
    await conn.query("DELETE FROM entrees_notion WHERE bibliography_entry_id IN (?)", [ficheIds]);
    await conn.query("DELETE FROM bibliography_entries WHERE id IN (?)", [ficheIds]);
  }
  await conn.query("DELETE FROM termes WHERE titre LIKE ?", [`% ${nom}`]);
  await conn.query("DELETE FROM lieux_periodes WHERE nom LIKE ?", [`% ${nom}`]);
  if (ids.length) {
    await conn.query("DELETE FROM archive_valeurs WHERE import_id IN (?)", [ids]);
    await conn.query("DELETE FROM sources_import_journal WHERE import_id IN (?)", [ids]);
    await conn.query("DELETE FROM sources_imports WHERE id IN (?)", [ids]);
  }
}
