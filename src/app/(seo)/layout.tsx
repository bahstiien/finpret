import type { ReactNode } from "react";
import { PhotoMorph } from "@/components/seo/PhotoMorph";
import { SeoFooter, SeoHeader } from "@/components/seo/Shell";

/** Pages publiques SEO (recettes, menus, hubs) : rendu serveur pur, sans le code de l'application connectée. */
export default function SeoLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PhotoMorph />
      <SeoHeader />
      {children}
      <SeoFooter />
    </>
  );
}
