import { AppNav } from "./AppNav";
import { OfflineBanner } from "./OfflineBanner";

/**
 * Cadre commun des pages connectées (/semaine et /settings) : barre latérale sombre fixe à partir de 900 px,
 * barre flottante en bas sur mobile, contenu qui se pose à chaque navigation (app/(app)/template.tsx).
 */
export function AppFrame({
  shoppingLeft,
  userName,
  top,
  children,
  overlay,
}: {
  shoppingLeft: number;
  /** Prénom (ou e-mail) affiché en bas de la barre latérale, au-dessus de « Se déconnecter ». */
  userName: string;
  /** Éléments persistants au-dessus du contenu (minuteurs). */
  top?: React.ReactNode;
  children: React.ReactNode;
  overlay?: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <div className="mx-auto grid min-h-dvh w-full max-w-6xl grid-cols-1 gap-4 px-4 pt-6 pb-24 max-[899px]:content-start min-[900px]:max-w-[1400px] min-[900px]:grid-cols-[17rem_minmax(0,1fr)] min-[900px]:gap-6 min-[900px]:p-4 print:block print:max-w-none print:p-0">
        <div className="contents print:hidden">
          <AppNav shoppingLeft={shoppingLeft} userName={userName} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 min-[900px]:px-2 min-[900px]:py-4 min-[900px]:pr-4">
          <OfflineBanner />
          {top && <div className="print:hidden">{top}</div>}
          <main className="flex flex-col gap-4">{children}</main>
        </div>
        {overlay}
      </div>
    </div>
  );
}
