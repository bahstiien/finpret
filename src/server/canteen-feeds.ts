import "server-only";
import { sql } from "kysely";
import { todayIn } from "@/lib/dates";
import { canteenSchema } from "@/lib/settings";
import { menusFromUrl } from "@/server/canteen-import";
import { notifyCanteenPublished } from "@/server/canteen-notify";
import { withAdmin } from "@/server/db";
import { storeSchoolMenus } from "@/server/school-canteen";

/**
 * Liens de menus suivis (§13) : relus une fois par semaine, le dimanche soir, depuis le planificateur.
 * Foyer : menus ajoutés validés d'office, sans écraser une saisie à la main. Association : menus publiés d'office
 * (un menu déjà publié reste tel quel), puis notification des familles comme à la publication.
 */

/** Le passage du planificateur (toutes les 15 min) qui relit les liens : dimanche, 18 h 00 à 18 h 14 UTC. */
export function isFeedSlot(now: Date): boolean {
  // shortcut: pas d'état par lien ; un passage manqué attend la semaine suivante (rejouable avec ?at=).
  return now.getUTCDay() === 0 && now.getUTCHours() === 18 && now.getUTCMinutes() < 15;
}

export async function refreshCanteenFeeds(
  baseUrl: string,
  now: Date,
): Promise<{ links: number; menus: number; failed: number }> {
  const summary = { links: 0, menus: 0, failed: 0 };
  if (!isFeedSlot(now)) return summary;
  const today = todayIn("Europe/Paris", now);

  // Foyers : enfants suivis qui ont un lien.
  const households = await withAdmin((db) =>
    db
      .selectFrom("household_settings")
      .select(["household_id", "canteen"])
      .where(sql<boolean>`jsonb_array_length(coalesce(canteen->'follow', '[]'::jsonb)) > 0`)
      .execute(),
  );
  for (const h of households) {
    const settings = canteenSchema.safeParse(h.canteen);
    if (!settings.success) continue;
    for (const memberId of settings.data.follow) {
      const url = settings.data.urls[memberId];
      if (!url) continue;
      summary.links++;
      const res = await menusFromUrl(url, today);
      if (!res.ok) {
        summary.failed++;
        continue;
      }
      summary.menus += await withAdmin(async (db) => {
        // L'enfant appartient bien au foyer qui suit le lien.
        const kid = await db
          .selectFrom("members")
          .select("id")
          .where("id", "=", memberId)
          .where("household_id", "=", h.household_id)
          .where("kind", "=", "child")
          .executeTakeFirst();
        if (!kid) return 0;
        const rows = await db
          .insertInto("canteen_menus")
          .values(
            res.menus.map((m) => ({
              member_id: memberId,
              date: m.date,
              text: m.text.slice(0, 300),
              source: "url" as const,
              validated: true,
            })),
          )
          .onConflict((oc) =>
            oc
              .columns(["member_id", "date"])
              .doUpdateSet((eb) => ({ text: eb.ref("excluded.text"), source: "url", validated: true }))
              .where("canteen_menus.source", "<>", "manual"),
          )
          .returning("id")
          .execute();
        return rows.length;
      });
    }
  }

  // Associations : écoles dont le lien est suivi (association validée).
  const schools = await withAdmin((db) =>
    db
      .selectFrom("association_schools as s")
      .innerJoin("associations as a", "a.id", "s.association_id")
      .select(["s.association_id", "s.school_id", "s.menu_url"])
      .where("s.menu_url", "is not", null)
      .where("a.status", "=", "approved")
      .execute(),
  );
  for (const s of schools) {
    summary.links++;
    const res = await menusFromUrl(s.menu_url!, today);
    if (!res.ok) {
      summary.failed++;
      continue;
    }
    const upcoming = res.menus.filter((m) => m.date >= today);
    const dates = await withAdmin((db) =>
      storeSchoolMenus(db, s.school_id, s.association_id, upcoming, "published"),
    );
    summary.menus += dates.length;
    if (dates.length) await notifyCanteenPublished(s.school_id, dates, baseUrl);
  }
  return summary;
}
