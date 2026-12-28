/** Taille maximale d'un menu envoyé, PDF ou photo. `bodySizeLimit` (next.config.ts) doit rester au-dessus. */
export const MAX_MENU_BYTES = 5 * 1024 * 1024;

/** Plus grand côté lu par le modèle de langage : au-delà, il réduirait l'image lui-même. */
const MAX_SIDE = 2576;

/**
 * Dans le navigateur, avant l'envoi : une photo de téléphone est réduite, ce qui retire aussi son lieu de prise de vue.
 * null si le fichier reste trop lourd (l'envoyer ferait planter la page).
 */
export async function fitMenuFile(file: File): Promise<File | null> {
  const ready = file.type.startsWith("image/") ? await shrink(file) : file;
  return ready.size > MAX_MENU_BYTES ? null : ready;
}

async function shrink(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    // <img> plutôt que createImageBitmap : tous les navigateurs y appliquent l'orientation de la photo.
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d")!;
    // Le JPEG n'a pas de transparence : sans fond blanc, elle deviendrait noire.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    return blob ? new File([blob], "menu.jpg", { type: "image/jpeg" }) : file;
  } catch {
    // Image illisible par ce navigateur : le serveur donnera la raison.
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}
