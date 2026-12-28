import { describe, expect, it } from "vitest";
import {
  expandRepeat,
  groupItems,
  hintOf,
  isSensitive,
  mergeChildren,
  picnicKeys,
  reminderText,
  resolveDate,
  type ItemKind,
  type SchoolItem,
  type Weekday,
} from "./school-notes";

const TODAY = "2026-12-28";
const written = (
  day: number | null,
  month: number | null,
  weekday: Weekday | null = null,
  year: number | null = null,
) => ({
  day,
  month,
  year,
  weekday,
});

describe("resolveDate (§3.2)", () => {
  it("cherche l'année qui suit quand elle n'est pas écrite", () => {
    expect(resolveDate(written(8, 1), TODAY)).toMatchObject({
      iso: "2027-01-08",
      doubt: null,
      said: "8 janvier",
    });
  });

  it("signale un jour de semaine qui ne va pas avec la date, avec les deux choix", () => {
    expect(resolveDate(written(13, 1, "mardi"), TODAY)).toEqual({
      iso: "2027-01-13",
      doubt: "weekday",
      said: "mardi 13 janvier",
      options: ["2027-01-12", "2027-01-13"],
    });
  });

  it("garde la date passée de moins de 7 jours, et s'inquiète d'une date très lointaine", () => {
    expect(resolveDate(written(22, 12), TODAY)).toMatchObject({ iso: "2026-12-22", doubt: "past" });
    expect(resolveDate(written(1, 12), TODAY)).toMatchObject({ iso: "2027-12-01", doubt: "far" });
  });

  it("ne devine rien sans date complète ou avec une date impossible", () => {
    expect(resolveDate(written(null, null, "jeudi"), TODAY)).toMatchObject({
      iso: null,
      doubt: "missing",
      said: "jeudi",
    });
    expect(resolveDate(written(31, 2), TODAY)).toMatchObject({ iso: null, doubt: "missing" });
    expect(resolveDate(written(31, 2, null, 2027), TODAY)).toMatchObject({ iso: null, doubt: "missing" });
  });

  it("accepte le 29 février d'une année bissextile", () => {
    expect(resolveDate(written(29, 2, "mardi", 2028), "2027-12-01")).toMatchObject({
      iso: "2028-02-29",
      doubt: null,
    });
  });
});

describe("expandRepeat (§3.3)", () => {
  it("donne les 12 mardis du 12 janvier au 30 mars, bornes comprises, heure d'été passée", () => {
    const dates = expandRepeat("mardi", "2027-01-12", "2027-03-30", TODAY);
    expect(dates).toHaveLength(12);
    expect(dates[0]).toBe("2027-01-12");
    expect(dates.at(-1)).toBe("2027-03-30");
  });

  it("retire les dates passées, donne rien si la fin précède le début, et s'arrête à 60", () => {
    expect(expandRepeat("mardi", "2026-12-01", "2027-01-05", TODAY)).toEqual(["2026-12-29", "2027-01-05"]);
    expect(expandRepeat("mardi", "2027-01-12", "2027-01-05", TODAY)).toEqual([]);
    expect(expandRepeat("lundi", "2027-01-04", "2029-01-01", TODAY)).toHaveLength(60);
  });
});

describe("isSensitive (§7.3)", () => {
  it.each([
    "carnet de vaccination",
    "Allergie aux noix",
    "signer le PAI",
    "traitement contre les poux",
    "Garde alternée : adresse",
    "rappeler au 06 12 34 56 78",
    "formulaire sur https://ecole.example/inscription",
    "virer sur FR76 3000 6000 0112 3456 7890 189",
  ])("écarte « %s »", (label) => expect(isSensitive(label)).toBe(true));

  it.each(["maillot", "5 € pour la piscine", "goûter", "paiement de la garderie", "Fiche de rentrée"])(
    "garde « %s »",
    (label) => expect(isSensitive(label)).toBe(false),
  );
});

const children = [
  { id: "leo", name: "Léo" },
  { id: "emma", name: "Emma" },
];
const line = (memberId: string, kind: ItemKind, label: string, time: string | null = null) => ({
  memberId,
  kind,
  label,
  time,
  doneAt: null as string | null,
});

