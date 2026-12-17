import React, { useEffect, useRef, useState } from "react";
import { Bell, BellOff, Check, Moon, Snowflake, Lock } from "lucide-react";
import { T } from "./theme";
import Mascot from "./Mascot";
import { isMilestone, REQUIRED_KEYS } from "./game";
import { reminderStatus, enableReminders, disableReminders } from "./push";

const card = { background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: 16 };
const heading = { fontFamily: "Fraunces, serif", fontSize: 17, fontWeight: 600, margin: "0 0 12px", color: T.text };
const mono = { fontFamily: "IBM Plex Mono, monospace", fontSize: 13, color: T.muted };

function Bar({ value, max, color = T.amber }) {
  return (
    <div style={{ height: 8, borderRadius: 4, background: T.surfaceAlt, overflow: "hidden" }}>
      <div style={{ height: "100%", borderRadius: 4, background: color, width: `${Math.min(value / max, 1) * 100}%`, transition: "width 0.6s ease" }} />
    </div>
  );
}

export function WeekStrip({ week }) {
  const label = { logged: "complete", frozen: "freeze used", missed: "missed", today: "not complete yet", future: "upcoming" };
  return (
    <div style={{ display: "flex", justifyContent: "space-between" }}>
      {week.map((d) => {
        const day = new Date(d.key + "T00:00:00");
        const look = {
          logged: { background: T.amber, color: "#1A1300", border: `2px solid ${T.amber}` },
          frozen: { background: "rgba(156,196,228,0.15)", color: T.ice, border: `2px solid ${T.ice}` },
          today: { background: "transparent", color: T.amber, border: `2px dashed ${T.amber}` },
          missed: { background: T.surfaceAlt, color: T.muted, border: `2px solid ${T.surfaceAlt}` },
          future: { background: "transparent", color: T.muted, border: `2px solid ${T.surfaceAlt}` },
        }[d.state];
        return (
          <div key={d.key} role="img" aria-label={`${day.toLocaleDateString(undefined, { weekday: "long" })}: ${label[d.state]}`} style={{ textAlign: "center" }}>
            <div style={{ width: 34, height: 34, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", ...look }}>
              {d.state === "logged" ? <Check size={17} strokeWidth={3} /> : d.state === "frozen" ? <Snowflake size={16} /> : d.state === "today" ? <Moon size={15} /> : null}
            </div>
            <div style={{ fontSize: 12, marginTop: 5, color: d.state === "today" ? T.amber : T.muted }}>{day.toLocaleDateString(undefined, { weekday: "narrow" })}</div>
          </div>
        );
      })}
    </div>
  );
}

function ReminderCard() {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { reminderStatus().then(setStatus).catch(() => setStatus("unsupported")); }, []);

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try { setStatus(await fn()); }
    catch (e) { console.error("Reminder change failed:", e); setError("That didn't work. Check your connection and try again."); }
    setBusy(false);
  };

  const text = {
    on: "On for this device. You'll get a nudge between 9 and 10 PM if today isn't complete.",
    off: "Get a nudge between 9 and 10 PM, only on days you haven't completed.",
    blocked: "Notifications are blocked. Allow them for this app in your phone's settings, then reopen it.",
    install: "On iPhone, add this page to your Home Screen first (Share, then Add to Home Screen) and open it from there.",
    unsupported: "This browser can't receive notifications. Try Chrome or Safari.",
    unconfigured: "Reminders still need their keys. See step 4 in the README.",
  }[status];

  return (
    <section style={card}>
      <h2 style={{ ...heading, display: "flex", alignItems: "center", gap: 8 }}>
        {status === "on" ? <Bell size={16} color={T.amber} /> : <BellOff size={16} color={T.muted} />}Evening reminder
      </h2>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: T.muted }}>{text || "Checking…"}</p>
      {(status === "on" || status === "off") && (
        <button disabled={busy} onClick={() => run(status === "on" ? disableReminders : enableReminders)} style={{
          marginTop: 12, width: "100%", minHeight: 44, borderRadius: 10, cursor: "pointer", fontFamily: "Inter, sans-serif", fontWeight: 600, fontSize: 14,
          border: `1px solid ${status === "on" ? T.border : T.amber}`, background: status === "on" ? "transparent" : T.amber, color: status === "on" ? T.muted : "#1A1300",
        }}>{busy ? "Working…" : status === "on" ? "Turn off" : "Turn on reminders"}</button>
      )}
      {error && <div role="alert" style={{ color: T.rose, fontSize: 13, marginTop: 8 }}>{error}</div>}
    </section>
  );
}

