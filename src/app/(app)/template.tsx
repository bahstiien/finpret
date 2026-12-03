/** Remonté à chaque navigation entre onglets : le contenu se pose (.page-enter) au lieu d'apparaître d'un coup. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter flex flex-col gap-4">{children}</div>;
}
