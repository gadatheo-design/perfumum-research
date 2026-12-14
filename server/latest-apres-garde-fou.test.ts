/**
 * « latest » ne désigne que la dernière version de main validée par le
 * garde-fou (mise en ligne, 14.12).
 *
 * Render redéploie de lui-même l'image inscrite dans ses réglages (variable
 * d'environnement enregistrée, « Manual Deploy », reprise après une
 * suspension). Les réglages portent `:latest` : cette étiquette ne doit donc
 * bouger qu'une fois le garde-fou vert sur le même commit. Le travail de
 * construction ne la publie plus ; le travail de déploiement la pose, après
 * l'attente du garde-fou et avant l'appel à Render.
 *
 * Aucun lecteur YAML n'est dans les dépendances : le workflow est lu par le
 * texte, selon son indentation (deux espaces par niveau).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const workflow = fs.readFileSync(
  path.resolve(import.meta.dirname, "..", ".github", "workflows", "docker.yml"),
  "utf8",
);

/** Le texte d'un travail : de « ␣␣<nom>: » jusqu'au travail suivant. */
function job(name: string): string {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  expect(start, `travail « ${name} » introuvable`).toBeGreaterThan(0);
  const rest = workflow.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[A-Za-z0-9_-]+:\n/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

type Step = { name: string; if: string; uses: string; text: string };

/** Les étapes d'un travail, dans l'ordre. */
function steps(jobText: string): Step[] {
  const start = jobText.indexOf("\n    steps:\n");
  expect(start, "pas de rubrique steps").toBeGreaterThan(0);
  return jobText
    .slice(start + "\n    steps:\n".length)
    .split(/\n(?= {6}- )/)
    .map(text => ({
      text,
      name: text.match(/^ {6}- name: (.+)$|^ {8}name: (.+)$/m)?.slice(1).find(Boolean)?.trim() ?? "",
      if: text.match(/^ {6}- if: (.+)$|^ {8}if: (.+)$/m)?.slice(1).find(Boolean)?.trim() ?? "",
      uses: text.match(/^ {6}- uses: (.+)$|^ {8}uses: (.+)$/m)?.slice(1).find(Boolean)?.trim() ?? "",
    }));
}

/** Les lignes d'une rubrique de premier niveau du travail (permissions…). */
function block(jobText: string, key: string): string[] {
  const match = jobText.match(new RegExp(`\\n {4}${key}:\\n((?: {6}.*\\n| *#.*\\n)+)`));
  expect(match, `rubrique « ${key} » introuvable`).not.toBeNull();
  return match![1]
    .split("\n")
    .map(line => line.replace(/#.*$/, "").trim())
    .filter(Boolean);
}

const dependDuHook = (condition: string) => condition.includes("steps.hook");

describe("workflow « Image Docker » : latest après le garde-fou", () => {
  it("le travail « Construire et publier » ne publie plus latest", () => {
    const build = job("build");
    const meta = steps(build).find(step => step.uses.startsWith("docker/metadata-action"));
    expect(meta, "étape docker/metadata-action introuvable").toBeDefined();
    expect(meta!.text).not.toMatch(/latest/);
  });

  it("le travail de déploiement peut écrire dans le registre", () => {
    const permissions = block(job("deployer"), "permissions");
    expect(permissions).toContain("contents: read");
    expect(permissions).toContain("actions: read");
    expect(permissions).toContain("packages: write");
  });

  it("dans l'ordre : attendre le garde-fou, marquer sha-<commit> comme latest, appeler Render", () => {
    const list = steps(job("deployer"));
    const attente = list.findIndex(step => step.text.includes("attendre-garde-fou.sh"));
    const connexion = list.findIndex(step => step.uses.startsWith("docker/login-action"));
    const marquage = list.findIndex(step => /docker buildx imagetools create/.test(step.text));
    const render = list.findIndex(step => step.text.includes("deployer-sur-render.sh"));

    expect(attente, "attente du garde-fou introuvable").toBeGreaterThanOrEqual(0);
    expect(connexion, "connexion au registre introuvable").toBeGreaterThan(attente);
    expect(marquage, "marquage latest introuvable").toBeGreaterThan(connexion);
    expect(render, "appel à Render introuvable").toBeGreaterThan(marquage);

    // La connexion vise ghcr.io avec le jeton du workflow.
    expect(list[connexion].text).toMatch(/registry: \$\{\{ env\.REGISTRY \}\}/);
    expect(list[connexion].text).toMatch(/password: \$\{\{ secrets\.GITHUB_TOKEN \}\}/);

    // Le marquage : latest pointe sur l'image sha-<commit> déjà publiée, nom en minuscules.
    const commande = list[marquage].text.replace(/\\\n\s*/g, " ");
    expect(commande).toMatch(
      /docker buildx imagetools create --tag "?\$\{?REGISTRY\}?\/\$\{IMAGE_NAME,,\}:latest"? "?\$\{?REGISTRY\}?\/\$\{IMAGE_NAME,,\}:sha-\$\{?GITHUB_SHA\}?"?/,
    );
  });

  it("l'attente et le marquage tournent sur main sans le secret ; seul l'appel à Render en dépend", () => {
    const deployer = job("deployer");
    const jobIf = deployer.match(/^ {4}if: (.+)$/m)?.[1] ?? "";
    expect(jobIf).toContain("github.ref == 'refs/heads/main'");
    expect(dependDuHook(jobIf)).toBe(false);

    const list = steps(deployer);
    const render = list.findIndex(step => step.text.includes("deployer-sur-render.sh"));
    for (const [index, step] of list.entries()) {
      if (index === render) continue;
      if (step.name === "Le hook est-il configuré ?") continue;
      expect(dependDuHook(step.if), `l'étape « ${step.name || step.uses} » dépend du hook`).toBe(false);
    }
    expect(list[render].if).toBe("steps.hook.outputs.present == 'oui'");
  });

  it("« Vérifier la version en ligne » vient après l'appel à Render, sans dépendre du secret du hook", () => {
    const list = steps(job("deployer"));
    const render = list.findIndex(step => step.text.includes("deployer-sur-render.sh"));
    const verification = list.findIndex(step => step.name === "Vérifier la version en ligne");
    expect(verification, "étape « Vérifier la version en ligne » introuvable").toBeGreaterThan(render);

    const etape = list[verification];
    expect(etape.text).toContain("verifier-en-ligne.sh");
    expect(etape.text).toMatch(/RENDER_SITE_URL: \$\{\{ vars\.RENDER_SITE_URL \}\}/);
    expect(etape.text).toMatch(/"\$GITHUB_SHA"/);
    // La variable se lit sans le secret : ni condition sur le hook, ni secret lu.
    expect(dependDuHook(etape.if)).toBe(false);
    expect(etape.text).not.toMatch(/secrets\./);
  });

  it("un échec de l'attente arrête tout : aucune étape ne passe outre", () => {
    const deployer = job("deployer");
    expect(deployer).not.toMatch(/continue-on-error/);
    for (const step of steps(deployer)) {
      expect(step.if, `« ${step.name || step.uses} » tournerait après un échec`).not.toMatch(/always\(\)|failure\(\)|!cancelled\(\)/);
    }
  });

  it("un échec avant « | tee » fait échouer l'étape (pipefail)", () => {
    // Sans `shell: bash`, GitHub lance `bash -e {0}`, sans pipefail : le code
    // de sortie d'un « script | tee » est celui de tee. Le 11.12 (HTTP 409),
    // puis les 12 et 13.12 (HTTP 404), Render a refusé l'appel du hook et
    // l'étape est restée verte.
    for (const step of steps(job("deployer"))) {
      const run = step.text.slice(step.text.indexOf("run:"));
      const tube = run.search(/\| tee\b/);
      if (tube < 0) continue;
      const pipefail = /^ {8}shell: bash\s*$/m.test(step.text) || run.slice(0, tube).includes("set -o pipefail");
      expect(pipefail, `« ${step.name} » masque l'échec avant « | tee »`).toBe(true);
    }
  });

  it("une exécution remplacée est annulée : elle ne marque jamais latest", () => {
    const concurrency = workflow.match(/\nconcurrency:\n((?: {2}.*\n)+)/)?.[1] ?? "";
    expect(concurrency).toMatch(/group: docker-\$\{\{ github\.ref \}\}/);
    expect(concurrency).toMatch(/cancel-in-progress: true/);
  });
});
