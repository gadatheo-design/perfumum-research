import { z } from "zod";
import { EXTRAIT_BIBTEX, enTeteBibtex } from "../exports/bibliographieBib";
import { outboundSignal } from "../_core/outbound";
import { publicProcedure, protectedProcedure, router, adminProcedure } from "../_core/trpc";
import { assertLlmAvailable } from "../_core/aiAvailability";
import { TRPCError } from "@trpc/server";
import * as db from "../db";
import { or, lt } from "drizzle-orm";
import { invokeLLM } from "../_core/llm";
import { molecules, plants } from "../../drizzle/schema";
import { sqlInt, SQL_OFFSET_MAX } from "../db/sqlInt";
import { estMasquee, etHorsMasquees, idsDesFichesMasquees } from "../db/fichesMasquees";
import { BIBLIOGRAPHIE_PAGE_DEFAUT, BIBLIOGRAPHIE_PAGE_MAX, TRIS_BIBLIOGRAPHIE } from "../../shared/catalogueBibliographie";
import { getOpenAlexClient, rebuildAbstract, type OpenAlexWork } from "../_core/openalex";
import { PROVENANCE_DE_L_ECRITURE, provenanceDuFormulaire } from "../../shared/provenance";

/** Champs lus par les trois procédures publiques qui interrogent OpenAlex (`is_oa` n'est pas un champ de `select=` : il se lit dans `open_access`). */
const OPENALEX_WORK_FIELDS = ["id", "doi", "title", "display_name", "authorships", "publication_year", "primary_location", "cited_by_count", "open_access"] as const;

/** Filtres de la bibliographie publique, bornés (lot P, suite 2). */
const filtresBibliographie = {
  entryType: z.string().max(50).optional(),
  researchDomain: z.string().max(50).optional(),
  year: z.number().int().optional(),
  yearMin: z.number().int().optional(),
  yearMax: z.number().int().optional(),
  readStatus: z.string().max(50).optional(),
  search: z.string().max(200).optional(),
  axisId: z.number().int().optional(),
  entityType: z.string().max(50).optional(), // 'plant' | 'molecule' | 'variety' | 'any'
  hasLinks: z.boolean().optional(), // true = avec liaisons, false = sans liaisons
};

