/**
 * Action serveur qui n'a pas abouti faute de réseau ou de serveur (hors ligne, 502/504). Les autres erreurs doivent
 * continuer de remonter : redirections de Next et `NewVersionGuard` en dépendent.
 */
export function isNetworkError(e: unknown): boolean {
  const message = e instanceof Error ? e.message : "";
  // Chrome, Firefox, Safari, puis Next quand le proxy répond à la place de l'app.
  return /failed to fetch|networkerror|load failed|unexpected response was received/i.test(message);
}
