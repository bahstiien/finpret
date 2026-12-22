import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

/** Ligne de l'accueil des réglages : libellé, explication et chevron. */
export function SettingsRow({
  href,
  label,
  hint,
  icon,
}: {
  href: string;
  label: string;
  hint: string;
  icon?: "passport";
}) {
  return (
    <li className="border-line not-last:border-b-[length:var(--bw)]">
      <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-chip">
        {icon && <Icon name={icon} className="size-5 shrink-0" />}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="t-ui font-bold">{label}</span>
          <span className="text-sm text-muted">{hint}</span>
        </span>
        <Icon name="chevronRight" className="size-5 shrink-0" />
      </Link>
    </li>
  );
}