export function Journey({ game, mood, remaining, minutesLeft, onLog }) {
  const { streak, level, xp, week, quests, badges } = game;
  const earned = badges.filter((b) => b.earned).length;
  const says = {
    happy: "All done for today. See you tomorrow!",
    worried: `${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m left today. ${remaining} to go!`,
    sad: "A fresh streak starts with today's log.",
    frozen: "Brr. Your freeze covered yesterday.",
    calm: `${remaining} of ${REQUIRED_KEYS.length} left to fill in today.`,
  }[mood];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
      <section style={{ ...card, borderColor: mood === "worried" ? T.amber : T.border }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 18 }}>
          <Mascot mood={mood} size={96} />
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.45 }}>{says}</p>
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
          <span style={{ fontFamily: "Fraunces, serif", fontSize: 52, fontWeight: 600, lineHeight: 1, color: T.amber }}>{streak.current}</span>
          <span style={{ fontSize: 16 }}>day streak</span>
          <span style={{ ...mono, marginLeft: "auto" }}>best {streak.longest}</span>
        </div>
        <div style={{ margin: "18px 0 14px" }}><WeekStrip week={week} /></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: streak.freezeAvailable ? T.ice : T.muted }}>
          <Snowflake size={15} />
          {streak.freezeAvailable ? "1 freeze ready. It covers one missed day this week." : "This week's freeze is used. You get a new one on Monday."}
        </div>
        {!streak.loggedToday && (
          <button onClick={onLog} style={{ marginTop: 14, width: "100%", minHeight: 46, borderRadius: 12, border: "none", background: T.amber, color: "#1A1300", fontFamily: "Fraunces, serif", fontWeight: 600, fontSize: 16, cursor: "pointer" }}>
            {remaining < REQUIRED_KEYS.length ? "Finish tonight's log" : "Log tonight"}
          </button>
        )}
      </section>

      <section style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={heading}>Level {level.level}</h2>
          <span style={mono}>{xp} XP</span>
        </div>
        <Bar value={level.into} max={level.needed} />
        <div style={{ fontSize: 13, color: T.muted, marginTop: 8 }}>{level.needed - level.into} XP to level {level.level + 1}</div>
      </section>

      <section style={card}>
        <h2 style={heading}>This week</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {quests.map((q) => (
            <div key={q.id}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, marginBottom: 6 }}>
                <span>{q.name}</span>
                <span style={{ ...mono, color: q.done ? T.sage : T.muted }}>{q.done ? "Done" : `${q.progress}/${q.goal}`}</span>
              </div>
              <Bar value={q.progress} max={q.goal} color={q.done ? T.sage : T.amber} />
            </div>
          ))}
        </div>
      </section>

      <ReminderCard />

      <section style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={heading}>Badges</h2>
          <span style={mono}>{earned}/{badges.length}</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(92px, 1fr))", gap: "18px 10px" }}>
          {badges.map((b) => (
            <div key={b.id} style={{ textAlign: "center" }}>
              <div style={{
                width: 52, height: 52, borderRadius: "50%", margin: "0 auto 8px", display: "flex", alignItems: "center", justifyContent: "center",
                background: b.earned ? T.amber : T.surfaceAlt, color: b.earned ? "#1A1300" : T.muted,
              }}>{b.earned ? <Moon size={24} fill="#1A1300" /> : <Lock size={17} />}</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: b.earned ? T.text : T.muted }}>{b.name}</div>
              <div style={{ fontSize: 12, color: T.muted, lineHeight: 1.35, marginTop: 2 }}>{b.hint}</div>
              {!b.earned && b.goal > 1 && <div style={{ ...mono, fontSize: 12, marginTop: 2 }}>{b.progress}/{b.goal}</div>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Screen({ label, onClose, button, children }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={label} style={{ position: "fixed", inset: 0, zIndex: 10, background: T.bg, overflowX: "hidden", overflowY: "auto", display: "flex", padding: 24 }}>
      <div style={{ margin: "auto", width: "100%", maxWidth: 360, textAlign: "center" }}>
        {children}
        <button ref={ref} onClick={onClose} style={{ marginTop: 28, width: "100%", minHeight: 50, borderRadius: 12, border: "none", background: T.amber, color: "#1A1300", fontFamily: "Fraunces, serif", fontWeight: 600, fontSize: 16, cursor: "pointer" }}>{button}</button>
      </div>
    </div>
  );
}

const title = { fontFamily: "Fraunces, serif", fontSize: 28, fontWeight: 600, margin: "20px 0 8px" };
const body = { margin: "0 0 26px", fontSize: 16, lineHeight: 1.5, color: T.muted };

function StarBurst({ count }) {
  const colors = [T.amber, T.text, T.sage, T.ice, T.rose];
  return (
    <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%" }}>
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.2;
        const far = 120 + (i % 4) * 32;
        return <span key={i} className="burst" style={{
          "--x": `${Math.cos(angle) * far}px`, "--y": `${Math.sin(angle) * far}px`, "--r": `${120 + i * 47}deg`,
          width: 10 + (i % 3) * 5, height: 10 + (i % 3) * 5, background: colors[i % 5], animationDelay: `${0.35 + (i % 4) * 0.06}s`,
        }} />;
      })}
    </div>
  );
}

