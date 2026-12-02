/**
 * Format d'erreur unique de l'API (lot B, étape 6).
 *
 * Trois informations, toujours les mêmes, quel que soit le point d'entrée :
 *   - `code`      : cause, en majuscules (NOT_FOUND, UNAUTHORIZED,
 *                   TOO_MANY_REQUESTS, INTERNAL_SERVER_ERROR…) ;
 *   - message     : phrase destinée à la personne ;
 *   - `requestId` : identifiant à retrouver dans le journal du serveur.
 *
 * Routes HTTP ordinaires (/api/auth, /files, porte d'accès…) :
 *   { "error": "<message>", "code": "<CODE>", "requestId": "<id>" }
 *   `error` reste une chaîne : les écrans qui la lisent n'ont pas à changer.
 *
 * Procédures tRPC : l'enveloppe tRPC habituelle, avec le message dans
 * `error.message`, le code dans `error.data.code` et l'identifiant dans
 * `error.data.requestId` (voir errorFormatter dans trpc.ts).
 *
 * Une erreur interne ne montre jamais le détail technique (texte d'une
 * requête SQL, message du pilote) : il est dans le journal, sous l'identifiant.
 */
import type { Request, Response } from "express";

export const INTERNAL_ERROR_MESSAGE = "Erreur interne du serveur.";

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "TOO_MANY_REQUESTS"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_SERVER_ERROR";

export interface ApiErrorBody {
  error: string;
  code: ApiErrorCode;
  requestId?: string;
}

export function apiErrorBody(
  req: Pick<Request, "requestId">,
  code: ApiErrorCode,
  message: string,
  extra: Record<string, unknown> = {}
): ApiErrorBody & Record<string, unknown> {
  return { error: message, code, requestId: req.requestId, ...extra };
}

export function sendApiError(
  req: Pick<Request, "requestId">,
  res: Response,
  status: number,
  code: ApiErrorCode,
  message: string,
  extra: Record<string, unknown> = {}
): void {
  res.status(status).json(apiErrorBody(req, code, message, extra));
}

/**
 * Vrai si l'erreur vient de la base ou de son pilote : son message contient
 * du SQL ou des noms de tables, et ne doit pas partir chez le client.
 */
export function isDatabaseError(error: unknown): boolean {
  for (let current: unknown = error, depth = 0; current && depth < 5; depth++) {
    const e = current as { code?: unknown; sqlMessage?: unknown; errno?: unknown; message?: unknown; cause?: unknown };
    if (typeof e.sqlMessage === "string") return true;
    if (typeof e.code === "string" && /^(ER_|PROTOCOL_|ECONNREFUSED|ETIMEDOUT|ECONNRESET)/.test(e.code)) return true;
    if (typeof e.message === "string" && /^Failed query:/i.test(e.message)) return true;
    current = e.cause;
  }
  return false;
}

/** Message à montrer pour une erreur tRPC : inchangé, sauf détail technique d'une erreur interne. */
export function publicErrorMessage(code: string, message: string, cause: unknown): string {
  if (code !== "INTERNAL_SERVER_ERROR") return message;
  return isDatabaseError(cause) || /^Failed query:/i.test(message) ? INTERNAL_ERROR_MESSAGE : message;
}
