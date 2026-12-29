import type { ComponentProps } from "react";

/**
 * Photo de `public/accueil`, déjà déclinée en 400, 500 et 800 px (AVIF, sinon WebP). Pas de `next/image` ici : dans
 * Next 15, un visiteur qui part pendant la première préparation d'une photo la bloque pour tous jusqu'au redémarrage.
 */
export function Photo({ name, alt, className, sizes, ...img }: ComponentProps<"img"> & { name: string; alt: string }) {
  const srcSet = [400, 500, 800].map((w) => `/accueil/${name}-${w}.avif ${w}w`).join(", ");
  return (
    <picture className={className}>
      <source type="image/avif" srcSet={srcSet} sizes={sizes} />
      <img src={`/accueil/${name}.webp`} alt={alt} loading="lazy" decoding="async" {...img} />
    </picture>
  );
}
