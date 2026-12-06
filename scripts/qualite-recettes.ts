// Contrôle qualité des recettes du seed : quantités, unités, prix, étapes, temps, doublons, régime/saison, photos, matériel.
// Usage : pnpm qualite                      résumé par gravité et par catégorie
//         pnpm qualite --report <fichier.md>  rapport Markdown complet
//         pnpm qualite --json                 constats en JSON
// Code de sortie 1 s'il reste des constats « critique » (ou si le seed est invalide).
import { readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { validateSeed } from "../src/engine/catalog";
import { CATEGORIES, checkQuality, type Finding, type Severity } from "../src/engine/catalog/quality";
import { rawSeed } from "../src/engine/catalog/seed-files";
import photos from "../src/seo/photos.json";

const { seed, issues, warnings } = validateSeed(rawSeed);
if (!seed) {
  console.error(`Seed invalide :\n- ${issues.join("\n- ")}`);
  process.exit(1);
}
const photoFiles = new Set(
  readdirSync(path.join(process.cwd(), "public", "recettes"))
    .filter((f) => f.endsWith(".webp"))
    .map((f) => f.slice(0, -5)),
);
const findings: Finding[] = [
  ...issues.map((msg) => ({ sev: "critique" as const, cat: "validateSeed", id: "-", msg })),
  ...checkQuality(seed, photos, photoFiles),
];
const recipeCount = seed.mains.length + seed.soups.length + seed.simples.length + seed.cakes.length;
const SEVS: Severity[] = ["critique", "majeur", "mineur"];
const cats = ["validateSeed", ...CATEGORIES];
const count = (f: (x: Finding) => boolean) => findings.filter(f).length;

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(findings, null, 1));
} else {
  const table = [
    `| Catégorie | ${SEVS.join(" | ")} |`,
    `|---|${SEVS.map(() => "---:").join("|")}|`,
    ...cats
      .filter((c) => count((x) => x.cat === c))
      .map((c) => `| ${c} | ${SEVS.map((s) => count((x) => x.cat === c && x.sev === s)).join(" | ")} |`),
    `| **Total** | ${SEVS.map((s) => `**${count((x) => x.sev === s)}**`).join(" | ")} |`,
  ].join("\n");
  const head = `${recipeCount} recettes contrôlées (${seed.mains.length} plats, ${seed.soups.length} soupes, ${seed.simples.length} soirs simples, ${seed.cakes.length} goûters), ${warnings.length} avertissement(s) de validateSeed.`;
  const reportIdx = process.argv.indexOf("--report");
  if (reportIdx > 0) {
    const file = process.argv[reportIdx + 1];
    if (!file) throw new Error("--report attend un chemin de fichier");
    const sections = SEVS.flatMap((s) => [
      `\n## ${s[0]!.toUpperCase() + s.slice(1)} (${count((x) => x.sev === s)})`,
      ...cats
        .filter((c) => count((x) => x.cat === c && x.sev === s))
        .flatMap((c) => {
          // Même message pour plusieurs recettes : une seule ligne.
          const byMsg = new Map<string, string[]>();
          for (const x of findings.filter((y) => y.cat === c && y.sev === s))
            byMsg.set(x.msg, [...(byMsg.get(x.msg) ?? []), x.id]);
          return [
            `\n### ${c}\n`,
            ...[...byMsg].map(([msg, ids]) =>
              ids.length > 1
                ? `- ${msg} (${ids.length}) : ${ids.map((id) => `\`${id}\``).join(", ")}`
                : `- \`${ids[0]}\` : ${msg}`,
            ),
          ];
        }),
    ]);
    writeFileSync(file, [`# Contrôle qualité du catalogue`, "", head, "", table, ...sections, ""].join("\n"));
    console.log(`Rapport écrit dans ${file}`);
  }
  console.log(head + "\n\n" + table);
}
process.exit(count((x) => x.sev === "critique") ? 1 : 0);
