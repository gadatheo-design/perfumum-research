/**
 * Enregistreur d'appels sortants, chargé AVANT le serveur :
 *
 *   NODE_OPTIONS=--import=<ce fichier> GARDE_FOU_OUTBOUND_LOG=<fichier> node dist/index.js
 *
 * Toute connexion vers une machine autre que celle-ci (et que la base de
 * DATABASE_URL) est notée dans le fichier, une ligne JSON par tentative,
 * puis refusée : le serveur testé ne joint aucun service externe.
 *
 * L'interception se fait au niveau le plus bas (net.Socket.connect), par où
 * passent fetch, http, https et le pilote MySQL : rien ne lui échappe. fetch
 * est aussi enveloppé, pour noter l'adresse complète demandée.
 *
 * Utilisé par server/standalone-garde-fou.test.ts. Jamais chargé en service.
 */
import fs from "node:fs";
import net from "node:net";

const logFile = process.env.GARDE_FOU_OUTBOUND_LOG;
if (!logFile) throw new Error("GARDE_FOU_OUTBOUND_LOG manquant");

const allowed = new Set(["127.0.0.1", "localhost", "::1", "0.0.0.0", ""]);
try {
  if (process.env.DATABASE_URL) allowed.add(new URL(process.env.DATABASE_URL).hostname);
} catch {
  // Adresse de base illisible : le serveur le dira lui-même.
}

function record(entry) {
  fs.appendFileSync(logFile, JSON.stringify(entry) + "\n");
}

/** Hôte et port visés par un appel à socket.connect(), ou null pour un socket local. */
function target(args) {
  let first = args[0];
  if (Array.isArray(first)) first = first[0]; // arguments déjà normalisés par net.connect()
  if (first && typeof first === "object") {
    if (first.path) return null;
    return { host: String(first.host ?? "localhost"), port: Number(first.port) };
  }
  if (typeof first === "number" || /^\d+$/.test(String(first))) {
    return { host: typeof args[1] === "string" ? args[1] : "localhost", port: Number(first) };
  }
  return null;
}

const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function connect(...args) {
  const destination = target(args);
  if (!destination || allowed.has(destination.host)) return originalConnect.apply(this, args);
  record({ via: "socket", host: destination.host, port: destination.port });
  const error = Object.assign(new Error(`réseau coupé par le garde-fou : ${destination.host}`), {
    code: "ENETUNREACH",
  });
  queueMicrotask(() => this.destroy(error));
  return this;
};

const originalFetch = globalThis.fetch;
globalThis.fetch = function fetch(input, init) {
  try {
    const url = new URL(typeof input === "string" ? input : (input?.url ?? String(input)));
    if (!allowed.has(url.hostname)) {
      record({
        via: "fetch",
        host: url.hostname,
        url: `${url.origin}${url.pathname}`,
        userAgent: new Headers(init?.headers ?? input?.headers ?? {}).get("user-agent"),
      });
    }
  } catch {
    // Adresse illisible : fetch échouera de lui-même.
  }
  return originalFetch.call(this, input, init);
};
