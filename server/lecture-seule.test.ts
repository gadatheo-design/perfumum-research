/** Lot X1 : `SITE_LECTURE_SEULE=1` refuse toute mutation avant de l'exécuter ; sans la variable, rien ne change. */
import { afterEach, describe, expect, it } from "vitest";
import { BANDEAU_LECTURE_SEULE, MESSAGE_LECTURE_SEULE, pageAvecBandeau } from "./_core/lectureSeule";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import type { TrpcContext } from "./_core/context";

let executees = 0;
const executer = () => ++executees;
const essai = router({
  publique: publicProcedure.mutation(executer),
  compte: protectedProcedure.mutation(executer),
  admin: adminProcedure.mutation(executer),
  lecture: publicProcedure.query(() => "lue"),
  lectureAdmin: adminProcedure.query(() => "lue"),
});
const appeler = (role: "admin" | null) => essai.createCaller({ user: role && { id: 1, role }, req: { headers: {} }, res: {} } as unknown as TrpcContext);

afterEach(() => {
  delete process.env.SITE_LECTURE_SEULE;
  executees = 0;
});

describe("Le site d'essai en lecture seule", () => {
  it("refuse chaque mutation, administrateur ou non, sans l'exécuter", async () => {
    process.env.SITE_LECTURE_SEULE = "1";
    for (const role of ["admin", null] as const)
      for (const nom of ["publique", "compte", "admin"] as const) await expect(appeler(role)[nom]()).rejects.toMatchObject({ code: "FORBIDDEN", message: MESSAGE_LECTURE_SEULE });
    expect(executees).toBe(0);
  });

  it("laisse les lectures, avec leurs droits", async () => {
    process.env.SITE_LECTURE_SEULE = "1";
    expect(await appeler(null).lecture()).toBe("lue");
    expect(await appeler("admin").lectureAdmin()).toBe("lue");
    await expect(appeler(null).lectureAdmin()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("sans la variable, ou avec une autre valeur, rien ne change", async () => {
    for (const valeur of [undefined, "0"]) {
      if (valeur) process.env.SITE_LECTURE_SEULE = valeur;
      await appeler("admin").admin();
      await expect(appeler(null).admin()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expect(pageAvecBandeau("<head></head>")).toBe("<head></head>");
    }
    expect(executees).toBe(2);
  });

  it("pose la balise du bandeau dans la page", () => {
    process.env.SITE_LECTURE_SEULE = "1";
    expect(pageAvecBandeau("<head></head><body></body>")).toContain(`content="${BANDEAU_LECTURE_SEULE}"`);
  });
});
