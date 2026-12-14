/**
 * Lot L3 : ce que partagent les pages d'administration des liens de littérature.
 */
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { trpc } from "@/lib/trpc";
import { Link2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "wouter";

export const usd = (n: number) => `${Number(n || 0).toFixed(4)} $`;

export const dateHeure = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("fr-FR");
};

export const TITRE_METHODE: Record<string, string> = {
  A: "A. LOTUS par Wikidata",
  B: "B. OpenAlex, phrases exactes",
  C: "C. Annotations Europe PMC",
  E: "E. Recherche sémantique (axe)",
};

const PAGES = [
  { href: "/admin/bibliographie/pilote", label: "Pilote" },
  { href: "/admin/bibliographie/lotus", label: "Méthode A en masse" },
  { href: "/admin/bibliographie/file", label: "File quotidienne" },
  { href: "/admin/bibliographie/controle", label: "Contrôle et retrait" },
];

/** L'en-tête commun : fil d'Ariane, titre, et les quatre pages du lot. */
export function EnTeteLitterature({ titre, children }: { titre: string; children?: ReactNode }) {
  return (
    <div className="space-y-3">
      <Breadcrumbs
        customItems={[
          { label: "Administration", path: "/admin" },
          { label: "Pilote de la littérature reliée", path: "/admin/bibliographie/pilote" },
          { label: titre },
        ]}
      />
      <div className="flex items-center gap-3">
        <Link2 className="h-8 w-8 text-primary" aria-hidden />
        <h1 className="text-3xl font-bold">{titre}</h1>
      </div>
      {children && <div className="text-muted-foreground max-w-4xl space-y-2">{children}</div>}
      <nav className="flex flex-wrap gap-2" aria-label="Liens de littérature">
        {PAGES.map(p => (
          <Link key={p.href} href={p.href} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
            {p.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Le journal d'un lot, par pages de 200 lignes. */
export function JournalDuLot({ lotId }: { lotId: number }) {
  const [page, setPage] = useState(1);
  const { data, isLoading } = trpc.litterature.lots.journal.useQuery({ lotId, page });
  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement du journal…</p>;
  if (!data || data.total === 0) return <p className="text-sm text-muted-foreground">Journal vide.</p>;
  const pages = Math.max(1, Math.ceil(data.total / data.parPage));
  return (
    <div className="space-y-2" data-journal-lot={lotId}>
      <p className="text-sm text-muted-foreground">
        Journal du lot {lotId} : {data.total} lignes.
      </p>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>N°</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Objet</TableHead>
              <TableHead>Clé</TableHead>
              <TableHead>Détail</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.lignes.map(l => (
              <TableRow key={l.rang}>
                <TableCell>{l.rang}</TableCell>
                <TableCell>{l.action}</TableCell>
                <TableCell>{l.objet}</TableCell>
                <TableCell className="font-mono text-xs">{l.cle ?? "—"}</TableCell>
                <TableCell className="text-xs">{l.detail ?? ""}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {pages > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
            Précédentes
          </Button>
          <span className="text-xs text-muted-foreground">
            Page {page} sur {pages}
          </span>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>
            Suivantes
          </Button>
        </div>
      )}
    </div>
  );
}

/** Le message d'une procédure refusée (tables absentes : PRECONDITION_FAILED). */
export function Erreur({ erreur }: { erreur: { message: string } | null | undefined }) {
  if (!erreur) return null;
  return <p className="text-sm text-red-700 dark:text-red-400">{erreur.message}</p>;
}
