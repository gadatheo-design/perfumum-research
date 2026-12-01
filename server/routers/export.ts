import { z } from "zod";
import { adminProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { molecules, recettes } from "../../drizzle/schema";

// Exports complets (table entière en CSV) : réservés aux administrateurs.
export const exportRouter = router({
  molecules: adminProcedure.query(async () => {
    const molecules = await db.getAllMolecules();
    const { objectsToCSV } = await import('../csv-utils');
    return objectsToCSV(molecules);
  }),

  recettes: adminProcedure.query(async () => {
    const recettes = await db.getAllRecettes();
    const { objectsToCSV } = await import('../csv-utils');
    return objectsToCSV(recettes);
  }),

  accords: adminProcedure.query(async () => {
    const accords = await db.getAllAccords();
    const { objectsToCSV } = await import('../csv-utils');
    return objectsToCSV(accords);
  }),

  familles: adminProcedure.query(async () => {
    const familles = await db.getAllFamilies();
    const { objectsToCSV } = await import('../csv-utils');
    return objectsToCSV(familles);
  }),

  matieres: adminProcedure.query(async () => {
    const matieres = await db.getAllMatieres();
    const { objectsToCSV } = await import('../csv-utils');
    return objectsToCSV(matieres);
  }),
})

