import { supabase } from "./supabaseClient";

const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;

function keyBytes(base64url) {
  const b64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

// "on" | "off" | "blocked" | "install" (iPhone, not on the Home Screen yet) | "unsupported" | "unconfigured"
export async function reminderStatus() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return /iPhone|iPad/.test(navigator.userAgent) ? "install" : "unsupported";
  }
  if (!publicKey) return "unconfigured";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

export async function enableReminders() {
  // Ask first: iOS only shows the prompt directly after a tap.
  if ((await Notification.requestPermission()) !== "granted") return reminderStatus();
  await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  const { error } = await supabase.from("push_subscriptions").upsert({ endpoint: sub.endpoint, data: sub.toJSON() });
  if (error) {
    await sub.unsubscribe();
    throw error;
  }
  return "on";
}

export async function disableReminders() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    if (error) throw error;
    await sub.unsubscribe();
  }
  return "off";
}
