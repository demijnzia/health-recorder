import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Moon, Droplets, Footprints, TrendingUp, Beef, Salad, BookOpen,
  Scale, Smile, Sparkles, CheckCircle2, Clock, ChevronLeft, ChevronRight,
  Angry, Frown, Meh, Laugh, Check, X, Activity, CircleDot, StickyNote,
} from "lucide-react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
} from "recharts";
import { supabase } from "./supabaseClient";
import { T } from "./theme";
import { dateKey, TARGETS, FIELD_KEYS, summarize, diffSummary,
  RULE, REQUIRED_KEYS, unanswered, answeredCount, moodFor, addDays,
} from "./game";
import { Journey, Celebration, MissedScreen } from "./Journey";
import Mascot from "./Mascot";

// Parses flexible sleep-duration input: "6h2m", "6h", "45m", "6:02", or plain "6.5"
function parseSleepDuration(input) {
  if (!input) return null;
  const s = input.trim().toLowerCase();

  let m = s.match(/^(\d{1,2}):(\d{1,2})$/);
  if (m) return parseInt(m[1], 10) + parseInt(m[2], 10) / 60;

  m = s.match(/^(?:(\d+(?:\.\d+)?)\s*h(?:ours?)?)?\s*(?:(\d+)\s*m(?:in(?:s)?)?)?$/);
  if (m && (m[1] || m[2])) {
    const h = m[1] ? parseFloat(m[1]) : 0;
    const min = m[2] ? parseInt(m[2], 10) : 0;
    return h + min / 60;
  }

  const num = parseFloat(s);
  return isNaN(num) ? null : num;
}

function decimalToHM(dec) {
  if (dec === "" || dec === undefined || dec === null || isNaN(Number(dec))) return "";
  const total = Number(dec);
  const h = Math.floor(total);
  const min = Math.round((total - h) * 60);
  return min > 0 ? `${h}h${min}m` : `${h}h`;
}
function prettyDate(key) {
  const d = new Date(key + "T00:00:00");
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
function lastNDates(n) {
  const out = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    out.push(dateKey(d));
  }
  return out;
}

// Builds a GitHub-style grid of weeks (Sun -> Sat columns of 7 rows),
// scoring each day by how many of the 13 fields were logged.
function buildHeatmapWeeks(entries, weeksBack = 14) {
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - (weeksBack * 7 - 1));
  start.setDate(start.getDate() - start.getDay()); // rewind to Sunday

  const days = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const key = dateKey(cursor);
    const entry = entries[key];
    const future = cursor > end;
    const score = future ? null : (entry ? answeredCount(entry) : 0);
    days.push({ key, score, future, dow: cursor.getDay() });
    cursor.setDate(cursor.getDate() + 1);
  }
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return weeks;
}

const EMPTY_FORM = {
  bedtime: "", sleepHours: "", sleepRaw: "", waterMl: "", steps: "", stairs: "",
  proteinG: "", readingHours: "", weight: "", mood: null, poopCount: "", notes: "",
  showered: null, toothbrush: null, veggies: null, exercise: [],
};

const EXERCISE_OPTIONS = [
  { key: "jogging", label: "Jogging" },
  { key: "biking", label: "Biking" },
  { key: "swimming", label: "Swimming" },
  { key: "rest", label: "Rest day" },
];

const FIELD_NAMES = {
  bedtime: "bedtime", sleepHours: "hours slept", waterMl: "water", steps: "steps", stairs: "stairs", proteinG: "protein",
  readingHours: "reading", weight: "weight", mood: "mood", showered: "shower", toothbrush: "teeth", veggies: "veggies",
  exercise: "exercise", poopCount: "poop count", notes: "notes",
};

function hydrateForm(entry) {
  if (!entry) return EMPTY_FORM;
  const merged = { ...EMPTY_FORM, ...entry };
  if (!merged.sleepRaw && merged.sleepHours !== "") {
    merged.sleepRaw = decimalToHM(merged.sleepHours);
  }
  return merged;
}