export function Celebration({ result, week, onClose }) {
  const milestone = result.streakGrew && isMilestone(result.streak);
  return (
    <Screen label={result.streakGrew ? "Day complete" : "Entry saved"} onClose={onClose} button="Continue">
      <div style={{ position: "relative", height: 170, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <StarBurst count={milestone ? 36 : 14} />
        {milestone && <div className="halo" />}
        <div className="moonrise"><Mascot mood="happy" size={milestone ? 170 : 140} /></div>
      </div>
      {result.streakGrew && <div className="pop" style={{ fontFamily: "Fraunces, serif", fontWeight: 600, fontSize: milestone ? 92 : 68, lineHeight: 1, color: T.amber, marginTop: 14 }}>{result.streak}</div>}
      <h2 style={{ ...title, marginTop: 6 }}>{!result.streakGrew ? "Entry saved" : milestone ? "day milestone!" : "day streak"}</h2>
      {result.xpGained > 0 && <p style={{ ...body, color: T.amber }}>+{result.xpGained} XP</p>}
      <WeekStrip week={week} />
      {result.levelUp && <div style={{ ...card, marginTop: 22, fontSize: 15 }}>You reached <strong style={{ color: T.amber }}>level {result.levelUp}</strong></div>}
      {result.newBadges.length > 0 && (
        <div style={{ ...card, marginTop: 14, fontSize: 15 }}>
          New {result.newBadges.length === 1 ? "badge" : "badges"}: <strong style={{ color: T.amber }}>{result.newBadges.map((b) => b.name).join(", ")}</strong>
        </div>
      )}
    </Screen>
  );
}

// Shown once when you open the app after missing a day.
export function MissedScreen({ kind, streak, week, onClose }) {
  const frozen = kind === "frozen";
  return (
    <Screen label={frozen ? "Streak freeze used" : "Streak ended"} onClose={onClose} button={frozen ? "Keep it going" : "Start again tonight"}>
      <Mascot mood={frozen ? "frozen" : "sad"} size={160} />
      <h2 style={title}>{frozen ? "Your freeze saved the day" : `Your ${streak.lost.length}-day streak ended`}</h2>
      <p style={body}>{frozen
        ? `Yesterday wasn't completed, so a freeze covered it. Your streak is still ${streak.current}.`
        : `Your best is still ${streak.longest}. XP, levels and badges are all safe.`}</p>
      <WeekStrip week={week} />
    </Screen>
  );
}