describe("reminderText (§4)", () => {
  it("écrit les exemples de la spec", () => {
    const things = [
      line("leo", "bring", "maillot"),
      line("leo", "bring", "bonnet"),
      line("leo", "bring", "serviette"),
    ];
    expect(reminderText(things, children)).toBe("Léo : maillot, bonnet, serviette.");
    expect(
      reminderText(
        [line("leo", "pay", "5 € pour la piscine"), line("leo", "sign", "autorisation piscine")],
        children,
      ),
    ).toBe("Léo : autorisation piscine à rendre ; 5 € pour la piscine à payer.");
    expect(
      reminderText([line("emma", "bring", "pique-nique"), line("leo", "bring", "pique-nique")], children),
    ).toBe("Léo et Emma : pique-nique.");
    expect(reminderText([line("emma", "date", "réunion de parents", "18:00")], children)).toBe(
      "Emma : réunion de parents à 18 h.",
    );
  });

  it("fait une phrase par enfant, dans l'ordre du foyer", () => {
    expect(reminderText([line("emma", "bring", "gourde"), line("leo", "bring", "cahier")], children)).toBe(
      "Léo : cahier. Emma : gourde.",
    );
  });

  it("coupe après un élément entier au-delà de 240 caractères", () => {
    const long = Array.from({ length: 6 }, (_, i) =>
      line("leo", "bring", `objet numéro ${i} ${"x".repeat(40)}`),
    );
    const text = reminderText(long, children)!;
    expect(text.length).toBeLessThanOrEqual(240);
    expect(text).toMatch(/x\. Et 3 autres choses dans l'app\.$/);
  });

  it("ne dit rien quand il n'y a rien, ou que tout est coché", () => {
    expect(reminderText([], children)).toBeNull();
    expect(
      reminderText([{ ...line("leo", "bring", "maillot"), doneAt: "2027-01-07T10:00:00Z" }], children),
    ).toBeNull();
    expect(reminderText([line("parti", "bring", "maillot")], children)).toBeNull();
  });
});

let n = 0;
const item = (patch: Partial<SchoolItem>): SchoolItem => ({
  id: `i${(n += 1)}`,
  paperId: "p1",
  memberId: "leo",
  kind: "bring",
  label: "maillot",
  date: "2027-01-12",
  time: null,
  doneAt: null,
  ...patch,
});
const ids = ["leo", "emma"];

describe("groupItems (§2.8)", () => {
  it("réunit deux enfants sur une ligne", () => {
    const { upcoming } = groupItems([item({ id: "a", memberId: "emma" }), item({ id: "b" })], TODAY, ids);
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0]).toMatchObject({ ids: ["b", "a"], memberIds: ["leo", "emma"], repeat: null });
  });

  it("montre une répétition à sa prochaine date, puis la suivante quand elle est cochée", () => {
    const list = [
      item({ id: "a", date: "2027-01-05" }),
      item({ id: "b" }),
      item({ id: "c", date: "2027-01-19" }),
    ];
    const first = groupItems(list, TODAY, ids);
    expect(first.upcoming.map((r) => r.date)).toEqual(["2027-01-05"]);
    expect(first.upcoming[0]!.repeat).toEqual({ until: "2027-01-19", ids: ["a", "b", "c"] });

    list[0]!.doneAt = "2026-12-28T10:00:00Z";
    const next = groupItems(list, TODAY, ids);
    expect(next.upcoming.map((r) => r.date)).toEqual(["2027-01-12"]);
    expect(next.upcoming[0]!.repeat?.ids).toEqual(["b", "c"]);
    expect(next.past.map((r) => r.date)).toEqual(["2027-01-05"]);
  });

  it("garde en tête ce qui devait être payé, et range les objets passés", () => {
    const { upcoming, past } = groupItems(
      [
        item({ label: "gourde", date: "2026-12-21" }),
        item({ kind: "pay", label: "5 €", date: "2026-12-21" }),
        item({ label: "cahier" }),
      ],
      TODAY,
      ids,
    );
    expect(upcoming.map((r) => [r.label, r.late])).toEqual([
      ["5 €", true],
      ["cahier", false],
    ]);
    expect(past.map((r) => r.label)).toEqual(["gourde"]);
  });

  it("classe par date, enfant, puis rendre, payer, apporter", () => {
    const { upcoming } = groupItems(
      [
        item({ label: "maillot" }),
        item({ kind: "pay", label: "5 €" }),
        item({ kind: "sign", label: "mot" }),
        item({ memberId: "emma", label: "gourde", date: "2027-01-08" }),
      ],
      TODAY,
      ids,
    );
    expect(upcoming.map((r) => r.label)).toEqual(["gourde", "mot", "5 €", "maillot"]);
  });
});

describe("hintOf (§6)", () => {
  const hint = (kind: ItemKind, label: string, time: string | null = null) => hintOf({ kind, label, time });

  it("reconnaît un pique-nique avec ou sans accent ni tiret, jamais à payer ni à rendre", () => {
    for (const text of [
      "Pique-nique",
      "PIQUENIQUE au parc",
      "pique nique",
      "panier-repas",
      "Panier repas froid",
    ])
      expect([text, hint("bring", text), hint("date", text)]).toEqual([text, "picnic", "picnic"]);
    expect(hint("pay", "5 € pour le pique-nique")).toBeNull();
    expect(hint("sign", "autorisation pique-nique")).toBeNull();
    // Le midi seulement : le pique-nique de la fête de l'école ne cache pas la cantine.
    expect(hint("date", "pique-nique au parc", "11:30")).toBe("picnic");
    expect(hint("date", "pique-nique de la fête", "15:00")).toBeNull();
    expect(hint("date", "pique-nique de la fête", "18:30")).toBe("evening");
  });

  it("reconnaît un gâteau à apporter seulement", () => {
    for (const text of ["un gâteau", "Gateaux", "cake salé", "des crêpes", "goûter à partager"])
      expect([text, hint("bring", text)]).toEqual([text, "cake"]);
    expect(hint("pay", "gâteau")).toBeNull();
    expect(hint("date", "vente de gâteaux")).toBeNull();
  });

  it("reconnaît un soir de réunion entre 17 h et 21 h", () => {
    expect(hint("date", "réunion", "17:00")).toBe("evening");
    expect(hint("date", "réunion", "21:00")).toBe("evening");
    expect(hint("date", "réunion", "16:30")).toBeNull();
    expect(hint("date", "réunion", "21:01")).toBeNull();
    expect(hint("date", "réunion")).toBeNull();
  });

  it("liste les enfants et jours sans cantine, coché ou non", () => {
    const items = [
      item({ label: "pique-nique", date: "2027-01-12" }),
      item({ memberId: "emma", label: "pique-nique", date: "2027-01-12", doneAt: "2027-01-11" }),
      item({ label: "maillot", date: "2027-01-13" }),
    ];
    expect([...picnicKeys(items)]).toEqual(["leo:2027-01-12", "emma:2027-01-12"]);
  });

  it("dit qu'une ligne réunie est dans les courses si l'un des enfants l'est", () => {
    const [row] = mergeChildren([item({}), item({ memberId: "emma", inShopping: true })], TODAY, ids);
    expect(row).toMatchObject({ memberIds: ["leo", "emma"], inShopping: true });
  });
});
