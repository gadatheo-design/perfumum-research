/**
 * Ce qui est réservé à l'administration l'est côté serveur (lot D0).
 *
 * Le préfixe `/admin` range les outils ; il ne protège rien tant que les
 * procédures que ces pages appellent restent publiques. Ce test lit le client
 * (server/test-support/appels-client.ts) et le routeur, sans base :
 *
 *   - chaque procédure appelée seulement par des pages d'administration est
 *     réservée, et refuse un appel sans session (401) comme un appel sans
 *     rôle administrateur (403) ;
 *   - les exports complets (`importExport.*`, `export.*`) sont réservés ;
 *   - une mutation publique figure dans la liste qui la justifie.
 *
 * Une page d'administration est une page sous `/admin`, ou une page que
 * `docs/plan-du-site.tsv` range dans la rubrique « admin ».
 */
import { describe, expect, it } from "vitest";
import { TRPCError } from "@trpc/server";
import { isAdminAddress } from "@shared/adminAddress";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";
import { allProcedures, createPublicContext } from "./test-support/appel-procedures";
import { callerClass, callersByProcedure, readClientCalls } from "./test-support/appels-client";
import { reservedTablesIn, sensitiveFieldsIn } from "./test-support/champs-sensibles";

/**
 * Mutations ouvertes à tous, chacune avec sa raison. Toute autre mutation
 * publique fait échouer le test : la réserver, ou l'ajouter ici en disant
 * pourquoi elle doit rester ouverte.
 */
const MUTATIONS_PUBLIQUES: Record<string, string> = {
  "auth.logout": "efface le cookie de session du visiteur qui l'appelle ; rien d'autre n'est écrit",
  "analytics.trackEvent":
    "relève une consultation (page vue, recherche) depuis les pages publiques : c'est le visiteur anonyme qu'elle compte",
  "formulation.calculateDilution": "calcul pur, sans lecture ni écriture en base ; mutation par sa forme seulement",
};

const procedures = allProcedures();
const calls = readClientCalls(procedures.map(procedure => procedure.name));
const callers = callersByProcedure(calls);

function contextFor(role: "user" | "admin" | null): TrpcContext {
  const context = createPublicContext();
  if (!role) return context;
  return {
    ...context,
    user: {
      id: 999_001,
      openId: `test-${role}`,
      name: `Compte ${role}`,
      email: `${role}@exemple.test`,
      loginMethod: "test",
      role,
      createdAt: new Date("2026-01-01T12:00:00Z"),
      updatedAt: new Date("2026-01-01T12:00:00Z"),
      lastSignedIn: new Date("2026-01-01T12:00:00Z"),
    },
  };
}

/** Code de l'erreur rendue par un appel sans argument ; « aucune » s'il aboutit. */
async function refusalCode(name: string, context: TrpcContext): Promise<string> {
  const caller = appRouter.createCaller(context);
  const fn = name.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], caller) as (
    input?: unknown
  ) => Promise<unknown>;
  try {
    await fn(undefined);
    return "aucune";
  } catch (error) {
    return error instanceof TRPCError ? error.code : `erreur hors tRPC : ${String(error)}`;
  }
}

function listing(names: string[], limit = 25): string {
  const shown = names.slice(0, limit).join("\n  ");
  return `\n  ${shown}${names.length > limit ? `\n  … et ${names.length - limit} autres` : ""}\n`;
}

describe("lecture du client : pages et procédures", () => {
  it("retrouve les pages d'administration et suit tous les imports", () => {
    const admin = calls.pages.filter(page => page.classe === "admin");
    expect(admin.filter(page => isAdminAddress(page.route)).length).toBeGreaterThan(50);
    expect(calls.pages.filter(page => page.classe === "publique").length).toBeGreaterThan(200);
    // Un import non suivi cacherait les appels d'un composant : la procédure
    // paraîtrait moins appelée qu'elle ne l'est.
    expect(calls.importsPerdus).toEqual([]);
  });

  it("reconnaît les formes d'appel du client", () => {
    // trpc.a.b.useQuery dans l'habillage commun (la garde lit la session,
    // la recherche globale interroge le serveur) : sur toutes les pages.
    expect(callerClass(callers.get("auth.me"))).toBe("les deux");
    expect(callers.get("search.global")?.habillage).toBe(true);
    // trpc.a.b.useQuery dans une page publique.
    expect(callerClass(callers.get("molecules.getById"))).toBe("publiques");
    // Adresse écrite en dur : `/api/trpc/importExport.${…}` vaut pour tout le routeur.
    expect(callers.get("importExport.exportMoleculesCSV")?.pagesAdmin.length).toBeGreaterThan(0);
  });
});