export const bibliographyRouter = router({
    // Lot P, suite 2 (décision de Ted, 13.12) : une page de fiches, jamais la
    // table. 48 par défaut, 200 au plus, total exact et page suivante ; filtres
    // et tri par le serveur. Les fiches masquées (lot L2) restent écartées.
    list: publicProcedure
      .input(z.object({
        ...filtresBibliographie,
        tri: z.enum(TRIS_BIBLIOGRAPHIE).default("recentes"),
        limit: z.number().int().min(1).max(BIBLIOGRAPHIE_PAGE_MAX).default(BIBLIOGRAPHIE_PAGE_DEFAUT),
        offset: z.number().int().min(0).max(SQL_OFFSET_MAX).default(0),
        // `cursor` vaut `offset` : la page le passe par useInfiniteQuery.
        cursor: z.number().int().min(0).max(SQL_OFFSET_MAX).nullish(),
      }).default({ tri: "recentes", limit: BIBLIOGRAPHIE_PAGE_DEFAUT, offset: 0 }))
      .query(async ({ input }) => {
        const { cursor, ...filtres } = input;
        const offset = cursor ?? filtres.offset;
        const { entries, total } = await db.getAllBibliographyEntries({ ...filtres, offset });
        const suivante = offset + entries.length;
        return { entries, total, limit: filtres.limit, offset, nextOffset: entries.length > 0 && suivante < total ? suivante : null };
      }),

    // Ce que /bibliographie montre hors de la liste (lot P, suite 2) : les
    // fiches les plus récentes, le nombre de fiches et les trois premières par
    // domaine et par année, avec les filtres de la liste.
    apercu: publicProcedure
      .input(z.object(filtresBibliographie).default({}))
      .query(async ({ input }) => db.getBibliographyApercu(input)),
    
    // Obtenir une référence par ID
    getById: publicProcedure
      .input(z.number())
      .query(async ({ input }) => {
        const entry = await db.getBibliographyEntryById(input);
        // Lot L2 : une fiche masquée (import des sources de Ted, pas encore publiée) n'existe pas pour le public.
        return entry && !(await estMasquee(entry.id)) ? entry : null;
      }),
    
    // Obtenir une référence par clé
    getByKey: publicProcedure
      .input(z.string())
      .query(async ({ input }) => {
        const entry = await db.getBibliographyEntryByKey(input);
        return entry && !(await estMasquee(entry.id)) ? entry : null;
      }),
    
    // Créer une nouvelle référence
    create: adminProcedure
      .input(z.object({
        entryKey: z.string(),
        entryType: z.enum(['article', 'book', 'inbook', 'incollection', 'inproceedings', 'conference', 'thesis', 'mastersthesis', 'phdthesis', 'techreport', 'manual', 'unpublished', 'misc', 'online', 'patent', 'standard', 'dataset', 'software']).default('article'),
        title: z.string(),
        authors: z.string().optional(),
        year: z.number().optional(),
        journal: z.string().optional(),
        booktitle: z.string().optional(),
        publisher: z.string().optional(),
        volume: z.string().optional(),
        number: z.string().optional(),
        pages: z.string().optional(),
        edition: z.string().optional(),
        chapter: z.string().optional(),
        doi: z.string().optional(),
        isbn: z.string().optional(),
        issn: z.string().optional(),
        pmid: z.string().optional(),
        arxivId: z.string().optional(),
        url: z.string().optional(),
        abstract: z.string().optional(),
        keywords: z.array(z.string()).optional(),
        language: z.string().optional(),
        researchDomain: z.enum(['chimie_olfactive', 'botanique', 'ethnobotanique', 'histoire_parfumerie', 'neurologie_olfactive', 'extraction', 'formulation', 'reglementation', 'durabilite', 'tabac_cannabis', 'methodologie', 'autre']).optional(),
        relevanceScore: z.number().optional(),
        tags: z.array(z.string()).optional(),
        notes: z.string().optional(),
        annotation: z.string().optional(),
        pdfUrl: z.string().optional(),
        readStatus: z.enum(['unread', 'reading', 'read', 'to_review']).optional(),
        // Lot N4a : plus de liens en texte JSON (linked_*_ids) ; une clé envoyée est ignorée.
        // Les liens d'une fiche passent par bibliography_entity_links.
      }))
      .mutation(async ({ input, ctx }) => {
        return db.createBibliographyEntry({
          ...input,
          addedBy: ctx.user?.id,
        });
      }),
    
    // Mettre à jour une référence
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        entryKey: z.string().optional(),
        entryType: z.enum(['article', 'book', 'inbook', 'incollection', 'inproceedings', 'conference', 'thesis', 'mastersthesis', 'phdthesis', 'techreport', 'manual', 'unpublished', 'misc', 'online', 'patent', 'standard', 'dataset', 'software']).optional(),
        title: z.string().optional(),
        authors: z.string().optional(),
        year: z.number().optional(),
        journal: z.string().optional(),
        booktitle: z.string().optional(),
        publisher: z.string().optional(),
        volume: z.string().optional(),
        number: z.string().optional(),
        pages: z.string().optional(),
        doi: z.string().optional(),
        isbn: z.string().optional(),
        issn: z.string().optional(),
        url: z.string().optional(),
        abstract: z.string().optional(),
        keywords: z.array(z.string()).optional(),
        researchDomain: z.enum(['chimie_olfactive', 'botanique', 'ethnobotanique', 'histoire_parfumerie', 'neurologie_olfactive', 'extraction', 'formulation', 'reglementation', 'durabilite', 'tabac_cannabis', 'methodologie', 'autre']).optional(),
        relevanceScore: z.number().optional(),
        tags: z.array(z.string()).optional(),
        notes: z.string().optional(),
        annotation: z.string().optional(),
        readStatus: z.enum(['unread', 'reading', 'read', 'to_review']).optional(),
        // Lot N4a : plus de liens en texte JSON (linked_*_ids) ; une clé envoyée est ignorée.
        // Les liens d'une fiche passent par bibliography_entity_links.
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        return db.updateBibliographyEntry(id, data);
      }),
    
    // Supprimer une référence
    delete: adminProcedure
      .input(z.number())
      .mutation(async ({ input }) => {
        return db.deleteBibliographyEntry(input);
      }),
    
    // Statistiques
    getStats: publicProcedure.query(async () => {
      return db.getBibliographyStats();
    }),
    
    // Import en masse (BibTeX)
    importBibTeX: adminProcedure
      .input(z.string())
      .mutation(async ({ input, ctx }) => {
        const entries = db.parseBibTeX(input);
        const entriesWithUser = entries
          .filter((e: Record<string,unknown>) => e.entryKey && e.title)
          .map((e: Record<string,unknown>) => ({
            ...e,
            title: (e.title as string) || 'Sans titre',
            entryKey: (e.entryKey as string) || `import_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            addedBy: ctx.user?.id,
          }));
        return db.bulkCreateBibliographyEntries(entriesWithUser as any);
      }),
    
    // Import en masse (CSV)
    importCSV: adminProcedure
      .input(z.string())
      .mutation(async ({ input, ctx }) => {
        const entries = db.parseCSVBibliography(input);
        const entriesWithUser = entries
          .filter((e: Record<string,unknown>) => e.entryKey && e.title)
          .map((e: Record<string,unknown>) => ({
            ...e,
            title: (e.title as string) || 'Sans titre',
            entryKey: (e.entryKey as string) || `csv_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            addedBy: ctx.user?.id,
          }));
        return db.bulkCreateBibliographyEntries(entriesWithUser as any);
      }),
    
    // Export BibTeX (finitions L3, 15.12). L'export complet est un fichier daté, produit par le
    // serveur et gardé en cache : /exports/bibliographie.bib (server/exports/bibliographieBib.ts).
    // Ici : les fiches demandées (200 au plus), ou, sans liste, un extrait des
    // EXTRAIT_BIBTEX premières fiches par titre, dont l'en-tête dit où est le fichier complet.
    exportBibTeX: publicProcedure
      .input(z.array(z.number().int()).max(200).optional())
      .query(async ({ input }) => {
        if (input && input.length > 0) {
          const ids = new Set(input);
          const { entries } = await db.getAllBibliographyEntries({ ids: [...ids] });
          return db.exportToBibTeX(entries as never);
        }
        const { entries, total } = await db.getAllBibliographyEntries({ tri: "titre", limit: EXTRAIT_BIBTEX });
        const notices = db.exportToBibTeX(entries as never);
        const enTete = enTeteBibtex(total, new Date().toISOString(), { rendues: entries.length });
        return notices ? `${enTete}\n\n${notices}` : enTete;
      }),
    
    // Export APA
    exportAPA: adminProcedure
      .input(z.number())
      .query(async ({ input }) => {
        const entry = await db.getBibliographyEntryById(input);
        if (!entry) return null;
        return db.exportToAPA(entry);
      }),
    
    // Export Chicago
    exportChicago: publicProcedure
      .input(z.number())
      .query(async ({ input }) => {
        const entry = await db.getBibliographyEntryById(input);
        if (!entry || (await estMasquee(entry.id))) return null;
        return db.exportToChicago(entry);
      }),
    
    // Lier une référence à un axe
    linkToAxis: protectedProcedure
      .input(z.object({
        bibliographyId: z.number(),
        axisId: z.number(),
        relevance: z.enum(['primaire', 'secondaire', 'contextuelle']).optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        return db.linkBibliographyToAxis(input.bibliographyId, input.axisId, input.relevance, input.notes);
      }),
    
    // Délier une référence d'un axe
    unlinkFromAxis: protectedProcedure
      .input(z.object({
        bibliographyId: z.number(),
        axisId: z.number(),
      }))
      .mutation(async ({ input }) => {
        return db.unlinkBibliographyFromAxis(input.bibliographyId, input.axisId);
      }),
    
    // Obtenir les axes liés à une référence
    getLinkedAxes: adminProcedure
      .input(z.number())
      .query(async ({ input }) => {
        return db.getAxesByBibliography(input);
      }),

    // Obtenir les références liées à une molécule
    getByMolecule: publicProcedure
      .input(z.object({ moleculeId: z.number() }))
      .query(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) return [];
        const { sql } = await import('drizzle-orm');
        const result = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`SELECT be.id, be.entry_key, be.title, be.authors, be.year, be.journal, be.doi, be.url, be.abstract, be.research_domain as researchDomain, be.relevance_score as relevanceScore
           FROM bibliography_entries be
           INNER JOIN bibliography_entity_links bel ON bel.bibliography_id = be.id
           WHERE bel.entity_type = 'molecule' AND bel.entity_id = ${input.moleculeId}
           ${etHorsMasquees("be.id", await idsDesFichesMasquees())}
           LIMIT 20`
        );
        // MySQL2 execute returns [rows, fields]
        return Array.isArray(result) ? result[0] as Record<string, unknown>[] : [];
      }),

    // Obtenir les références liées à une plante
    getByPlant: publicProcedure
      .input(z.object({ plantId: z.number() }))
      .query(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) return [];
        const { sql } = await import('drizzle-orm');
        const result = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`SELECT be.id, be.entry_key, be.title, be.authors, be.year, be.journal, be.doi, be.url, be.abstract, be.research_domain as researchDomain, be.relevance_score as relevanceScore
           FROM bibliography_entries be
           INNER JOIN bibliography_entity_links bel ON bel.bibliography_id = be.id
           WHERE bel.entity_type = 'plant' AND bel.entity_id = ${input.plantId}
           ${etHorsMasquees("be.id", await idsDesFichesMasquees())}
           LIMIT 20`
        );
        // MySQL2 execute returns [rows, fields]
        return Array.isArray(result) ? result[0] as Record<string, unknown>[] : [];
      }),

    // Liaison automatique par LLM — traite un batch de références non liées
    autoLinkByLLM: protectedProcedure
      .input(z.object({
        batchSize: z.number().min(1).max(20).default(10),
        offset: z.number().default(0),
      }))
      .mutation(async ({ input }) => {
        assertLlmAvailable();
        const { invokeLLM } = await import('../_core/llm');
        const dbConn = await db.getDb();
        if (!dbConn) throw new Error('DB non disponible');
        const { sql } = await import('drizzle-orm');

        // 1. Récupérer les références sans liaisons
        const unlinkedResult = await (dbConn as unknown as {execute:(q:unknown)=>Promise<[Record<string,unknown>[],unknown]>}).execute(
          sql`SELECT id, title, abstract, research_domain, keywords
           FROM bibliography_entries
           WHERE NOT EXISTS (
             SELECT 1 FROM bibliography_entity_links bel WHERE bel.bibliography_id = bibliography_entries.id
           )
           ORDER BY id
           LIMIT ${sqlInt(input.batchSize, { min: 1, max: 20 })} OFFSET ${sqlInt(input.offset, { min: 0, max: SQL_OFFSET_MAX })}`
        );
        const unlinked: Record<string,unknown>[] = Array.isArray(unlinkedResult) ? unlinkedResult[0] as Record<string,unknown>[] : [];
        if (unlinked.length === 0) return { processed: 0, linked: 0, message: 'Aucune référence non liée trouvée' };

        // 2. Récupérer les noms de plantes et molécules pour le matching
        const plantsResult = await (dbConn as unknown as {execute:(q:unknown)=>Promise<[Record<string,unknown>[],unknown]>}).execute(sql.raw(
          'SELECT id, name, latin_name FROM plants ORDER BY name LIMIT 500'
        ));
        const molsResult = await (dbConn as unknown as {execute:(q:unknown)=>Promise<[Record<string,unknown>[],unknown]>}).execute(sql.raw(
          'SELECT id, name, iupac_name FROM molecules ORDER BY name LIMIT 500'
        ));
        const plants: Record<string,unknown>[] = Array.isArray(plantsResult) ? plantsResult[0] as Record<string,unknown>[] : [];
        const molecules: Record<string,unknown>[] = Array.isArray(molsResult) ? molsResult[0] as Record<string,unknown>[] : [];

        // 3. Appel LLM pour extraire les entités de chaque référence
        let totalLinked = 0;
        const results: Record<string,unknown>[] = [];

        for (const ref of unlinked) {
          try {
            const plantNames = plants.slice(0, 200).map((p: Record<string,unknown>) => String(p.name) + (p.latin_name ? ` (${p.latin_name})` : '')).join(', ');
            const molNames = molecules.slice(0, 200).map((m: Record<string,unknown>) => String(m.name)).join(', ');

            const llmResponse = await invokeLLM({
              messages: [
                {
                  role: 'system',
                  content: `Tu es un expert en botanique et chimie olfactive. Analyse le titre et l'abstract d'une référence bibliographique et identifie les entités (plantes, molécules) mentionnées parmi les listes fournies. Retourne uniquement du JSON valide.`
                },
                {
                  role: 'user',
                  content: `Titre: "${ref.title}"\nAbstract: "${ref.abstract || ''}"\nDomaine: ${ref.research_domain || ''}\n\nPlantes disponibles (extrait): ${plantNames.substring(0, 1000)}\nMolécules disponibles (extrait): ${molNames.substring(0, 1000)}\n\nIdentifie les entités mentionnées. Retourne: {"plants": ["nom exact"], "molecules": ["nom exact"]}`
                }
              ],
              response_format: {
                type: 'json_schema',
                json_schema: {
                  name: 'entity_extraction',
                  strict: true,
                  schema: {
                    type: 'object',
                    properties: {
                      plants: { type: 'array', items: { type: 'string' } },
                      molecules: { type: 'array', items: { type: 'string' } },
                    },
                    required: ['plants', 'molecules'],
                    additionalProperties: false,
                  }
                }
              }
            });

            const content = llmResponse.choices?.[0]?.message?.content;
            if (!content) continue;
            const contentStr = typeof content === 'string' ? content : JSON.stringify(content);

            const extracted = JSON.parse(contentStr);
            let refLinked = 0;

            // Lier les plantes trouvées
            for (const plantName of (extracted.plants || [])) {
              const plant = plants.find((p: Record<string,unknown>) =>
                (p.name as string).toLowerCase() === plantName.toLowerCase() ||
                (p.latin_name && (p.latin_name as string).toLowerCase().includes(plantName.toLowerCase()))
              );
              if (plant) {
                try {
                  await (dbConn as unknown as {execute:(q:unknown)=>Promise<[Record<string,unknown>[],unknown]>}).execute(
                    sql`INSERT IGNORE INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, link_type, relevance_score, notes, provenance, created_at)
                     VALUES (${ref.id}, 'plant', ${plant.id}, 'primary_source', 75, 'Lié automatiquement par LLM', ${PROVENANCE_DE_L_ECRITURE.proposition}, NOW())`
                  );
                  refLinked++;
                } catch {}
              }
            }

            // Lier les molécules trouvées
            for (const molName of (extracted.molecules || [])) {
              const mol = molecules.find((m: Record<string,unknown>) =>
                (m.name as string).toLowerCase() === molName.toLowerCase()
              );
              if (mol) {
                try {
                  await (dbConn as unknown as {execute:(q:unknown)=>Promise<[Record<string,unknown>[],unknown]>}).execute(
                    sql`INSERT IGNORE INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, link_type, relevance_score, notes, provenance, created_at)
                     VALUES (${ref.id}, 'molecule', ${mol.id}, 'chemical', 75, 'Lié automatiquement par LLM', ${PROVENANCE_DE_L_ECRITURE.proposition}, NOW())`
                  );
                  refLinked++;
                } catch {}
              }
            }

            totalLinked += refLinked;
            results.push({ id: ref.id, title: (ref.title as string).substring(0, 60), plants: extracted.plants, molecules: extracted.molecules, linked: refLinked });
          } catch (err: unknown) {
            results.push({ id: ref.id, title: (ref.title as string | undefined)?.substring(0, 60), error: (err as Error).message });
          }
        }

        return {
          processed: unlinked.length,
          linked: totalLinked,
          results,
        };
      }),

    // ─── Appliquer les données enrichies en base (CrossRef / OpenAlex) ────────
    applyEnrichment: protectedProcedure
      .input(z.object({
        id: z.number(),
        title: z.string().optional(),
        authors: z.string().optional(),
        year: z.number().nullable().optional(),
        journal: z.string().nullable().optional(),
        doi: z.string().nullable().optional(),
        url: z.string().nullable().optional(),
        pdfUrl: z.string().nullable().optional(),
        abstract: z.string().nullable().optional(),
        citationsCount: z.number().nullable().optional(),
        publisher: z.string().nullable().optional(),
        volume: z.string().nullable().optional(),
        issue: z.string().nullable().optional(),
        pages: z.string().nullable().optional(),
        source: z.enum(['crossref', 'openalex']).optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, source, pdfUrl, citationsCount, ...fields } = input;
        const updateData: Record<string, unknown> = {};
        if (fields.title !== undefined) updateData.title = fields.title;
        if (fields.authors !== undefined) updateData.authors = fields.authors;
        if (fields.year !== undefined) updateData.year = fields.year;
        if (fields.journal !== undefined) updateData.journal = fields.journal;
        if (fields.doi !== undefined) updateData.doi = fields.doi;
        // Préférer le PDF open access si disponible
        if (pdfUrl) updateData.url = pdfUrl;
        else if (fields.url !== undefined) updateData.url = fields.url;
        if (fields.abstract !== undefined) updateData.abstract = fields.abstract;
        if (fields.publisher !== undefined) updateData.publisher = fields.publisher;
        if (fields.volume !== undefined) updateData.volume = fields.volume;
        if (fields.issue !== undefined) updateData.issue = fields.issue;
        if (fields.pages !== undefined) updateData.pages = fields.pages;
        const sourceLabel = source === 'crossref' ? 'CrossRef' : source === 'openalex' ? 'OpenAlex' : 'API externe';
        updateData.notes = `Enrichi via ${sourceLabel} le ${new Date().toLocaleDateString('fr-FR')}`;
        return db.updateBibliographyEntry(id, updateData as Parameters<typeof db.updateBibliographyEntry>[1]);
      }),

    // ─── Enrichissement automatique depuis CrossRef (par DOI) ────────────────
    enrichFromDOI: publicProcedure
      .input(z.object({ doi: z.string() }))
      .query(async ({ input }) => {
        const doi = input.doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//, '');
        const url = `https://api.crossref.org/works/${encodeURIComponent(doi)}`;
        const res = await fetch(url, { signal: outboundSignal(), headers: { 'User-Agent': 'PERFUMUM-Research/1.0 (mailto:research@perfumum.fr)' } });
        if (!res.ok) throw new Error(`CrossRef: ${res.status} pour DOI ${doi}`);
        const json = await res.json() as { message: Record<string, unknown> };
        const m = json.message;
        const authorsArr = (m.author as Array<{ family?: string; given?: string }> | undefined) || [];
        const authors = authorsArr.map(a => [a.family, a.given].filter(Boolean).join(', ')).join(' and ');
        const dateParts = (m['published-print'] || m['published-online'] || m['issued']) as { 'date-parts'?: number[][] } | undefined;
        const year = dateParts?.['date-parts']?.[0]?.[0] ?? null;
        const containerTitles = m['container-title'] as string[] | undefined;
        const journal = containerTitles?.[0] ?? null;
        const oaLink = (m.link as Array<{ URL: string; 'content-type': string }> | undefined)
          ?.find(l => l['content-type'] === 'application/pdf')?.URL ?? null;
        return {
          title: (m.title as string[] | undefined)?.[0] ?? '',
          authors,
          year,
          journal,
          publisher: (m.publisher as string | undefined) ?? null,
          volume: (m.volume as string | undefined) ?? null,
          issue: (m.issue as string | undefined) ?? null,
          pages: (m.page as string | undefined) ?? null,
          doi,
          issn: (m.ISSN as string[] | undefined)?.[0] ?? null,
          abstract: (m.abstract as string | undefined)?.replace(/<[^>]+>/g, '') ?? null,
          url: (m.URL as string | undefined) ?? null,
          pdfUrl: oaLink,
          source: 'crossref' as const,
        };
      }),

    // ─── Enrichissement automatique depuis OpenAlex (par titre ou DOI) ───────
    enrichFromTitle: publicProcedure
      .input(z.object({ title: z.string(), doi: z.string().optional() }))
      .query(async ({ input }) => {
        // Par le client unique (server/_core/openalex.ts). OpenAlex injoignable : SERVICE_UNAVAILABLE.
        const client = getOpenAlexClient();
        let works: OpenAlexWork[];
        if (input.doi) {
          // Lecture par DOI ; un DOI qu'OpenAlex ne connaît pas rend une liste vide.
          const one = await client.getWorkByDoi(input.doi, { access: "public", select: OPENALEX_WORK_FIELDS });
          works = one.data ? [one.data] : [];
        } else {
          const list = await client.searchWorks({ search: input.title.trim(), perPage: 5, select: OPENALEX_WORK_FIELDS }, { access: "public" });
          works = list.data.results ?? [];
        }
        return works.slice(0, 5).map(w => {
          const authors = (w.authorships ?? []).map(a => a.author?.display_name ?? '').join(' and ');
          const oa = w.open_access;
          const doi = w.doi ? String(w.doi).replace('https://doi.org/', '') : null;
          return {
            title: String(w.display_name || w.title || ''),
            authors,
            year: w.publication_year ? Number(w.publication_year) : null,
            journal: w.primary_location?.source?.display_name ?? null,
            doi,
            url: doi ? `https://doi.org/${doi}` : null,
            pdfUrl: oa?.oa_url ?? null,
            citationsCount: w.cited_by_count ? Number(w.cited_by_count) : 0,
            source: 'openalex' as const,
          };
        });
      }),

    // ─── Importer un article PubMed dans PERFUMUM + lien molécule ──────────────
    importFromPubMed: protectedProcedure
      .input(z.object({
        // Un PMID n'est fait que de chiffres (le site envoie String(nombre)).
        pmid: z.string().regex(/^\d{1,10}$/, "PMID : des chiffres seulement"),
        title: z.string(),
        firstAuthor: z.string().optional(),
        year: z.number().nullable().optional(),
        journal: z.string().optional(),
        doi: z.string().nullable().optional(),
        url: z.string(),
        moleculeId: z.number().int().positive().optional(),
        moleculeName: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const { pmid, title, firstAuthor, year, journal, doi, url, moleculeId, moleculeName } = input;
        // Vérifier si la référence existe déjà (par DOI ou PMID dans notes)
        const dbConn = await db.getDb();
        if (!dbConn) throw new Error('DB non disponible');
        const { sql } = await import('drizzle-orm');
        // Requêtes paramétrées : chaque valeur de l'entrée part en paramètre lié.
        const existingResult = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          doi
            ? sql`SELECT id FROM bibliography_entries WHERE doi = ${doi} LIMIT 1`
            : sql`SELECT id FROM bibliography_entries WHERE notes LIKE ${`%PMID:${pmid}%`} LIMIT 1`
        );
        const existingRows = Array.isArray(existingResult) ? existingResult[0] as Record<string, unknown>[] : [];
        let entryId: number = 0;
        if (existingRows.length > 0) {
          entryId = Number(existingRows[0].id);
        } else {
          // Créer la référence
          const pmidKey = `pubmed_${pmid}`;
          const newEntry = await db.createBibliographyEntry({
            entryKey: pmidKey,
            entryType: 'article',
            title,
            authors: firstAuthor || '',
            year: year ?? null,
            journal: journal || null,
            doi: doi || null,
            url,
            notes: `Importé depuis PubMed. PMID:${pmid}${moleculeName ? `. Molécule: ${moleculeName}` : ''}`,
            tags: ['pubmed', 'auto-import'],
            readStatus: 'unread',
          });
          if (newEntry) entryId = newEntry.id;
        }
        // Créer le lien molécule ↔ publication si moleculeId fourni
        if (moleculeId && entryId) {
          const linkExists = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
            sql`SELECT id FROM bibliography_entity_links WHERE bibliography_id = ${entryId} AND entity_type = 'molecule' AND entity_id = ${moleculeId} LIMIT 1`
          );
          const linkRows = Array.isArray(linkExists) ? linkExists[0] as Record<string, unknown>[] : [];
          if (linkRows.length === 0) {
            await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
              sql`INSERT INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, link_type, relevance_score, notes, provenance, created_at) VALUES (${entryId}, 'molecule', ${moleculeId}, 'chemical', 70, 'Importé depuis PubMed', ${PROVENANCE_DE_L_ECRITURE.proposition}, NOW())`
            );
          }
        }
        return { success: true, entryId, alreadyExisted: existingRows.length > 0 };
      }),

    // ─── Références liées à une recette ─────────────────────────────────────────
    getByRecette: adminProcedure
      .input(z.object({ recetteId: z.number() }))
      .query(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) return [];
        const { sql } = await import('drizzle-orm');
        const result = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`SELECT be.id, be.entry_key, be.title, be.authors, be.year, be.journal, be.doi, be.url, be.abstract, be.research_domain as researchDomain, be.relevance_score as relevanceScore
           FROM bibliography_entries be
           INNER JOIN bibliography_entity_links bel ON bel.bibliography_id = be.id
           WHERE bel.entity_type = 'recette' AND bel.entity_id = ${input.recetteId}
           LIMIT 20`
        );
        return Array.isArray(result) ? result[0] as Record<string, unknown>[] : [];
      }),

    // ─── Références liées à un terroir ──────────────────────────────────────────
    getByTerroir: publicProcedure
      .input(z.object({ terroirId: z.number() }))
      .query(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) return [];
        const { sql } = await import('drizzle-orm');
        const result = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`SELECT be.id, be.entry_key, be.title, be.authors, be.year, be.journal, be.doi, be.url, be.abstract, be.research_domain as researchDomain, be.relevance_score as relevanceScore
           FROM bibliography_entries be
           INNER JOIN bibliography_entity_links bel ON bel.bibliography_id = be.id
           WHERE bel.entity_type = 'terroir' AND bel.entity_id = ${input.terroirId}
           ${etHorsMasquees("be.id", await idsDesFichesMasquees())}
           LIMIT 20`
        );
        return Array.isArray(result) ? result[0] as Record<string, unknown>[] : [];
      }),

    // ─── Références liées à un axe de recherche ──────────────────────────────────
    getByResearchAxis: publicProcedure
      .input(z.object({ axisId: z.number() }))
      .query(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) return [];
        const { sql } = await import('drizzle-orm');
        const result = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`SELECT be.id, be.entry_key, be.title, be.authors, be.year, be.journal, be.doi, be.url, be.abstract, be.research_domain as researchDomain, be.relevance_score as relevanceScore, bel.relevance as linkRelevance, bel.notes as linkNotes
           FROM bibliography_entries be
           INNER JOIN bibliography_axis_links bel ON bel.bibliography_id = be.id
           WHERE bel.axis_id = ${input.axisId}
           ${etHorsMasquees("be.id", await idsDesFichesMasquees())}
           ORDER BY be.relevance_score DESC
           LIMIT 50`
        );
        return Array.isArray(result) ? result[0] as Record<string, unknown>[] : [];
      }),

    // ─── Lier une référence à une recette ────────────────────────────────────────
    linkToRecette: adminProcedure
      .input(z.object({
        bibliographyId: z.number(),
        recetteId: z.number(),
        linkType: z.string().optional(),
        relevanceScore: z.number().optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) throw new Error('DB non disponible');
        const { sql } = await import('drizzle-orm');
        await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`INSERT IGNORE INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, link_type, relevance_score, notes, provenance, created_at)
           VALUES (${input.bibliographyId}, 'recette', ${input.recetteId}, ${input.linkType || 'formulation'}, ${input.relevanceScore || 70}, ${input.notes || ''}, ${PROVENANCE_DE_L_ECRITURE.formulaireAdministration}, NOW())`
        );
        return { success: true };
      }),

    // ─── Lier une référence à un terroir ─────────────────────────────────────────
    linkToTerroir: adminProcedure
      .input(z.object({
        bibliographyId: z.number(),
        terroirId: z.number(),
        linkType: z.string().optional(),
        relevanceScore: z.number().optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) throw new Error('DB non disponible');
        const { sql } = await import('drizzle-orm');
        await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`INSERT IGNORE INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, link_type, relevance_score, notes, provenance, created_at)
           VALUES (${input.bibliographyId}, 'terroir', ${input.terroirId}, ${input.linkType || 'geographic'}, ${input.relevanceScore || 70}, ${input.notes || ''}, ${PROVENANCE_DE_L_ECRITURE.formulaireAdministration}, NOW())`
        );
        return { success: true };
      }),

    // ─── Lier une référence à une plante (entity_link) ───────────────────────────
    linkToPlant: adminProcedure
      .input(z.object({
        bibliographyId: z.number(),
        plantId: z.number(),
        linkType: z.string().optional(),
        relevanceScore: z.number().optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) throw new Error('DB non disponible');
        const { sql } = await import('drizzle-orm');
        await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`INSERT IGNORE INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, link_type, relevance_score, notes, provenance, created_at)
           VALUES (${input.bibliographyId}, 'plant', ${input.plantId}, ${input.linkType || 'primary_source'}, ${input.relevanceScore || 75}, ${input.notes || ''}, ${PROVENANCE_DE_L_ECRITURE.formulaireAdministration}, NOW())`
        );
        return { success: true };
      }),

    // ─── Lier une référence à une molécule (entity_link) ─────────────────────────
    linkToMolecule: adminProcedure
      .input(z.object({
        bibliographyId: z.number(),
        moleculeId: z.number(),
        linkType: z.string().optional(),
        relevanceScore: z.number().optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) throw new Error('DB non disponible');
        const { sql } = await import('drizzle-orm');
        await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`INSERT IGNORE INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, link_type, relevance_score, notes, provenance, created_at)
           VALUES (${input.bibliographyId}, 'molecule', ${input.moleculeId}, ${input.linkType || 'chemical'}, ${input.relevanceScore || 75}, ${input.notes || ''}, ${PROVENANCE_DE_L_ECRITURE.formulaireAdministration}, NOW())`
        );
        return { success: true };
      }),

    // ─── Recherche Semantic Scholar (API gratuite) ────────────────────────────────
    searchSemanticScholar: adminProcedure
      .input(z.object({ query: z.string(), limit: z.number().optional() }))
      .query(async ({ input }) => {
        const q = encodeURIComponent(input.query.trim());
        const limit = input.limit || 5;
        const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${q}&limit=${limit}&fields=title,authors,year,journal,externalIds,openAccessPdf,citationCount,abstract,url`;
        const res = await fetch(url, { headers: { 'User-Agent': 'PERFUMUM-Research/1.0' }, signal: AbortSignal.timeout(10000) });
        if (!res.ok) throw new Error(`Semantic Scholar: ${res.status}`);
        const json = await res.json() as { data?: Record<string, unknown>[] };
        return (json.data || []).map((p: Record<string, unknown>) => ({
          title: String(p.title || ''),
          authors: ((p.authors as Array<{ name: string }> | undefined) || []).map(a => a.name).join(' and '),
          year: p.year ? Number(p.year) : null,
          journal: (p.journal as { name?: string } | undefined)?.name ?? null,
          doi: (p.externalIds as Record<string, string> | undefined)?.DOI ?? null,
          pmid: (p.externalIds as Record<string, string> | undefined)?.PubMed ?? null,
          pdfUrl: (p.openAccessPdf as { url?: string } | undefined)?.url ?? null,
          citationsCount: p.citationCount ? Number(p.citationCount) : 0,
          abstract: (p.abstract as string | undefined) ?? null,
          url: (p.url as string | undefined) ?? null,
          source: 'semanticscholar' as const,
        }));
      }),

    // ─── Recherche Europe PMC (accès libre) ──────────────────────────────────────
    searchEuropePMC: adminProcedure
      .input(z.object({ query: z.string(), limit: z.number().optional() }))
      .query(async ({ input }) => {
        const q = encodeURIComponent(input.query.trim());
        const limit = input.limit || 5;
        const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${q}&resultType=core&pageSize=${limit}&format=json`;
        const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
        if (!res.ok) throw new Error(`Europe PMC: ${res.status}`);
        const json = await res.json() as { resultList?: { result?: Record<string, unknown>[] } };
        return (json.resultList?.result || []).map((p: Record<string, unknown>) => ({
          title: String(p.title || ''),
          authors: String(p.authorString || ''),
          year: p.pubYear ? Number(p.pubYear) : null,
          journal: (p.journalInfo as { journal?: { title?: string } } | undefined)?.journal?.title ?? null,
          doi: (p.doi as string | undefined) ?? null,
          pmid: (p.pmid as string | undefined) ?? null,
          pdfUrl: (p.isOpenAccess === 'Y' && p.fullTextUrlList) ? ((p.fullTextUrlList as { fullTextUrl?: Array<{ url: string; documentStyle: string }> }).fullTextUrl?.find(u => u.documentStyle === 'pdf')?.url ?? null) : null,
          citationsCount: p.citedByCount ? Number(p.citedByCount) : 0,
          abstract: (p.abstractText as string | undefined) ?? null,
          url: p.doi ? `https://doi.org/${p.doi}` : null,
          source: 'europepmc' as const,
        }));
      }),

    // ─── Pipeline OpenAlex — Axe 3.1 Rapport 6 ────────────────────────────────────
    /**
     * Recherche libre dans OpenAlex avec filtres avancés.
     * Supporte : query textuelle, filtre par année, open-access, tri.
     * Retourne jusqu'à 25 résultats enrichis (DOI, abstract, citations, OA).
     */
    searchOpenAlex: publicProcedure
      .input(z.object({
        query: z.string().min(1).max(500),
        yearFrom: z.number().min(1900).max(2100).optional(),
        yearTo: z.number().min(1900).max(2100).optional(),
        openAccessOnly: z.boolean().default(false),
        sortBy: z.enum(["relevance_score", "cited_by_count", "publication_date"]).default("relevance_score"),
        limit: z.number().min(1).max(25).default(10),
      }))
      .query(async ({ input }) => {
        const { query, yearFrom, yearTo, openAccessOnly, sortBy, limit } = input;
        const filters: string[] = [];
        if (yearFrom) filters.push(`from_publication_date:${yearFrom}-01-01`);
        if (yearTo) filters.push(`to_publication_date:${yearTo}-12-31`);
        if (openAccessOnly) filters.push(`is_oa:true`);
        const answer = await getOpenAlexClient().searchWorks(
          {
            search: query,
            perPage: limit,
            sort: `${sortBy}:desc`,
            filter: filters.length > 0 ? filters.join(",") : undefined,
            select: [...OPENALEX_WORK_FIELDS, "abstract_inverted_index"],
          },
          { access: "public" }
        );
        const json = answer.data;
        const results = (json.results ?? []).map(w => {
          // Le résumé, rebâti depuis l'index inversé ; 800 caractères au plus, comme avant.
          const abstract = rebuildAbstract(w.abstract_inverted_index)?.substring(0, 800) ?? null;
          const authors = (w.authorships ?? []).map(a => a.author?.display_name ?? "").filter(Boolean).slice(0, 5).join(", ");
          const doi = w.doi ? w.doi.replace("https://doi.org/", "") : null;
          return {
            openAlexId: w.id ?? null,
            doi,
            title: w.title ?? "Sans titre",
            authors,
            year: w.publication_year ?? null,
            journal: w.primary_location?.source?.display_name ?? null,
            citedByCount: w.cited_by_count ?? 0,
            isOA: w.open_access?.is_oa ?? false,
            oaUrl: w.open_access?.oa_url ?? null,
            abstract,
            url: doi ? `https://doi.org/${doi}` : (w.id ?? null),
          };
        });
        return { results, total: json.meta?.count ?? results.length };
      }),

    /**
     * Import automatique depuis OpenAlex vers la base PERFUMUM.
     * Crée une entrée bibliographique si le DOI n'existe pas encore.
     * Lie automatiquement à l'entité cible (molécule, plante, recette, axe).
     */
    importFromOpenAlex: protectedProcedure
      .input(z.object({
        openAlexId: z.string(),
        doi: z.string().nullable(),
        title: z.string().min(1),
        authors: z.string(),
        year: z.number().nullable(),
        journal: z.string().nullable(),
        abstract: z.string().nullable(),
        isOA: z.boolean(),
        oaUrl: z.string().nullable(),
        citedByCount: z.number(),
        linkTo: z.object({
          entityType: z.enum(["molecule", "plant", "recipe", "research_axis", "terroir"]),
          entityId: z.number(),
        }).optional(),
      }))
      // Lot N4b : le lien vers la fiche choisie : V pour un administrateur, P (proposé) pour un autre compte.
      .mutation(async ({ input, ctx }) => {
        const dbConn = await db.getDb();
        if (!dbConn) throw new Error("DB non disponible");
        const { sql } = await import("drizzle-orm");
        // Vérifier si l'entrée existe déjà
        // Requêtes paramétrées (template `sql` = placeholders liés).
        const checkQuery = input.doi
          ? sql`SELECT id FROM bibliography_entries WHERE doi = ${input.doi} LIMIT 1`
          : sql`SELECT id FROM bibliography_entries WHERE notes LIKE ${`%${input.openAlexId}%`} LIMIT 1`;
        const existing = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(checkQuery);
        const existingRows = Array.isArray(existing) ? existing[0] as Record<string, unknown>[] : [];
        let entryId: number;
        if (existingRows.length > 0) {
          entryId = Number(existingRows[0].id);
        } else {
          const entryKey = `openalex_${Date.now()}`;
          const notesJson = JSON.stringify({ openAlexId: input.openAlexId, citedByCount: input.citedByCount, isOA: input.isOA, oaUrl: input.oaUrl });
          const insertQuery = sql`INSERT INTO bibliography_entries
            (entry_key, title, authors, year, journal, doi, abstract, notes, entry_type, created_at, updated_at)
            VALUES (
              ${entryKey},
              ${input.title},
              ${input.authors},
              ${input.year ?? null},
              ${input.journal ?? null},
              ${input.doi ?? null},
              ${input.abstract ? input.abstract.substring(0, 2000) : null},
              ${notesJson},
              'article',
              NOW(), NOW()
            )`;
          const insertResult = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(insertQuery);
          const insertRows = Array.isArray(insertResult) ? insertResult[0] as { insertId?: number } : {};
          entryId = Number((insertRows as { insertId?: number }).insertId ?? 0);
          if (!entryId) throw new Error("Erreur lors de la création de l'entrée bibliographique");
        }
        let linked = false;
        if (input.linkTo) {
          const { entityType, entityId } = input.linkTo;
          const linkCheck = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
            sql`SELECT id FROM bibliography_entity_links WHERE bibliography_id = ${entryId} AND entity_type = ${entityType} AND entity_id = ${entityId} LIMIT 1`
          );
          const linkRows = Array.isArray(linkCheck) ? linkCheck[0] as Record<string, unknown>[] : [];
          if (linkRows.length === 0) {
            await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
              sql`INSERT INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, provenance, created_at) VALUES (${entryId}, ${entityType}, ${entityId}, ${provenanceDuFormulaire(ctx.user)}, NOW())`
            );
            linked = true;
          }
        }
        return { success: true, entryId, linked, wasExisting: existingRows.length > 0 };
      }),

    /**
     * Recherche OpenAlex ciblée pour une molécule spécifique.
     */
    searchOpenAlexForMolecule: publicProcedure
      .input(z.object({
        moleculeId: z.number(),
        limit: z.number().min(1).max(20).default(8),
      }))
      .query(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) return { results: [], total: 0, moleculeName: "" };
        const { sql } = await import("drizzle-orm");
        const molResult = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`SELECT name, cas_number, iupac_name FROM molecules WHERE id = ${input.moleculeId} LIMIT 1`
        );
        const molRows = Array.isArray(molResult) ? molResult[0] as Record<string, unknown>[] : [];
        if (!molRows[0]) return { results: [], total: 0, moleculeName: "" };
        const mol = molRows[0];
        const searchTerms = [mol.name, mol.iupac_name, mol.cas_number].filter(Boolean).slice(0, 2);
        const query = searchTerms.join(" ");
        const answer = await getOpenAlexClient().searchWorks(
          { search: String(query), perPage: input.limit, sort: "cited_by_count:desc", filter: "type:article", select: OPENALEX_WORK_FIELDS },
          { access: "public" }
        );
        const json = answer.data;
        const results = (json.results ?? []).map(w => ({
          openAlexId: w.id ?? null,
          doi: w.doi ? w.doi.replace("https://doi.org/", "") : null,
          title: w.title ?? "Sans titre",
          authors: (w.authorships ?? []).map(a => a.author?.display_name ?? "").filter(Boolean).slice(0, 3).join(", "),
          year: w.publication_year ?? null,
          journal: w.primary_location?.source?.display_name ?? null,
          citedByCount: w.cited_by_count ?? 0,
          isOA: w.open_access?.is_oa ?? false,
          oaUrl: w.open_access?.oa_url ?? null,
          url: w.doi ? `https://doi.org/${w.doi.replace("https://doi.org/", "")}` : (w.id ?? null),
        }));
        return { results, total: json.meta?.count ?? results.length, moleculeName: String(mol.name) };
      }),

    // ─── Statistiques des liaisons bibliographiques ───────────────────────────────
    // ─── Recherche rapide pour l'autocomplete EntityAutocomplete ────────────────────────────
    search: adminProcedure
      .input(z.object({
        query: z.string().min(2),
        limit: z.number().optional().default(10),
      }))
      .query(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) return [];
        const { sql } = await import('drizzle-orm');
        // Requête paramétrée : le motif LIKE part en valeur liée.
        const pattern = `%${input.query}%`;
        const result = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
          sql`SELECT id, title, authors, year, doi, entry_key as entryKey
            FROM bibliography_entries
            WHERE (title LIKE ${pattern}
              OR authors LIKE ${pattern}
              OR doi LIKE ${pattern})
            ORDER BY year DESC
            LIMIT ${input.limit}`
        );
        return Array.isArray(result) ? result[0] as Record<string, unknown>[] : [];
      }),

    getLinkStats: adminProcedure.query(async () => {
        const dbConn = await db.getDb();
        if (!dbConn) return { total: 0, byType: {} };
        const { sql } = await import('drizzle-orm');
        const result = await (dbConn as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(sql.raw(
          `SELECT entity_type, COUNT(*) as count FROM bibliography_entity_links GROUP BY entity_type`
        ));
        const rows = Array.isArray(result) ? result[0] as Record<string, unknown>[] : [];
        const byType: Record<string, number> = {};
        let total = 0;
        for (const row of rows) {
          byType[String(row.entity_type)] = Number(row.count);
          total += Number(row.count);
        }
        return { total, byType };
      }),
});
