import { describe, expect, it } from "vitest";
import { drainQueue, type QueuedOp } from "@/lib/offline-queue";

const check = (id: string, checked = true): QueuedOp => ({ op: "check", id, checked });

describe("drainQueue", () => {
  it("retire les opérations refusées, sans bloquer les suivantes, et le dit une seule fois", async () => {
    let q = [check("a"), check("b"), check("c")];
    const sent: string[] = [];
    const { dropped } = await drainQueue(
      () => q,
      async (op) => {
        sent.push((op as { id: string }).id);
        return (op as { id: string }).id === "c" ? "sent" : "dropped";
      },
      (rest) => (q = rest),
    );
    expect(dropped).toBe(true);
    expect(sent).toEqual(["a", "b", "c"]);
    expect(q).toEqual([]);
  });

  it("garde en file l'opération qui échoue sur le réseau, et celles qui suivent", async () => {
    let q = [check("a"), check("b")];
    const { dropped } = await drainQueue(
      () => q,
      async () => "failed",
      (rest) => (q = rest),
    );
    expect(dropped).toBe(false);
    expect(q.map((o) => (o as { id: string }).id)).toEqual(["a", "b"]);
  });

  it("conserve les coches ajoutées pendant l'envoi", async () => {
    let q = [check("a")];
    const sent: string[] = [];
    await drainQueue(
      () => q,
      async (op) => {
        const { id } = op as { id: string };
        sent.push(id);
        // Une coche arrive pendant l'envoi de « a », puis le réseau coupe : elle doit rester en file.
        if (id !== "a") return "failed";
        q = [...q, check("late")];
        return "dropped";
      },
      (rest) => (q = rest),
    );
    expect(sent).toEqual(["a", "late"]);
    expect(q).toEqual([check("late")]);
  });
});
