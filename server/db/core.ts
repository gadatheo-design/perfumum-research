/**
 * Module: core
 * Infrastructure de base de données : connexion, getDb, upsertUser, getUserByOpenId
 * Ce module est le fondement de tous les autres modules server/db/
 */
import { siteEnLectureSeule } from "../_core/lectureSeule";
import { eq, and, or, isNull, isNotNull, not, desc, asc, sql, like, gte, lte, inArray, notInArray, count, type SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "../../drizzle/schema";
import { ENV } from '../_core/env';
import { logger } from '../_core/logger';
import { createAppPool } from './mysqlPool';
import { expandSearchQuery, getSynonyms, normalizeSearchTerm, categorizeOlfactiveTerm, getDictionaryStats } from '../../shared/olfactiveSynonyms';
import { expandWithScientificNames, getScientificDictionaryStats } from '../../shared/botanicalLatinNames';

/**
 * Instance Drizzle de l'application. Son `$client` est le pool PROMESSE créé
 * par createAppPool (mysql2/promise) : `db.$client.query(...)` renvoie une
 * promesse, et `db.$client.promise()` n'existe pas. Pour une requête SQL
 * brute, passer par `queryRows()` (./rawQuery.ts).
 */
export type AppDb = Omit<ReturnType<typeof drizzle>, "$client"> & {
  $client: import("mysql2/promise").Pool;
};

let _db: AppDb | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      // Lot 5 — schéma Drizzle complet (toutes les tables de drizzle/schema-modules/,
      // pas seulement les 39 précédemment listées à la main). Sans risque connu :
      // aucun fichier du dépôt n'utilise l'API relationnelle db.query.*, qui est la
      // seule à dépendre de ce schema; .select().from(table) fonctionne indépendamment.
      // Drizzle reçoit un pool créé par createAppPool plutôt que l'URL : avec
      // l'URL, il ouvrait un pool aux réglages par défaut de mysql2, dont les
      // connexions inactives ne sont jamais fermées (TiDB Cloud les coupe au
      // bout de 340 s, et la requête suivante échouait).
      // Le type exposé reste celui d'avant (schéma non précisé), pour ne rien
      // changer chez les appelants de getDb().
      _db = drizzle(createAppPool(process.env.DATABASE_URL), {
        mode: "default",
        schema,
      }) as unknown as AppDb;
    } catch (error) {
      // Le plus important à voir en production : sans base, l'application
      // répond mais ne sert plus rien d'utile.
      logger.error("connexion à la base impossible", { error });
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: schema.InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  // Lot X1 : le site d'essai n'écrit rien ; le compte doit déjà être dans la base.
  if (siteEnLectureSeule()) return;

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: schema.InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(schema.users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    logger.error("échec de l'enregistrement utilisateur", { error });
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(schema.users).where(eq(schema.users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}