describe("procédures réservées à l'administration", () => {
  const adminOnly = procedures.filter(procedure => callerClass(callers.get(procedure.name)) === "admin");

  it("chaque procédure appelée seulement par des pages d'administration est réservée", () => {
    expect(adminOnly.length).toBeGreaterThan(100);
    const open = adminOnly
      .filter(procedure => procedure.access !== "admin")
      .map(procedure => `${procedure.name} (${procedure.type === "query" ? "lecture" : "écriture"}, ${procedure.access === "protected" ? "connexion seule" : "publique"})`);
    expect(open, `${open.length} procédures à réserver (adminProcedure) :${listing(open)}`).toEqual([]);
  });

  it("une procédure réservée refuse un appel sans session (401) et un appel sans rôle administrateur (403)", async () => {
    const reserved = procedures.filter(procedure => procedure.access === "admin");
    expect(reserved.length).toBeGreaterThan(100);
    const wrong: string[] = [];
    for (const procedure of reserved) {
      const anonymous = await refusalCode(procedure.name, contextFor(null));
      const ordinary = await refusalCode(procedure.name, contextFor("user"));
      if (anonymous !== "UNAUTHORIZED" || ordinary !== "FORBIDDEN") {
        wrong.push(`${procedure.name} : sans session ${anonymous}, sans rôle administrateur ${ordinary}`);
      }
    }
    expect(wrong, `attendu UNAUTHORIZED (401) puis FORBIDDEN (403) :${listing(wrong)}`).toEqual([]);
  });

  it("une procédure à connexion seule refuse un appel sans session (401)", async () => {
    const wrong: string[] = [];
    for (const procedure of procedures.filter(candidate => candidate.access === "protected")) {
      const anonymous = await refusalCode(procedure.name, contextFor(null));
      if (anonymous !== "UNAUTHORIZED") wrong.push(`${procedure.name} : ${anonymous}`);
    }
    expect(wrong, listing(wrong)).toEqual([]);
  });

  it("les exports complets (importExport.*, export.*) sont réservés", () => {
    const exports = procedures.filter(procedure => /^(importExport|export)\./.test(procedure.name));
    expect(exports.length).toBeGreaterThan(8);
    const open = exports.filter(procedure => procedure.access !== "admin").map(procedure => procedure.name);
    expect(open, listing(open)).toEqual([]);
  });
});

describe("mutations publiques", () => {
  it("chaque mutation publique est justifiée", () => {
    const open = procedures.filter(procedure => procedure.type === "mutation" && !procedure.access).map(procedure => procedure.name);
    const unjustified = open.filter(name => !(name in MUTATIONS_PUBLIQUES));
    expect(unjustified, `mutations publiques sans justification :${listing(unjustified)}`).toEqual([]);
  });

  it("la liste ne garde aucune entrée périmée", () => {
    const stale = Object.keys(MUTATIONS_PUBLIQUES).filter(
      name => !procedures.some(procedure => procedure.name === name && procedure.type === "mutation" && !procedure.access)
    );
    expect(stale).toEqual([]);
  });
});

describe("repérage des données réservées", () => {
  it("reconnaît un champ sensible par son nom, à toute profondeur et dans les deux écritures", () => {
    expect(sensitiveFieldsIn({ name: "Maison A", contactPerson: "x" })).toEqual(["contact_person"]);
    expect(sensitiveFieldsIn([{ supplier: { payment_terms: "30 jours" } }])).toEqual(["payment_terms"]);
    expect(sensitiveFieldsIn({ items: [{ nested: { Email: null } }] })).toEqual(["email"]);
  });

  it("reconnaît une valeur semée dans une colonne sensible, même renommée", () => {
    expect(sensitiveFieldsIn({ contact: "contact_person-2" })).toEqual(["contact_person"]);
    expect(sensitiveFieldsIn({ label: "personne1@exemple.test" })).toEqual(["email"]);
    expect(sensitiveFieldsIn({ details: JSON.stringify({ phone: "x" }) })).toEqual(["phone"]);
  });

  it("ne signale pas une réponse ordinaire", () => {
    expect(sensitiveFieldsIn({ id: 1, name: "name-1", description: "description-1", price_range: "price_range-1" })).toEqual([]);
    expect(sensitiveFieldsIn(null)).toEqual([]);
  });

  it("reconnaît une table réservée dans une requête, pas dans un nom voisin", () => {
    expect(reservedTablesIn("select * from `extended_suppliers` where id = ?")).toEqual(["extended_suppliers"]);
    expect(reservedTablesIn("SELECT COUNT(*) FROM users u JOIN notifications n ON 1")).toEqual(["users", "notifications"]);
    expect(reservedTablesIn("select * from user_favorites, superusers")).toEqual([]);
  });

  it("une adresse d'administration est sous /admin, quelle que soit la casse", () => {
    expect(isAdminAddress("/admin")).toBe(true);
    expect(isAdminAddress("/admin/molecules/3?tab=x")).toBe(true);
    expect(isAdminAddress("/Admin/Molecules")).toBe(true);
    expect(isAdminAddress("/administration")).toBe(false);
    expect(isAdminAddress("/molecules/admin")).toBe(false);
  });
});
