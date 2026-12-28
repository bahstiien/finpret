import sharp from "sharp";

/** Photo de plus de 5 Mo, comme en sortent les téléphones (bruit : presque incompressible). */
export const heavyPhoto = () =>
  sharp({
    create: {
      width: 4000,
      height: 3000,
      channels: 3,
      background: "#fff",
      noise: { type: "gaussian", mean: 128, sigma: 30 },
    },
  })
    .jpeg({ quality: 90 })
    .toBuffer();

/** Le même PDF alourdi d'un commentaire de `mb` Mo ; la fin du fichier (`startxref`) est répétée après. */
export function heavyPdf(pdf: Buffer, mb: number) {
  const end = pdf.subarray(pdf.lastIndexOf("startxref"));
  return Buffer.concat([pdf, Buffer.from(`%${"x".repeat(mb * 1024 * 1024)}\n`), end]);
}
