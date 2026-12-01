import "server-only";
import type { DatedMenu } from "@/engine/canteen";
import type { Db } from "@/server/db";
import { withSession } from "@/server/session";

/**
 * Champs d'un menu d'école lu dans un import : 1er plat en entrée, dernier en dessert, le reste en plat principal
 * (plat, plat de remplacement, accompagnement, laitage). `menuText` les remet dans le même ordre.
 */
export function menuFields(text: string) {
  const dishes = text.split(/,\s+(?=\p{Lu})/u).map((d) => d.trim());
  if (dishes.length < 3) return { starter: null, main: text.slice(0, 200), dessert: null };
  return {
    starter: dishes[0]!.slice(0, 200),
    main: dishes.slice(1, -1).join(", ").slice(0, 200),
    dessert: dishes.at(-1)!.slice(0, 200),
  };
}

/**
 * Enregistre des menus importés pour une école : brouillons à vérifier (import à la main) ou publiés d'office (lien
 * suivi). Un menu déjà publié, ou saisi par une autre association, n'est jamais écrasé. Renvoie les dates écrites.
 */
export async function storeSchoolMenus(
  db: Db,
  schoolId: string,
  associationId: string,
  menus: DatedMenu[],
  status: "draft" | "published",
): Promise<string[]> {
  if (!menus.length) return [];
  const existing = await db
    .selectFrom("school_menus")
    .select(["date", "status", "association_id"])
    .where("school_id", "=", schoolId)
    .where(
      "date",
      "in",
      menus.map((m) => m.date),
    )
    .execute();
  const locked = new Set(
    existing.filter((e) => e.status === "published" || e.association_id !== associationId).map((e) => e.date),
  );
  const rows = menus
    .filter((m) => !locked.has(m.date))
    .map((m) => ({
      school_id: schoolId,
      association_id: associationId,
      date: m.date,
      side: null,
      dairy: null,
      ...menuFields(m.text),
      status,
    }));
  if (!rows.length) return [];
  const written = await db
    .insertInto("school_menus")
    .values(rows)
    .onConflict((oc) =>
      oc
        .columns(["school_id", "date"])
        .doUpdateSet((eb) => ({
          association_id: eb.ref("excluded.association_id"),
          starter: eb.ref("excluded.starter"),
          main: eb.ref("excluded.main"),
          side: eb.ref("excluded.side"),
          dairy: eb.ref("excluded.dairy"),
          dessert: eb.ref("excluded.dessert"),
          status: eb.ref("excluded.status"),
        }))
        // Même règle que `locked`, vérifiée au moment de l'écriture : un menu publié entre-temps reste publié.
        .where("school_menus.status", "=", "draft")
        .where("school_menus.association_id", "=", associationId),
    )
    .returning("date")
    .execute();
  return written.map((w) => w.date);
}

/** Texte d'un menu d'école : les plats renseignés, dans l'ordre du repas. */
export function menuText(m: {
  starter: string | null;
  main: string | null;
  side: string | null;
  dairy: string | null;
  dessert: string | null;
}): string {
  return [m.starter, m.main, m.side, m.dairy, m.dessert]
    .map((x) => x?.trim())
    .filter(Boolean)
    .join(", ");
}

export type SchoolMenuEntry = {
  memberId: string;
  name: string;
  date: string;
  text: string;
  note: string | null;
  edited: boolean;
};

/**
 * Menus publiés des écoles des enfants du foyer, pour les dates demandées et les jours de cantine de chaque enfant
 * (`member_schools.canteen_days`, 1 = lundi). La RLS ne renvoie que les menus publiés des écoles liées au foyer.
 */
export async function schoolMenusFor(
  kids: { id: string; name: string }[],
  dates: string[],
): Promise<SchoolMenuEntry[]> {
  if (!kids.length) return [];
  const { links, menus } = await withSession(async (db) => {
    const links = await db
      .selectFrom("member_schools")
      .select(["member_id", "school_id", "canteen_days"])
      .where(
        "member_id",
        "in",
        kids.map((k) => k.id),
      )
      .execute();
    if (!links.length || !dates.length) return { links, menus: [] };
    const menus = await db
      .selectFrom("school_menus")
      .select([
        "school_id",
        "date",
        "starter",
        "main",
        "side",
        "dairy",
        "dessert",
        "note",
        "edited_after_publish",
      ])
      .where("status", "=", "published")
      .where("school_id", "in", [...new Set(links.map((l) => l.school_id))])
      .where("date", "in", dates)
      .execute();
    return { links, menus };
  });
  if (!links.length) return [];
  const entries: SchoolMenuEntry[] = [];
  for (const link of links) {
    const kid = kids.find((k) => k.id === link.member_id);
    if (!kid) continue;
    for (const menu of menus) {
      if (menu.school_id !== link.school_id) continue;
      const day = dates.indexOf(menu.date) + 1;
      if (!link.canteen_days.includes(day)) continue;
      const text = menuText(menu);
      if (!text) continue;
      entries.push({
        memberId: kid.id,
        name: kid.name,
        date: menu.date,
        text,
        note: menu.note,
        edited: menu.edited_after_publish,
      });
    }
  }
  return entries;
}