/* ---------- small UI atoms ---------- */
function Field({ label, icon, unit, value, onChange, type = "number", placeholder, target }) {
  const hasValue = value !== "" && value !== undefined && value !== null;
  const hit = target && hasValue ? target.check(value) : null;
  const borderColor = hit === true ? T.sage : hit === false ? T.rose : T.border;
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 130 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.muted, letterSpacing: "0.04em", textTransform: "uppercase", fontFamily: "Inter, sans-serif" }}>
        {icon}{label}
        {target && (
          <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 3, fontSize: 10, color: hit === true ? T.sage : hit === false ? T.rose : T.muted, textTransform: "none", letterSpacing: 0 }}>
            {hit === true ? <Check size={11} /> : hit === false ? <X size={11} /> : null}
            {target.label}
          </span>
        )}
      </span>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <input
          type={type}
          inputMode={type === "number" ? "decimal" : undefined}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          style={{
            width: "100%", background: T.surfaceAlt, border: `1px solid ${borderColor}`,
            borderRadius: 10, padding: "10px 12px", color: T.text, fontSize: 16,
            fontFamily: "IBM Plex Mono, monospace", outline: "none",
          }}
          onFocus={(e) => (e.target.style.borderColor = T.amber)}
          onBlur={(e) => (e.target.style.borderColor = borderColor)}
        />
        {unit && <span style={{ fontSize: 12, color: T.muted, fontFamily: "Inter, sans-serif" }}>{unit}</span>}
      </div>
    </label>
  );
}

// Yes / No, so that "no" is an answer and not just an untouched switch
function Toggle({ label, icon, checked, onChange }) {
  const answered = typeof checked === "boolean";
  return (
    <div role="group" aria-label={label} style={{
      display: "flex", alignItems: "center", gap: 10, flex: "1 1 100%", padding: "8px 8px 8px 14px", borderRadius: 10,
      border: `1px solid ${checked ? T.sage : T.border}`, background: T.surfaceAlt,
      color: answered ? T.text : T.muted, fontSize: 14, fontWeight: 500,
    }}>
      {icon}
      <span style={{ flex: 1 }}>{label}</span>
      {[[true, "Yes"], [false, "No"]].map(([value, text]) => {
        const active = checked === value;
        return (
          <button key={text} aria-pressed={active} onClick={() => onChange(active ? null : value)} style={{
            minWidth: 54, minHeight: 40, borderRadius: 8, cursor: "pointer", fontFamily: "Inter, sans-serif", fontSize: 14, fontWeight: 600,
            border: `1px solid ${active ? (value ? T.sage : T.muted) : T.border}`,
            background: active ? (value ? "rgba(143,174,150,0.2)" : "rgba(139,144,172,0.2)") : "transparent",
            color: active ? (value ? T.sage : T.text) : T.muted,
          }}>{text}</button>
        );
      })}
    </div>
  );
}

function MultiToggleGroup({ label, icon, options, selected, onChange }) {
  const toggleOption = (key) => {
    // "Rest day" and the activities rule each other out
    const next = selected.includes(key) ? selected.filter((k) => k !== key)
      : key === "rest" ? ["rest"] : [...selected.filter((k) => k !== "rest"), key];
    onChange(next);
  };
  return (
    <div style={{ flex: 1, minWidth: "100%" }}>
      <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.muted, letterSpacing: "0.04em", textTransform: "uppercase", fontFamily: "Inter, sans-serif", marginBottom: 8 }}>
        {icon}{label}
        <span style={{ marginLeft: "auto", fontSize: 10, color: T.muted, textTransform: "none", letterSpacing: 0 }}>select any</span>
      </span>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {options.map((opt) => {
          const active = selected.includes(opt.key);
          return (
            <button
              key={opt.key}
              onClick={() => toggleOption(opt.key)}
              style={{
                flex: "1 1 100px", padding: "12px 10px", borderRadius: 10, cursor: "pointer",
                border: `1px solid ${active ? T.sage : T.border}`,
                background: active ? "rgba(143,174,150,0.12)" : T.surfaceAlt,
                color: active ? T.sage : T.muted, transition: "all 0.15s ease",
                fontFamily: "Inter, sans-serif", fontSize: 14, fontWeight: 500,
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              }}
            >
              {opt.label}
              <CheckCircle2 size={16} style={{ opacity: active ? 1 : 0.25 }} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SectionLabel({ children }) {
  return (
    <div style={{
      fontFamily: "Fraunces, serif", fontSize: 13, letterSpacing: "0.14em",
      textTransform: "uppercase", color: T.amber, marginBottom: 10, marginTop: 22,
      display: "flex", alignItems: "center", gap: 10,
    }}>
      <span>{children}</span>
      <span style={{ flex: 1, height: 1, background: T.border }} />
    </div>
  );
}

/* ---------- moon streak signature ---------- */
function MoonStreak({ streak, mood }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <Mascot mood={mood} size={50} />
      <div>
        <div style={{ fontFamily: "Fraunces, serif", fontSize: 20, color: T.text, lineHeight: 1 }}>{streak}</div>
        <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", fontFamily: "Inter, sans-serif" }}>day streak</div>
      </div>
    </div>
  );
}

/* ---------- sparkline card for trends ---------- */
function Sparkline({ title, unit, data, color, icon }) {
  const values = data.map((d) => d.v).filter((v) => v !== null && v !== undefined);
  const avg = values.length ? (values.reduce((a, b) => a + b, 0) / values.length) : null;
  return (
    <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, color: T.text, fontFamily: "Inter, sans-serif", fontSize: 13, fontWeight: 500 }}>
          {icon}{title}
        </span>
        <span style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 13, color: T.muted }}>
          {avg !== null ? `avg ${avg.toFixed(1)}${unit || ""}` : "—"}
        </span>
      </div>
      <div style={{ height: 60 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
            <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} connectNulls />
            <Tooltip
              contentStyle={{ background: T.surfaceAlt, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 12 }}
              labelStyle={{ color: T.muted }}
              itemStyle={{ color: T.text }}
              formatter={(v) => [`${v}${unit || ""}`, ""]}
              labelFormatter={(l) => prettyDate(l)}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function WeeklyDots({ title, icon, data, color }) {
  const doneCount = data.filter((d) => d.v).length;
  return (
    <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, color: T.text, fontFamily: "Inter, sans-serif", fontSize: 13, fontWeight: 500 }}>
          {icon}{title}
        </span>
        <span style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 13, color: T.muted }}>{doneCount}/{data.length}</span>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        {data.map((d, i) => (
          <div key={i} title={prettyDate(d.k)} style={{
            flex: 1, height: 28, borderRadius: 6,
            background: d.v ? color : T.surfaceAlt,
            border: `1px solid ${d.v ? color : T.border}`,
            opacity: d.v ? 1 : 0.5,
          }} />
        ))}
      </div>
    </div>
  );
}

