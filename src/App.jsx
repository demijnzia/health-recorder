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

/* ---------- design tokens ---------- */
const T = {
  bg: "#12172B",
  surface: "#1C2340",
  surfaceAlt: "#232B4D",
  text: "#ECE7DA",
  muted: "#8B90AC",
  amber: "#E8A649",
  sage: "#8FAE96",
  rose: "#C97B84",
  border: "rgba(236,231,218,0.09)",
};

const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
`;

function pad(n) { return String(n).padStart(2, "0"); }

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
function dateKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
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

const TARGETS = {
  bedtime: {
    label: "by 12am",
    check: (v) => {
      if (!v) return false;
      const h = parseInt(v.split(":")[0], 10);
      return h >= 12 && h <= 23; // any PM hour counts as "before midnight"
    },
  },
  sleepHours: { label: "≥ 7.5h", check: (v) => Number(v) >= 7.5 },
  waterMl: { label: "≥ 2000ml", check: (v) => Number(v) >= 2000 },
  steps: { label: "≥ 10k", check: (v) => Number(v) >= 10000 },
  stairs: { label: "≥ 30", check: (v) => Number(v) >= 30 },
  weight: { label: "≤ 58", check: (v) => Number(v) <= 58 },
};

const FIELD_KEYS = [
  "bedtime", "sleepHours", "waterMl", "steps", "stairs", "proteinG",
  "readingHours", "weight", "mood", "showered", "toothbrush", "veggies", "exercise", "poopCount", "notes",
];

function isFilled(v) {
  if (typeof v === "boolean") return v === true;
  if (Array.isArray(v)) return v.length > 0;
  return v !== "" && v !== undefined && v !== null;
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
    const score = future ? null : (entry ? FIELD_KEYS.filter((k) => isFilled(entry[k])).length : 0);
    days.push({ key, score, future, dow: cursor.getDay() });
    cursor.setDate(cursor.getDate() + 1);
  }
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return weeks;
}

const EMPTY_FORM = {
  bedtime: "", sleepHours: "", sleepRaw: "", waterMl: "", steps: "", stairs: "",
  proteinG: "", readingHours: "", weight: "", mood: 3, poopCount: "", notes: "",
  showered: false, toothbrush: false, veggies: false, exercise: [],
};

const EXERCISE_OPTIONS = [
  { key: "jogging", label: "Jogging" },
  { key: "biking", label: "Biking" },
  { key: "swimming", label: "Swimming" },
];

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

function Toggle({ label, icon, checked, onChange }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      style={{
        display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 140,
        padding: "12px 14px", borderRadius: 10, cursor: "pointer",
        border: `1px solid ${checked ? T.sage : T.border}`,
        background: checked ? "rgba(143,174,150,0.12)" : T.surfaceAlt,
        color: checked ? T.sage : T.muted, transition: "all 0.15s ease",
        fontFamily: "Inter, sans-serif", fontSize: 14, fontWeight: 500,
      }}
    >
      {icon}
      <span style={{ flex: 1, textAlign: "left" }}>{label}</span>
      <CheckCircle2 size={18} style={{ opacity: checked ? 1 : 0.25 }} />
    </button>
  );
}

function MultiToggleGroup({ label, icon, options, selected, onChange }) {
  const toggleOption = (key) => {
    const next = selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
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
function MoonStreak({ streak }) {
  const frac = Math.min(streak / 14, 1);
  const r = 20;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <svg width="44" height="44" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={r} fill={T.surfaceAlt} stroke={T.border} />
        <defs>
          <clipPath id="moonClip">
            <rect x={22 - r} y={22 - r * frac * 2 + (22 - r)} width={r * 2} height={r * 2} />
          </clipPath>
        </defs>
        <circle
          cx="22" cy="22" r={r} fill={T.amber}
          clipPath="url(#moonClip)"
          style={{
            transition: "clip-path 0.6s ease",
            clipPath: `polygon(0% ${100 - frac * 100}%, 100% ${100 - frac * 100}%, 100% 100%, 0% 100%)`,
          }}
        />
      </svg>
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
  const t = Math.min(score / 12, 1); // 0..1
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
                  title={d.future ? "" : `${prettyDate(d.key)}: ${d.score}/12 logged`}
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
        {[0, 3, 6, 9, 12].map((s) => (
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

  const today = useMemo(() => new Date(), []);
  const todayKey = dateKey(today);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const selectedKey = dateKey(selectedDate);
  const isToday = selectedKey === todayKey;
  const [form, setForm] = useState(EMPTY_FORM);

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
    try {
      const { error } = await supabase.from("entries").upsert({ date: selectedKey, data: entry });
      if (error) throw error;
      setEntries((prev) => ({ ...prev, [selectedKey]: entry }));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.error("Failed to save entry:", e);
      setError("Couldn't save — try again.");
    } finally {
      setSaving(false);
    }
  }, [form, selectedKey]);

  const toggleUnit = () => {
    const next = unit === "lbs" ? "kg" : "lbs";
    setUnit(next);
    localStorage.setItem("weightUnit", next);
  };

  // streak: consecutive logged days ending today or yesterday
  const streak = useMemo(() => {
    let count = 0;
    let cursor = new Date(today);
    if (!entries[todayKey]?.logged) cursor.setDate(cursor.getDate() - 1);
    while (entries[dateKey(cursor)]?.logged) {
      count++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }, [entries, todayKey, today]);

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
  const trendDays = useMemo(() => lastNDates(14), []);
  const numericSeries = (key) => trendDays.map((k) => ({
    k, v: entries[k] && entries[k][key] !== "" && entries[k][key] !== undefined
      ? Number(entries[k][key]) : null,
  }));
  const week7 = useMemo(() => lastNDates(7), []);
  const boolSeries = (key) => week7.map((k) => ({ k, v: !!(entries[k] && entries[k][key]) }));
  const exerciseSeries = week7.map((k) => ({ k, v: !!(entries[k] && Array.isArray(entries[k].exercise) && entries[k].exercise.length > 0) }));

  if (!loaded) {
    return (
      <div style={{ minHeight: "100vh", background: T.bg, display: "flex", alignItems: "center", justifyContent: "center", color: T.muted, fontFamily: "Inter, sans-serif" }}>
        Loading your ledger…
      </div>
    );
  }

  const moodLabels = ["Rough", "Low", "Okay", "Good", "Great"];
  const moodIcons = [Angry, Frown, Meh, Smile, Laugh];

  return (
    <div style={{ minHeight: "100vh", background: T.bg, color: T.text, fontFamily: "Inter, sans-serif" }}>
      <style>{FONTS}</style>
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
          <MoonStreak streak={streak} />
        </div>

        {/* tabs */}
        <div style={{ display: "flex", gap: 4, marginTop: 24, marginBottom: 8, background: T.surface, borderRadius: 12, padding: 4, border: `1px solid ${T.border}` }}>
          {["today", "trends"].map((t) => (
            <button key={t} onClick={() => setTab(t)} style={{
              flex: 1, padding: "9px 0", borderRadius: 9, border: "none", cursor: "pointer",
              background: tab === t ? T.surfaceAlt : "transparent",
              color: tab === t ? T.amber : T.muted,
              fontFamily: "Inter, sans-serif", fontWeight: 500, fontSize: 14,
              textTransform: "capitalize", transition: "all 0.15s",
            }}>
              {t === "today" ? "Tonight" : "Trends"}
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
                <div style={{ fontSize: 11, color: T.muted, marginTop: 4, textAlign: "center" }}>{moodLabels[form.mood - 1]}</div>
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
                <StickyNote size={13} />Thoughts about today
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
              {saved ? "Saved ✓" : saving ? "Saving…" : isToday ? "Save tonight's entry" : `Save entry for ${prettyDate(selectedKey)}`}
            </button>
            {error && <div style={{ color: T.rose, fontSize: 13, marginTop: 8, textAlign: "center" }}>{error}</div>}
            {entries[selectedKey]?.logged && !saved && (
              <div style={{ color: T.muted, fontSize: 12, marginTop: 10, textAlign: "center" }}>
                Already logged for this date — saving again will update it.
              </div>
            )}
          </div>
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
      </div>
    </div>
  );
}
