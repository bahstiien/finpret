"use client";

import { fr } from "@/i18n/fr";
import { savePushSubscription } from "@/server/actions/push";

/** Abonnement de cet appareil aux notifications, pour les réglages et la carte des mots de l'école. */

const t = fr.settings.profile;

/** Clé publique VAPID (base64url) → tableau d'octets attendu par `pushManager.subscribe`. */
function vapidKey(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

/** Abonne cet appareil aux notifications push ; renvoie un message d'erreur, ou null si c'est fait. */
export async function subscribeDevice(): Promise<string | null> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return `${t.pushUnavailable} ${t.iosHint}`;
  }
  if (!publicKey) return t.pushNotConfigured;
  if ((await Notification.requestPermission()) !== "granted") return t.pushDenied;
  try {
    const registration = await navigator.serviceWorker.ready;
    const sub =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapidKey(publicKey),
      }));
    const res = await savePushSubscription(sub.toJSON(), navigator.userAgent);
    return res.ok ? null : res.error;
  } catch {
    return t.pushUnavailable;
  }
}