function heatColor(score) {
  if (score === null) return "transparent";
  if (score === 0) return T.surfaceAlt;
  const t = Math.min(score / 15, 1); // 0..1
  // interpolate surfaceAlt(35,43,77) -> amber(232,166,73)
  const from = [35, 43, 77];
  const to = [232, 166, 73];
  const mix = from.map((c, i) => Math.round(c + (to[i] - c) * (0.25 + t * 0.75)));
  return `rgb(${mix.join(",")})`;
}

const DOW_LABELS = ["", "M", "", "W", "", "F", ""];

function Heatmap({ entries }) {
  const weeks = useMemo(() => buildHeatmapWeeks(entries, 14), [entries]);
  const monthTicks = useMemo(() => {
    let lastMonth = null;
    return weeks.map((w) => {
      const firstReal = w.find((d) => !d.future) || w[0];
      const m = new Date(firstReal.key + "T00:00:00").getMonth();
      const show = m !== lastMonth;
      lastMonth = m;
      return show ? new Date(firstReal.key + "T00:00:00").toLocaleDateString(undefined, { month: "short" }) : "";
    });
  }, [weeks]);

  return (
    <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span style={{ color: T.text, fontFamily: "Inter, sans-serif", fontSize: 13, fontWeight: 500 }}>
          Daily progression
        </span>
        <span style={{ fontSize: 11, color: T.muted, fontFamily: "Inter, sans-serif" }}>14 weeks</span>
      </div>
      <div style={{ overflowX: "auto", paddingBottom: 4 }}>
        <div style={{ display: "inline-flex", gap: 3 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, marginRight: 2 }}>
            {DOW_LABELS.map((l, i) => (
              <div key={i} style={{ height: 12, fontSize: 9, color: T.muted, display: "flex", alignItems: "center" }}>{l}</div>
            ))}
          </div>
          {weeks.map((week, wi) => (
            <div key={wi} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              {week.map((d, di) => (
                <div
                  key={di}
                  title={d.future ? "" : `${prettyDate(d.key)}: ${d.score}/15 filled in`}
                  style={{
                    width: 12, height: 12, borderRadius: 3,
                    background: heatColor(d.score),
                    border: d.future ? "none" : `1px solid ${T.border}`,
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, justifyContent: "flex-end" }}>
        <span style={{ fontSize: 10, color: T.muted }}>Less</span>
        {[0, 4, 8, 12, 15].map((s) => (
          <div key={s} style={{ width: 10, height: 10, borderRadius: 2, background: heatColor(s), border: `1px solid ${T.border}` }} />
        ))}
        <span style={{ fontSize: 10, color: T.muted }}>More</span>
      </div>
    </div>
  );
}

/* ---------- main ---------- */
export default function HealthDashboard() {
  const [tab, setTab] = useState("today");
  const [entries, setEntries] = useState({});
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [unit, setUnit] = useState("kg");
  const [error, setError] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [celebration, setCelebration] = useState(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const [todayKey, setTodayKey] = useState(() => dateKey(new Date()));
  const today = useMemo(() => new Date(todayKey + "T00:00:00"), [todayKey]);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const selectedKey = dateKey(selectedDate);
  const isToday = selectedKey === todayKey;
  const [form, setForm] = useState(EMPTY_FORM);

  // an installed app can stay open overnight, so move on to the new day when it's reopened
  useEffect(() => {
    const refresh = () => {
      const key = dateKey(new Date());
      setNow(new Date());
      if (document.visibilityState !== "visible" || key === todayKey) return;
      setSelectedDate((d) => (dateKey(d) === todayKey ? new Date() : d));
      setTodayKey(key);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [todayKey]);

  // load from Supabase
  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase.from("entries").select("date, data");
        if (error) throw error;
        const map = {};
        (data || []).forEach((row) => { map[row.date] = row.data; });
        // merge, don't overwrite: a save that already landed locally (while this
        // initial fetch was still in flight) must not be clobbered by stale data
        setEntries((prev) => ({ ...map, ...prev }));
        if (map[todayKey]) setForm(hydrateForm(map[todayKey]));
      } catch (e) {
        console.error("Failed to load entries:", e);
        setLoadFailed(true); // don't show an empty form: saving it could overwrite a real entry
      }
      const storedUnit = localStorage.getItem("weightUnit");
      if (storedUnit) setUnit(storedUnit);
      setLoaded(true);
    })();
  }, []);

  // when navigating to a different date, load that date's saved entry (or blank form)
  useEffect(() => {
    if (!loaded) return;
    const existing = entries[selectedKey];
    setForm(hydrateForm(existing));
  }, [selectedKey, loaded]);

  const updateField = (key) => (val) => setForm((f) => ({ ...f, [key]: val }));

  const save = useCallback(async () => {
    setSaving(true);
    setError(null);
    const entry = { ...form, logged: true, savedAt: new Date().toISOString() };
    const previous = entries[selectedKey];
    if (!previous?.logged || previous.rule) { // days saved under the old rule keep counting when edited
      entry.rule = RULE;
      entry.complete = unanswered(form).length === 0;
    }
    try {
      const { error } = await supabase.from("entries").upsert({ date: selectedKey, data: entry });
      if (error) throw error;
      const next = { ...entries, [selectedKey]: entry };
      const result = diffSummary(summarize(entries, todayKey), summarize(next, todayKey));
      setEntries(next);
      if (result.streakGrew || result.levelUp || result.newBadges.length) setCelebration(result);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.error("Failed to save entry:", e);
      setError("Couldn't save — try again.");
    } finally {
      setSaving(false);
    }
  }, [form, selectedKey, entries, todayKey]);

  const toggleUnit = () => {
    const next = unit === "lbs" ? "kg" : "lbs";
    setUnit(next);
    localStorage.setItem("weightUnit", next);
  };

  const game = useMemo(() => summarize(entries, todayKey), [entries, todayKey]);
  const mood = moodFor(game.streak, todayKey, now.getHours());
  const minutesLeft = 24 * 60 - now.getHours() * 60 - now.getMinutes();
  const missing = unanswered(form);
  const missingToday = unanswered(isToday ? form : entries[todayKey] || {}).length;

  // once per missed day, when the app is opened
  const [missed, setMissed] = useState(null);
  useEffect(() => {
    if (!loaded) return;
    const { streak } = game;
    const yesterday = addDays(todayKey, -1);
    const event = streak.current === 0 && streak.lost ? { kind: "lost", id: `lost-${streak.lost.on}` }
      : streak.frozen.has(yesterday) ? { kind: "frozen", id: `frozen-${yesterday}` } : null;
    if (event && !streak.loggedToday && localStorage.getItem("missedSeen") !== event.id) {
      localStorage.setItem("missedSeen", event.id);
      setMissed(event.kind);
    }
  }, [loaded, todayKey]);
  const closeMissed = useCallback(() => setMissed(null), []);

  useEffect(() => {
    if (game.streak.loggedToday) navigator.clearAppBadge?.().catch(() => {});
  }, [game.streak.loggedToday]);

  const closeCelebration = useCallback(() => setCelebration(null), []);

  const targetSummary = useMemo(() => {
    const keys = Object.keys(TARGETS);
    const results = keys.map((k) => {
      const v = form[k];
      const has = v !== "" && v !== undefined && v !== null;
      return { key: k, has, hit: has ? TARGETS[k].check(v) : null };
    });
    const evaluated = results.filter((r) => r.has);
    return { results, hitCount: evaluated.filter((r) => r.hit).length, total: keys.length, evaluatedCount: evaluated.length };
  }, [form]);

  // trend data, last 14 days
  const trendDays = useMemo(() => lastNDates(14), [todayKey]);
  const numericSeries = (key) => trendDays.map((k) => ({
    k, v: entries[k] && entries[k][key] !== "" && entries[k][key] !== undefined
      ? Number(entries[k][key]) : null,
  }));
  const week7 = useMemo(() => lastNDates(7), [todayKey]);
  const boolSeries = (key) => week7.map((k) => ({ k, v: !!(entries[k] && entries[k][key]) }));
  const exerciseSeries = week7.map((k) => ({ k, v: !!(entries[k] && Array.isArray(entries[k].exercise) && entries[k].exercise.some((x) => x !== "rest")) }));

  if (!loaded) {
    return (
      <div style={{ minHeight: "100vh", background: T.bg, display: "flex", alignItems: "center", justifyContent: "center", color: T.muted, fontFamily: "Inter, sans-serif" }}>
        Loading your ledger…
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div style={{ minHeight: "100vh", background: T.bg, display: "flex", flexDirection: "column", gap: 16, alignItems: "center", justifyContent: "center", color: T.text, fontFamily: "Inter, sans-serif", padding: 24, textAlign: "center" }}>
        Couldn't load your entries. Check your connection.
        <button onClick={() => window.location.reload()} style={{ padding: "12px 24px", borderRadius: 12, border: "none", background: T.amber, color: "#1A1300", fontWeight: 600, fontSize: 15, cursor: "pointer" }}>Try again</button>
      </div>
    );
  }

  const moodLabels = ["Rough", "Low", "Okay", "Good", "Great"];
  const moodIcons = [Angry, Frown, Meh, Smile, Laugh];

  return (
    <div style={{ minHeight: "100vh", background: T.bg, color: T.text, fontFamily: "Inter, sans-serif" }}>
      {missed && <MissedScreen kind={missed} streak={game.streak} week={game.week} onClose={closeMissed} />}
      {celebration && <Celebration result={celebration} week={game.week} onClose={closeCelebration} />}
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "28px 18px 60px" }}>
        {/* header */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 4 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Moon size={20} color={T.amber} />
              <h1 style={{ fontFamily: "Fraunces, serif", fontWeight: 600, fontSize: 26, margin: 0 }}>Nightly Ledger</h1>
            </div>
            <div style={{ color: T.muted, fontSize: 13, marginTop: 4 }}>
              {today.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
            </div>
          </div>
          <MoonStreak streak={game.streak.current} mood={mood} />
        </div>

        {/* tabs */}
        <div style={{ display: "flex", gap: 4, marginTop: 24, marginBottom: 8, background: T.surface, borderRadius: 12, padding: 4, border: `1px solid ${T.border}` }}>
          {["today", "journey", "trends"].map((t) => (
            <button key={t} onClick={() => setTab(t)} style={{
              flex: 1, padding: "9px 0", borderRadius: 9, border: "none", cursor: "pointer",
              background: tab === t ? T.surfaceAlt : "transparent",
              color: tab === t ? T.amber : T.muted,
              fontFamily: "Inter, sans-serif", fontWeight: 500, fontSize: 14,
              textTransform: "capitalize", transition: "all 0.15s",
            }}>
              {{ today: "Tonight", journey: "Journey", trends: "Trends" }[t]}
            </button>
          ))}
        </div>

        {tab === "today" && (
          <div>
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8,
              marginBottom: 20, padding: "10px 12px", borderRadius: 12,
              background: T.surface, border: `1px solid ${T.border}`,
            }}>
              <button
                onClick={() => {
                  const d = new Date(selectedDate);
                  d.setDate(d.getDate() - 1);
                  setSelectedDate(d);
                }}
                style={{ background: "none", border: "none", cursor: "pointer", color: T.muted, display: "flex", padding: 4 }}
                aria-label="Previous day"
              >
                <ChevronLeft size={18} />
              </button>

              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                <span style={{ fontFamily: "Fraunces, serif", fontSize: 15, color: isToday ? T.text : T.amber }}>
                  {isToday
                    ? "Tonight"
                    : selectedDate.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                </span>
                <input
                  type="date"
                  value={selectedKey}
                  max={todayKey}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setSelectedDate(new Date(e.target.value + "T00:00:00"));
                  }}
                  style={{
                    background: "transparent", border: "none", color: T.muted, fontSize: 12,
                    fontFamily: "IBM Plex Mono, monospace", colorScheme: "dark", cursor: "pointer",
                  }}
                />
              </label>

              <button
                onClick={() => {
                  const d = new Date(selectedDate);
                  d.setDate(d.getDate() + 1);
                  setSelectedDate(d);
                }}
                disabled={isToday}
                style={{ background: "none", border: "none", cursor: isToday ? "default" : "pointer", color: isToday ? "transparent" : T.muted, display: "flex", padding: 4 }}
                aria-label="Next day"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <SectionLabel>Sleep</SectionLabel>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Field label="Bedtime" icon={<Clock size={13} />} type="time" value={form.bedtime} onChange={updateField("bedtime")} target={TARGETS.bedtime} />
              <label style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 130 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.muted, letterSpacing: "0.04em", textTransform: "uppercase", fontFamily: "Inter, sans-serif" }}>
                  <Moon size={13} />Hours slept
                  {(() => {
                    const hit = form.sleepHours !== "" ? TARGETS.sleepHours.check(form.sleepHours) : null;
                    return (
                      <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 3, fontSize: 10, color: hit === true ? T.sage : hit === false ? T.rose : T.muted, textTransform: "none", letterSpacing: 0 }}>
                        {hit === true ? <Check size={11} /> : hit === false ? <X size={11} /> : null}
                        {TARGETS.sleepHours.label}
                      </span>
                    );
                  })()}
                </span>
                <input
                  type="text"
                  value={form.sleepRaw}
                  placeholder="6h2m or 6:02"
                  onChange={(e) => {
                    const raw = e.target.value;
                    const parsed = parseSleepDuration(raw);
                    setForm((f) => ({ ...f, sleepRaw: raw, sleepHours: parsed !== null ? parsed : "" }));
                  }}
                  style={{
                    width: "100%", background: T.surfaceAlt,
                    border: `1px solid ${form.sleepHours !== "" ? (TARGETS.sleepHours.check(form.sleepHours) ? T.sage : T.rose) : T.border}`,
                    borderRadius: 10, padding: "10px 12px", color: T.text, fontSize: 16,
                    fontFamily: "IBM Plex Mono, monospace", outline: "none", boxSizing: "border-box",
                  }}
                  onFocus={(e) => (e.target.style.borderColor = T.amber)}
                  onBlur={(e) => (e.target.style.borderColor = form.sleepHours !== "" ? (TARGETS.sleepHours.check(form.sleepHours) ? T.sage : T.rose) : T.border)}
                />
                <span style={{ fontSize: 11, color: T.muted, fontFamily: "IBM Plex Mono, monospace" }}>
                  {form.sleepRaw && form.sleepHours === "" ? "couldn't parse — try 6h2m or 6:02" : form.sleepHours !== "" ? `= ${Number(form.sleepHours).toFixed(2)}h` : ""}
                </span>
              </label>
            </div>

            <SectionLabel>Body</SectionLabel>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
              <div style={{ flex: 1, minWidth: 130 }}>
                <Field
                  label={<>Weight <span onClick={(e) => { e.preventDefault?.(); toggleUnit(); }} style={{ textDecoration: "underline", cursor: "pointer" }}>({unit})</span></>}
                  icon={<Scale size={13} />}
                  value={form.weight}
                  onChange={updateField("weight")}
                  placeholder={unit === "lbs" ? "150" : "68"}
                  target={TARGETS.weight}
                />
              </div>
              <label style={{ flex: 1, minWidth: 160 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.muted, letterSpacing: "0.04em", textTransform: "uppercase", marginBottom: 6 }}>
                  <Smile size={13} />Mood
                </span>
                <div style={{ display: "flex", gap: 4 }}>
                  {[1, 2, 3, 4, 5].map((m) => {
                    const Icon = moodIcons[m - 1];
                    const active = form.mood === m;
                    return (
                      <button key={m} onClick={() => setForm((f) => ({ ...f, mood: m }))} title={moodLabels[m - 1]} style={{
                        flex: 1, height: 38, borderRadius: 8, cursor: "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        border: `1px solid ${active ? T.amber : T.border}`,
                        background: active ? "rgba(232,166,73,0.15)" : T.surfaceAlt,
                      }}>
                        <Icon size={18} color={active ? T.amber : T.muted} />
                      </button>
                    );
                  })}
                </div>
                <div style={{ fontSize: 11, color: T.muted, marginTop: 4, textAlign: "center" }}>{form.mood ? moodLabels[form.mood - 1] : "Pick one"}</div>
              </label>
            </div>

            <SectionLabel>Intake</SectionLabel>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Field label="Water" icon={<Droplets size={13} />} unit="ml" value={form.waterMl} onChange={updateField("waterMl")} placeholder="2000" target={TARGETS.waterMl} />
              <Field label="Protein" icon={<Beef size={13} />} unit="g" value={form.proteinG} onChange={updateField("proteinG")} placeholder="100" />
            </div>
            <div style={{ marginTop: 12 }}>
              <Toggle label="Ate veggies today" icon={<Salad size={16} />} checked={form.veggies} onChange={updateField("veggies")} />
            </div>

            <SectionLabel>Digestion</SectionLabel>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Field label="Poop count" icon={<CircleDot size={13} />} unit="x" value={form.poopCount} onChange={updateField("poopCount")} placeholder="1" />
            </div>

            <SectionLabel>Movement</SectionLabel>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Field label="Steps" icon={<Footprints size={13} />} value={form.steps} onChange={updateField("steps")} placeholder="8000" target={TARGETS.steps} />
              <Field label="Stairs" icon={<TrendingUp size={13} />} unit="flrs" value={form.stairs} onChange={updateField("stairs")} placeholder="10" target={TARGETS.stairs} />
            </div>
            <div style={{ marginTop: 12 }}>
              <MultiToggleGroup
                label="Exercise"
                icon={<Activity size={13} />}
                options={EXERCISE_OPTIONS}
                selected={form.exercise}
                onChange={updateField("exercise")}
              />
            </div>

            <SectionLabel>Mind</SectionLabel>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Field label="Reading" icon={<BookOpen size={13} />} unit="hrs" value={form.readingHours} onChange={updateField("readingHours")} placeholder="0.5" />
            </div>

            <SectionLabel>Rituals</SectionLabel>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Toggle label="Showered" icon={<Sparkles size={16} />} checked={form.showered} onChange={updateField("showered")} />
              <Toggle label="Brushed teeth" icon={<CheckCircle2 size={16} />} checked={form.toothbrush} onChange={updateField("toothbrush")} />
            </div>

            <SectionLabel>Notes</SectionLabel>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.muted, letterSpacing: "0.04em", textTransform: "uppercase", fontFamily: "Inter, sans-serif" }}>
                <StickyNote size={13} />Thoughts about today (optional)
              </span>
              <textarea
                value={form.notes}
                onChange={(e) => updateField("notes")(e.target.value)}
                placeholder="Anything on your mind — 😴 rough night, 💪 great workout, etc."
                rows={4}
                style={{
                  width: "100%", background: T.surfaceAlt, border: `1px solid ${T.border}`,
                  borderRadius: 10, padding: "10px 12px", color: T.text, fontSize: 14,
                  fontFamily: "Inter, sans-serif", outline: "none", resize: "vertical",
                  lineHeight: 1.5, boxSizing: "border-box",
                }}
                onFocus={(e) => (e.target.style.borderColor = T.amber)}
                onBlur={(e) => (e.target.style.borderColor = T.border)}
              />
            </label>

            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              marginTop: 24, padding: "12px 14px", borderRadius: 12,
              background: T.surface, border: `1px solid ${T.border}`,
            }}>
              <span style={{ fontSize: 13, color: T.muted, fontFamily: "Inter, sans-serif" }}>{isToday ? "Targets hit today" : "Targets hit"}</span>
              <span style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 14, color: T.amber }}>
                {targetSummary.hitCount}/{targetSummary.total}
              </span>
            </div>

            <div style={{ marginTop: 12, fontSize: 13, lineHeight: 1.5, color: missing.length ? T.muted : T.sage }}>
              {missing.length
                ? <>{REQUIRED_KEYS.length - missing.length} of {REQUIRED_KEYS.length} filled in. Still to do: {missing.map((k) => FIELD_NAMES[k]).join(", ")}.</>
                : "Everything needed is filled in. Save to complete the day."}
            </div>

            <button
              onClick={save}
              disabled={saving}
              style={{
                width: "100%", marginTop: 28, padding: "14px 0", borderRadius: 12, border: "none",
                cursor: saving ? "default" : "pointer",
                background: saved ? T.sage : T.amber, color: "#1A1300",
                fontFamily: "Fraunces, serif", fontWeight: 600, fontSize: 16,
                transition: "background 0.2s", opacity: saving ? 0.7 : 1,
              }}
            >
              {saved ? "Saved ✓" : saving ? "Saving…" : isToday ? (missing.length ? "Save progress" : "Complete tonight") : `Save entry for ${prettyDate(selectedKey)}`}
            </button>
            {error && <div style={{ color: T.rose, fontSize: 13, marginTop: 8, textAlign: "center" }}>{error}</div>}
            {entries[selectedKey]?.logged && !saved && (
              <div style={{ color: T.muted, fontSize: 12, marginTop: 10, textAlign: "center" }}>
                Already saved for this date. Saving again will update it.
              </div>
            )}
          </div>
        )}

        {tab === "journey" && (
          <Journey game={game} mood={mood} remaining={missingToday} minutesLeft={minutesLeft} onLog={() => { setSelectedDate(new Date()); setTab("today"); }} />
        )}

        {tab === "trends" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
            <Heatmap entries={entries} />

            <Sparkline title="Sleep hours" unit="h" icon={<Moon size={14} color={T.amber} />} color={T.amber} data={numericSeries("sleepHours")} />
            <Sparkline title="Water intake" unit="ml" icon={<Droplets size={14} color={T.amber} />} color={T.amber} data={numericSeries("waterMl")} />
            <Sparkline title="Steps" unit="" icon={<Footprints size={14} color={T.amber} />} color={T.amber} data={numericSeries("steps")} />
            <Sparkline title="Stairs" unit=" flrs" icon={<TrendingUp size={14} color={T.amber} />} color={T.amber} data={numericSeries("stairs")} />
            <Sparkline title="Protein" unit="g" icon={<Beef size={14} color={T.amber} />} color={T.amber} data={numericSeries("proteinG")} />
            <Sparkline title="Reading" unit="h" icon={<BookOpen size={14} color={T.amber} />} color={T.amber} data={numericSeries("readingHours")} />
            <Sparkline title={`Weight (${unit})`} unit="" icon={<Scale size={14} color={T.amber} />} color={T.amber} data={numericSeries("weight")} />
            <Sparkline title="Mood (1–5)" unit="" icon={<Smile size={14} color={T.amber} />} color={T.amber} data={numericSeries("mood")} />
            <Sparkline title="Poop count" unit="x" icon={<CircleDot size={14} color={T.amber} />} color={T.amber} data={numericSeries("poopCount")} />

            <div style={{ fontFamily: "Fraunces, serif", fontSize: 13, letterSpacing: "0.1em", textTransform: "uppercase", color: T.muted, margin: "8px 0 -2px" }}>Last 7 days</div>
            <WeeklyDots title="Exercised" icon={<Activity size={14} color={T.sage} />} color={T.sage} data={exerciseSeries} />
            <WeeklyDots title="Veggies" icon={<Salad size={14} color={T.sage} />} color={T.sage} data={boolSeries("veggies")} />
            <WeeklyDots title="Showered" icon={<Sparkles size={14} color={T.sage} />} color={T.sage} data={boolSeries("showered")} />
            <WeeklyDots title="Brushed teeth" icon={<CheckCircle2 size={14} color={T.sage} />} color={T.sage} data={boolSeries("toothbrush")} />

            <div style={{ fontFamily: "Fraunces, serif", fontSize: 13, letterSpacing: "0.1em", textTransform: "uppercase", color: T.muted, margin: "8px 0 -2px" }}>Journal</div>
            <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: 16 }}>
              {trendDays.slice().reverse().filter((k) => entries[k]?.notes).length === 0 ? (
                <div style={{ color: T.muted, fontSize: 13, textAlign: "center", padding: "8px 0" }}>
                  No notes yet — jot down thoughts on the Tonight tab.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {trendDays.slice().reverse().filter((k) => entries[k]?.notes).map((k) => (
                    <div key={k}>
                      <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, color: T.amber, marginBottom: 3 }}>
                        {prettyDate(k)}
                      </div>
                      <div style={{ fontSize: 14, color: T.text, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
                        {entries[k].notes}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <button onClick={() => supabase.auth.signOut()} style={{ display: "block", margin: "28px auto 0", padding: "10px 16px", background: "none", border: "none", color: T.muted, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}>
          Sign out
        </button>
      </div>
    </div>
  );
}
