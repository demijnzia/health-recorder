// Called once a day by Vercel Cron (see vercel.json). Sends a push only if today isn't complete.
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { computeStreak } from "../src/game.js";

export function reminderText({ current, freezeAvailable }) {
  if (!current) return { title: "Nightly Ledger", body: "Today's log isn't finished. Complete it to start a new streak.", icon: "/moon-calm.png" };
  return {
    title: freezeAvailable ? `Keep your ${current}-day streak` : `Your ${current}-day streak ends at midnight`,
    icon: "/moon-worried.png",
    body: freezeAvailable
      ? "Today's log isn't finished. Miss it and this week's freeze gets used."
      : "Finish today's log to save it. This week's freeze is already used.",
  };
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "unauthorized" });
  }

  try {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: process.env.REMINDER_TIMEZONE || "Asia/Taipei",
      year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());

    const db = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
      auth: { persistSession: false },
    });

    // Only the dates and completion flags: the reminder never reads health values.
    const entries = await db.from("entries").select("date, logged:data->logged, rule:data->rule, complete:data->complete");
    if (entries.error) throw entries.error;
    const streak = computeStreak(Object.fromEntries(entries.data.map(({ date, ...flags }) => [date, flags])), today);
    if (streak.loggedToday) return res.status(200).json({ sent: 0, reason: "already complete" });

    const subs = await db.from("push_subscriptions").select("endpoint, data");
    if (subs.error) throw subs.error;

    webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VITE_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    const payload = JSON.stringify(reminderText(streak));
    let sent = 0, failed = 0;
    for (const sub of subs.data) {
      try {
        await webpush.sendNotification(sub.data, payload, { TTL: 3 * 60 * 60, urgency: "high" });
        sent++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) {
          await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint); // phone unsubscribed
        } else {
          failed++;
          console.error("Push failed:", e.statusCode, e.body || e.message);
        }
      }
    }
    return res.status(failed ? 502 : 200).json({ sent, failed });
  } catch (e) {
    console.error("Reminder failed:", e);
    return res.status(500).json({ error: "reminder failed" });
  }
}
