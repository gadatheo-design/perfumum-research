/**
 * Où aller après la connexion : le paramètre `next` de `/login`.
 *
 * Une seule définition, lue par la page de connexion
 * (client/src/pages/Login.tsx) et par son test (server/login-next.test.ts).
 */
export function safeNextPath(next: string | null | undefined): string {
  return next && next.startsWith("/") ? next : "/";
}
