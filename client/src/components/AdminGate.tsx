import { type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useLocation } from "wouter";
import { isAdminAddress } from "@shared/adminAddress";
import { useAuth } from "@/_core/hooks/useAuth";
import AccesReserve from "@/pages/AccesReserve";

/**
 * Garde unique des pages d'administration (lot D0).
 *
 * Toute adresse sous `/admin` exige une session administrateur :
 *   - sans session, le visiteur est renvoyé à la connexion — le portail en
 *     mode Manus, `/connexion?next=…` en mode autonome : c'est `getLoginUrl()`
 *     qui choisit, la garde ne connaît pas la plateforme ;
 *   - avec une session sans rôle administrateur, la page « Accès réservé »
 *     s'affiche à la place ;
 *   - dans les deux cas, la page demandée n'est pas montée : elle n'appelle
 *     donc aucune procédure.
 *
 * La garde vise le préfixe, pas une liste d'adresses : une page rangée sous
 * `/admin` est gardée sans rien déclarer. Elle ne remplace pas la protection
 * du serveur (adminProcedure), elle évite d'afficher une page qui ne
 * recevrait que des refus.
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  if (!isAdminAddress(location)) return <>{children}</>;
  return <AdminOnly>{children}</AdminOnly>;
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth({ redirectOnUnauthenticated: true });

  if (loading || !user) {
    // Session en cours de lecture, ou renvoi à la connexion en cours.
    return (
      <div className="flex min-h-screen items-center justify-center" role="status" aria-label="Vérification de l'accès">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  if (user.role !== "admin") return <AccesReserve />;
  return <>{children}</>;
}
