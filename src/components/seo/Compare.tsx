import { Photo } from "@/components/home/Photo";
import { SectionHead } from "@/components/seo/Shell";
import { Icon, type IconName } from "@/components/ui/Icon";
import { home } from "@/i18n/landing";

/** Blocs communs aux pages « Alternative à … ». */

const CELL = "border-2 border-[var(--ink)] p-2 align-top";

/** Un aplat par argument, texte encre ou blanc selon le ton (DESIGN.md, « un domaine, un aplat »). */
const WHY_TONES = ["tone-banane", "tone-green", "tone-peach", "tone-violet", "tone-pink", "tone-blue"];

const MARKS = {
  yes: { tone: "tone-green", sign: <Icon name="check" className="size-4" /> },
  no: { tone: "tone-pink", sign: <Icon name="close" className="size-4" /> },
  unknown: { tone: "tone-chip", sign: "?" },
} as const;

type Mark = keyof typeof MARKS;

export function CompareHeader({ title, lead, checked }: { title: string; lead: string; checked: string }) {
  return (
    <header className="grid items-center gap-6 min-[900px]:grid-cols-[3fr_2fr]">
      <div className="flex min-w-0 flex-col gap-4">
        <h1 className="t-1">{title}</h1>
        <p className="t-body max-w-[640px] text-lg">{lead}</p>
        <p className="t-small">{checked}</p>
      </div>
      <div aria-hidden="true" className="flex items-center justify-center">
        {["agneau", "pates", "curry"].map((dish, i) => (
          <Photo
            key={dish}
            name={dish}
            alt=""
            width={1000}
            height={1000}
            sizes="(max-width: 899px) 40vw, 190px"
            loading="eager"
            className={`block w-2/5 ${i === 1 ? "relative z-10 -mx-6" : ""}`}
          />
        ))}
      </div>
    </header>
  );
}

export function Reasons({
  title,
  items,
}: {
  title: string;
  items: readonly { icon: IconName; title: string; text: string }[];
}) {
  return (
    <section aria-labelledby="pourquoi" className="flex flex-col gap-3">
      <SectionHead id="pourquoi" title={title} />
      <ul className="grid gap-4 sm:grid-cols-2 min-[900px]:grid-cols-3">
        {items.map((r, i) => (
          <li key={r.title} className="card flex items-start gap-3 sm:flex-col">
            <span
              aria-hidden="true"
              className={`grid size-12 shrink-0 place-items-center border-2 border-line ${WHY_TONES[i]}`}
            >
              <Icon name={r.icon} className="size-6" />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="t-3">{r.title}</h3>
              <p className="t-body">{r.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** `head` : « Critère », Fin Prêt, l'autre. */
export function CompareTable({
  title,
  head,
  rows,
}: {
  title: string;
  head: readonly string[];
  rows: readonly {
    icon: IconName;
    label: string;
    cells: readonly [string, string];
    marks?: readonly [Mark, Mark];
  }[];
}) {
  return (
    <section aria-labelledby="comparatif" className="flex flex-col gap-3">
      <SectionHead id="comparatif" title={title} />
      {/* Trois colonnes à largeur fixe : lisibles sans défilement horizontal sur un téléphone de 375 px. */}
      <table className="t-small w-full table-fixed hyphens-auto break-words border-collapse bg-surface text-left">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={`t-ui ${CELL} ${i === 1 ? "tone-violet" : "tone-chip"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className={CELL}>
                <Icon name={row.icon} className="mb-1 size-5" />
                <span className="block">{row.label}</span>
              </th>
              {row.cells.map((cell, i) => {
                const mark = row.marks && MARKS[row.marks[i]!];
                return (
                  <td key={i} className={CELL}>
                    {mark && (
                      <span
                        aria-hidden="true"
                        className={`mono mb-1 grid size-6 place-items-center border-2 border-line font-bold ${mark.tone}`}
                      >
                        {mark.sign}
                      </span>
                    )}
                    {cell}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Deux écrans de l'application, ceux de l'accueil. */
export function CompareScreens({
  title,
  courses,
  session,
}: {
  title: string;
  courses: string;
  session: string;
}) {
  return (
    <section aria-labelledby="images" className="flex flex-col gap-3">
      <SectionHead id="images" title={title} />
      <div className="mx-auto grid w-full max-w-[640px] grid-cols-2 gap-4">
        {(
          [
            ["ecran-courses", 1818, home.sunday.shopping, courses],
            ["ecran-session", 1595, home.sunday.session, session],
          ] as const
        ).map(([name, height, alt, caption]) => (
          <figure key={name} className="flex flex-col gap-2">
            <div className="nb overflow-hidden">
              <Photo
                name={name}
                alt={alt}
                width={840}
                height={height}
                sizes="(max-width: 899px) 50vw, 310px"
                className="block h-80 min-[900px]:h-96 [&_img]:h-full [&_img]:w-full [&_img]:object-cover [&_img]:object-top"
              />
            </div>
            <figcaption className="t-small">{caption}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
