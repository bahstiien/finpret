import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import { z } from "zod";
import { cleanMenus, type DatedMenu, gridMenus, plausibleMenus, splitByDate, type TextItem } from "@/engine/canteen";
import { mainText } from "@/engine/import/jsonld";
import { fr } from "@/i18n/fr";
import { callModel, fetchPublic, llmAvailable } from "@/server/recipe-fetch";

/**
 * Import d'un menu de cantine (§13) depuis un PDF, une page web ou une photo. Ordre : grille du PDF (position du
 * texte), découpage par date dans le texte, puis modèle de langage si le résultat n'est pas crédible. Le fichier
 * n'est pas conservé : seuls les menus datés sont enregistrés.
 * Écart avec la spec : pas de passage par Storage ni d'Edge Function (extraction dans l'action serveur).
 */

export const MAX_MENU_BYTES = 5 * 1024 * 1024;

export type MenuKind = "pdf" | "html" | "image";

/** Type réel d'un fichier d'après ses premiers octets (le nom et le type annoncés ne comptent pas). */
export function sniff(bytes: Uint8Array): { kind: MenuKind; media: string } | null {
  const head = Buffer.from(bytes.subarray(0, 16)).toString("latin1");
  if (head.startsWith("%PDF")) return { kind: "pdf", media: "application/pdf" };
  if (head.startsWith("\x89PNG")) return { kind: "image", media: "image/png" };
  if (head.startsWith("\xff\xd8\xff")) return { kind: "image", media: "image/jpeg" };
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WEBP") return { kind: "image", media: "image/webp" };
  if (/^\s*</.test(Buffer.from(bytes.subarray(0, 512)).toString("utf8").replace(/^﻿/, "")))
    return { kind: "html", media: "text/html" };
  return null;
}

/** Texte du PDF (pages fusionnées) et position de chaque morceau de texte, page par page. */
export async function pdfContent(bytes: Uint8Array): Promise<{ text: string; pages: TextItem[][] } | null> {
  try {
    // pdf.js détache le tampon reçu : copie, l'original sert encore pour le modèle de langage.
    const pdf = await getDocumentProxy(bytes.slice());
    const pages: TextItem[][] = [];
    for (let p = 1; p <= Math.min(pdf.numPages, 30); p++) {
      const { items } = await (await pdf.getPage(p)).getTextContent();
      pages.push(
        items.flatMap((i) =>
          "str" in i && i.str.trim()
            ? [{ s: i.str, x: i.transform[4] as number, y: i.transform[5] as number, w: i.width }]
            : [],
        ),
      );
    }
    const { text } = await extractText(pdf, { mergePages: true });
    return { text: text.slice(0, 50_000), pages };
  } catch {
    return null;
  }
}

const llmMenusSchema = z.object({
  menus: z
    .array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), text: z.string().min(3).max(300) }))
    .max(120),
});

const instructions = (today: string) =>
  `Voici un menu de cantine scolaire. Nous sommes le ${today}. Réponds uniquement avec ` +
  `{"menus": [{"date": "AAAA-MM-JJ", "text": "…"}]} : un élément par jour d'école avec déjeuner. ` +
  `Dans "text", les plats du déjeuner dans l'ordre du repas, séparés par ", ", chacun commençant par une majuscule ; ` +
  `garde les deux plats quand un plat de remplacement (végétarien…) est proposé. Ignore le goûter, les jours de ` +
  `vacances, fériés ou sans cantine, les bandeaux (« Menu 4C ») et la légende des labels.`;

async function fromModel(content: string | unknown[]): Promise<DatedMenu[]> {
  if (!llmAvailable()) return [];
  try {
    const parsed = llmMenusSchema.safeParse(await callModel(content, 8000));
    return parsed.success ? parsed.data.menus : [];
  } catch {
    return [];
  }
}

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

/** Menus datés d'un fichier ou d'une page : règles d'abord, modèle de langage si elles échouent. */
export async function menusFromBytes(bytes: Uint8Array, today: string): Promise<DatedMenu[]> {
  const type = sniff(bytes);
  if (!type) return [];
  if (type.kind === "image") {
    return fromModel([
      { type: "image", source: { type: "base64", media_type: type.media, data: base64(bytes) } },
      { type: "text", text: instructions(today) },
    ]);
  }
  if (type.kind === "html") {
    const text = mainText(new TextDecoder("utf-8").decode(bytes), 20_000);
    const found = splitByDate(text, today);
    return plausibleMenus(found, today) ? found : fromModel(`${instructions(today)}\n\n${text}`);
  }
  const pdf = await pdfContent(bytes);
  if (!pdf) return [];
  // La grille annonce ses semaines : seules les dates sont vérifiées (un jour peut aller jusqu'à 300 caractères).
  const grid = gridMenus(pdf.pages);
  if (plausibleMenus(grid, today, 300)) return grid;
  const found = splitByDate(pdf.text, today);
  if (plausibleMenus(found, today)) return found;
  return fromModel([
    { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64(bytes) } },
    { type: "text", text: instructions(today) },
  ]);
}

export type MenuImportError = "blocked" | "unreachable" | "unreadable" | "noDates" | "noModel";
export type MenuImport = { ok: true; menus: DatedMenu[] } | { ok: false; error: MenuImportError };

/** Message à afficher pour un échec d'import. */
export function importError(e: MenuImportError): string {
  return e === "blocked" ? fr.recipeImport.errors.blocked : fr.settings.canteen[e];
}

/** Menus d'un fichier envoyé, ou la raison de l'échec (fichier illisible, aucune date, photo sans modèle). */
export async function menusFromFile(bytes: Uint8Array, today: string): Promise<MenuImport> {
  const type = sniff(bytes);
  if (!type) return { ok: false, error: "unreadable" };
  if (type.kind === "image" && !llmAvailable()) return { ok: false, error: "noModel" };
  const menus = cleanMenus(await menusFromBytes(bytes, today), today);
  return menus.length ? { ok: true, menus } : { ok: false, error: "noDates" };
}

/** Lit un lien (PDF, page web ou image) et en tire les menus datés. */
export async function menusFromUrl(url: string, today: string): Promise<MenuImport> {
  const res = await fetchPublic(url, "menu");
  if (!res.ok) return { ok: false, error: res.error === "blocked" ? "blocked" : "unreachable" };
  return menusFromFile(new Uint8Array(res.bytes), today);
}
