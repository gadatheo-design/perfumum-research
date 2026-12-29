/**
 * Démarre le site compilé en mode autonome pour un test de navigateur (lot D0).
 *
 * Même recette que server/standalone-garde-fou.test.ts : le VRAI serveur
 * (`node dist/index.js`), sans aucune variable Manus, réseau sortant coupé
 * (server/test-support/outbound-recorder.mjs), sur la base de test.
 *
 * Trois visiteurs sont préparés :
 *   - sans session ;
 *   - une session administrateur (connexion locale, `ADMIN_EMAIL`) ;
 *   - une session valide dont le compte n'est pas administrateur : une ligne
 *     `users` au rôle « user », écrite dans la base de test le temps du test,
 *     et un jeton signé avec le `JWT_SECRET` du serveur lancé ici.
 *
 * `TRUST_PROXY=1` : chaque page ouverte par le test se présente avec sa
 * propre adresse (`X-Forwarded-For`), pour que la limite de débit — par
 * adresse — ne compte pas tout le test comme un seul visiteur.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium.
 */
import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { SignJWT } from "jose";
import { COOKIE_NAME } from "../../shared/const";
import { ACCESS_COOKIE_NAME, ACCESS_PATH } from "../_core/accessGate";
import { hashPassword } from "../_core/localAuth";
import { closeAllPools, withMysqlConnection } from "../db/mysqlPool";

const root = path.resolve(import.meta.dirname, "..", "..");
const dist = path.join(root, "dist");

/** Compte ordinaire écrit dans la base de test le temps du test. */
const ORDINARY_OPEN_ID = "garde-admin-compte-ordinaire";
/** Valeur de repli de `appId` en mode autonome (server/_core/localAuth.ts). */
const STANDALONE_APP_ID = "perfumum-standalone";

export type StandaloneSite = {
  baseUrl: string;
  /** `nom=valeur` du cookie de session administrateur. */
  adminCookie: string;
  /** Identifiants de l'administrateur local, tirés au hasard à chaque lancement : pour passer par le formulaire. */
  adminEmail: string;
  adminPassword: string;
  /** `nom=valeur` du cookie d'une session valide sans rôle administrateur. */
  ordinaryCookie: string;
  /** `nom=valeur` du laissez-passer de la porte d'accès, quand `SITE_ACCESS_PASSWORD` est donnée ; null sinon. */
  accesCookie: string | null;
  /** Fin de la sortie du serveur, pour un message d'échec. */
  output(): string;
  stop(): Promise<void>;
};

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

/** `cwd` : le dossier d'où le serveur est lancé (lot M1 : un dossier sans research/mots/mots.json). */
export async function startStandaloneSite(enPlus: Record<string, string> = {}, cwd = root): Promise<StandaloneSite> {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  if (!databaseUrl) throw new Error("DATABASE_URL manquant : ce test demande la base de test (pnpm test:db:load).");
  const dbName = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ""));
  if (!/_test$/.test(dbName)) throw new Error(`Refus : la base « ${dbName} » ne se termine pas par « _test ».`);
  for (const needed of [path.join(dist, "index.js"), path.join(dist, "public", "index.html")]) {
    if (!fs.existsSync(needed)) {
      throw new Error(`${path.relative(root, needed)} est absent : lancer « pnpm build:standalone » avant ce test.`);
    }
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "perfumum-garde-admin-"));
  const adminEmail = "garde-admin@exemple.test";
  const adminPassword = crypto.randomBytes(18).toString("base64url");
  const jwtSecret = crypto.randomBytes(36).toString("base64");
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;

  // Environnement construit à la main : aucune variable de la machine, et
  // surtout aucune variable Manus, ne s'y glisse.
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? workDir,
    LANG: process.env.LANG ?? "C.UTF-8",
    NODE_ENV: "production",
    PERFUMUM_PLATFORM: "standalone",
    PORT: String(port),
    DATABASE_URL: databaseUrl,
    JWT_SECRET: jwtSecret,
    ADMIN_EMAIL: adminEmail,
    ADMIN_PASSWORD_HASH: hashPassword(adminPassword),
    TRUST_PROXY: "1",
    LOG_LEVEL: "warn",
    NODE_OPTIONS: `--import=${path.join(root, "server", "test-support", "outbound-recorder.mjs")}`,
    GARDE_FOU_OUTBOUND_LOG: path.join(workDir, "sorties-serveur.jsonl"),
    ...enPlus,
  };

  let output = "";
  const server: ChildProcess = spawn(process.execPath, [path.join(dist, "index.js")], {
    cwd,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const keep = (chunk: Buffer) => {
    output = (output + chunk.toString("utf8")).slice(-20_000);
  };
  server.stdout?.on("data", keep);
  server.stderr?.on("data", keep);

  const stop = async () => {
    if (server.exitCode === null) {
      server.kill("SIGTERM");
      await new Promise(resolve => {
        const timer = setTimeout(() => {
          server.kill("SIGKILL");
          resolve(null);
        }, 12_000);
        server.once("exit", () => {
          clearTimeout(timer);
          resolve(null);
        });
      });
    }
    await withMysqlConnection(connection =>
      connection.query("DELETE FROM users WHERE openId = ?", [ORDINARY_OPEN_ID])
    ).catch(error => console.error("Base de test : compte ordinaire non retiré, relancer pnpm test:db:load.", error));
    await closeAllPools().catch(() => undefined);
  };

  try {
    const deadline = Date.now() + 60_000;
    for (;;) {
      if (server.exitCode !== null) throw new Error(`Le serveur s'est arrêté au démarrage (code ${server.exitCode}).\n${output.slice(-2000)}`);
      try {
        const response = await fetch(`${baseUrl}/healthz`, { signal: AbortSignal.timeout(2000) });
        if (response.ok) break;
      } catch {
        // pas encore prêt
      }
      if (Date.now() > deadline) throw new Error(`Le serveur ne répond pas sur /healthz.\n${output.slice(-2000)}`);
      await new Promise(resolve => setTimeout(resolve, 300));
    }

    let accesCookie: string | null = null;
    if (enPlus.SITE_ACCESS_PASSWORD) {
      const entree = await fetch(`${baseUrl}${ACCESS_PATH}`, { method: "POST", body: new URLSearchParams({ password: enPlus.SITE_ACCESS_PASSWORD }), redirect: "manual", signal: AbortSignal.timeout(15_000) });
      accesCookie = entree.headers.getSetCookie().map(value => value.split(";")[0]).find(pair => pair.startsWith(`${ACCESS_COOKIE_NAME}=`)) ?? null;
      if (!accesCookie) throw new Error(`La porte d'accès n'a pas rendu de laissez-passer (${entree.status}).`);
    }
    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(accesCookie ? { cookie: accesCookie } : {}) },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!login.ok) throw new Error(`Connexion administrateur refusée (${login.status}) : ${await login.text()}`);
    const adminCookie = (login.headers.getSetCookie?.() ?? [])
      .map(value => value.split(";")[0])
      .find(pair => pair.startsWith(`${COOKIE_NAME}=`));
    if (!adminCookie) throw new Error("La connexion n'a pas rendu de cookie de session.");

    await withMysqlConnection(connection =>
      connection.query(
        `INSERT INTO users (openId, name, email, loginMethod, role)
         VALUES (?, 'Compte ordinaire du garde-fou', 'compte-ordinaire@exemple.test', 'test', 'user')
         ON DUPLICATE KEY UPDATE role = 'user'`,
        [ORDINARY_OPEN_ID]
      )
    );
    const token = await new SignJWT({ openId: ORDINARY_OPEN_ID, appId: STANDALONE_APP_ID, name: "Compte ordinaire du garde-fou" })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setExpirationTime(Math.floor(Date.now() / 1000) + 3600)
      .sign(new TextEncoder().encode(jwtSecret));

    return { baseUrl, adminCookie, adminEmail, adminPassword, accesCookie, ordinaryCookie: `${COOKIE_NAME}=${token}`, output: () => output.slice(-4000), stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
