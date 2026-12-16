// Pure game logic: no React and no browser APIs, because api/remind.js uses it too.
// Everything is derived from the saved entries, so there is no extra state to keep in sync.

export function pad(n) { return String(n).padStart(2, "0"); }
export function dateKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

// Date-key arithmetic in UTC, so the result never depends on the machine's time zone.
export function addDays(key, n) {
  const d = new Date(key + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function weekStart(key) {
  const dow = new Date(key + "T00:00:00Z").getUTCDay();
  return addDays(key, -((dow + 6) % 7)); // Monday
}

export const TARGETS = {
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

export const FIELD_KEYS = [
  "bedtime", "sleepHours", "waterMl", "steps", "stairs", "proteinG",
  "readingHours", "weight", "mood", "showered", "toothbrush", "veggies", "exercise", "poopCount", "notes",
];

export function isFilled(v) {
  if (typeof v === "boolean") return v === true;
  if (Array.isArray(v)) return v.length > 0;
  return v !== "" && v !== undefined && v !== null;
}

// Rule 2: a day counts only when every required field is answered (notes are optional). "No" and "rest day" are answers.
// Entries saved before this rule have no `rule` and keep counting as they did.
export const RULE = 2;
export function isAnswered(v) {
  if (typeof v === "boolean") return true;
  if (typeof v === "string") return v.trim() !== "";
  return isFilled(v);
}
export const REQUIRED_KEYS = FIELD_KEYS.filter((k) => k !== "notes");
export const unanswered = (entry) => REQUIRED_KEYS.filter((k) => !isAnswered(entry[k]));
export const answeredCount = (entry) =>
  FIELD_KEYS.filter((k) => (entry.rule >= RULE ? isAnswered : isFilled)(entry[k])).length;
export const counts = (entry) => !!entry?.logged && (entry.rule >= RULE ? entry.complete === true : true);

// Logging your weight earns XP like any other field, but the number itself never does.
const XP_TARGETS = Object.keys(TARGETS).filter((k) => k !== "weight");
const hits = (entry, key) => isFilled(entry[key]) && TARGETS[key].check(entry[key]);

export const XP = { day: 10, field: 2, target: 5 };

export function entryXp(entry) {
  if (!entry?.logged) return 0;
  const fields = answeredCount(entry);
  const targets = XP_TARGETS.filter((k) => hits(entry, k)).length;
  return (counts(entry) ? XP.day : 0) + fields * XP.field + targets * XP.target;
}

// Level 2 at 100 XP, 3 at 300, 4 at 600, 5 at 1000 ...
const levelFloor = (level) => 50 * level * (level - 1);
export function levelFor(xp) {
  let level = 1;
  while (xp >= levelFloor(level + 1)) level++;
  const floor = levelFloor(level);
  return { level, into: xp - floor, needed: levelFloor(level + 1) - floor };
}

// One freeze per Monday-Sunday week covers a missed day automatically.
// A frozen day keeps the streak alive but doesn't add to it. Today never breaks a streak.
export function computeStreak(entries, todayKey) {
  const logged = Object.keys(entries).filter((k) => counts(entries[k]) && k <= todayKey).sort();
  const frozen = new Set();
  let current = 0, longest = 0, usedWeek = null, lost = null;
  if (logged.length) {
    for (let k = logged[0]; k <= todayKey; k = addDays(k, 1)) {
      if (counts(entries[k])) {
        current++;
        longest = Math.max(longest, current);
      } else if (k !== todayKey && current > 0) {
        if (usedWeek !== weekStart(k)) {
          usedWeek = weekStart(k);
          frozen.add(k);
        } else {
          lost = { on: k, length: current };
          current = 0;
        }
      }
    }
  }
  return {
    current, longest, frozen, lost,
    loggedToday: counts(entries[todayKey]),
    freezeAvailable: usedWeek !== weekStart(todayKey),
  };
}

const exercised = (e) => Array.isArray(e.exercise) && e.exercise.some((x) => x !== "rest");

const BADGES = [
  { id: "first", name: "First light", hint: "Complete your first day", goal: 1, value: (s) => s.days },
  { id: "s3", name: "Crescent", hint: "3-day streak", goal: 3, value: (s) => s.longest },
  { id: "s7", name: "Half moon", hint: "7-day streak", goal: 7, value: (s) => s.longest },
  { id: "s30", name: "Full moon", hint: "30-day streak", goal: 30, value: (s) => s.longest },
  { id: "s100", name: "Night sky", hint: "100-day streak", goal: 100, value: (s) => s.longest },
  { id: "d50", name: "Regular", hint: "Complete 50 days", goal: 50, value: (s) => s.days },
  { id: "sleep", name: "Well rested", hint: "7 nights of 7.5h+", goal: 7, value: (s) => s.sleep },
  { id: "water", name: "Deep well", hint: "10 days of 2L+ water", goal: 10, value: (s) => s.water },
  { id: "move", name: "In motion", hint: "Exercise on 10 days", goal: 10, value: (s) => s.exercise },
  { id: "walk", name: "Long road", hint: "10 days of 10k steps", goal: 10, value: (s) => s.steps },
  { id: "notes", name: "Storyteller", hint: "Write 15 notes", goal: 15, value: (s) => s.notes },
  { id: "perfect", name: "Clean sweep", hint: "Hit sleep, water, steps and stairs targets in one day", goal: 1, value: (s) => s.perfect },
];

const QUESTS = [
  { id: "log", name: "Complete 5 days", goal: 5, test: counts },
  { id: "move", name: "Exercise on 3 days", goal: 3, test: exercised },
  { id: "water", name: "Drink 2L on 4 days", goal: 4, test: (e) => hits(e, "waterMl") },
];

export function summarize(entries, todayKey) {
  const streak = computeStreak(entries, todayKey);
  const list = Object.keys(entries).filter((k) => k <= todayKey && entries[k]?.logged).map((k) => entries[k]);
  const count = (fn) => list.filter(fn).length;
  const stats = {
    days: count(counts),
    longest: streak.longest,
    sleep: count((e) => hits(e, "sleepHours")),
    water: count((e) => hits(e, "waterMl")),
    steps: count((e) => hits(e, "steps")),
    exercise: count(exercised),
    notes: count((e) => isFilled(e.notes)),
    perfect: count((e) => XP_TARGETS.every((k) => hits(e, k))),
  };
  const xp = list.reduce((sum, e) => sum + entryXp(e), 0);

  const monday = weekStart(todayKey);
  const weekKeys = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const week = weekKeys.map((key) => ({
    key,
    state: counts(entries[key]) && key <= todayKey ? "logged"
      : streak.frozen.has(key) ? "frozen"
      : key === todayKey ? "today"
      : key > todayKey ? "future" : "missed",
  }));
  const weekEntries = weekKeys.filter((k) => k <= todayKey && entries[k]?.logged).map((k) => entries[k]);

  return {
    streak, stats, xp, week,
    level: levelFor(xp),
    badges: BADGES.map(({ value, ...b }) => {
      const v = value(stats);
      return { ...b, progress: Math.min(v, b.goal), earned: v >= b.goal };
    }),
    quests: QUESTS.map(({ test, ...q }) => {
      const n = weekEntries.filter(test).length;
      return { ...q, progress: Math.min(n, q.goal), done: n >= q.goal };
    }),
  };
}

export const DEADLINE_HOUR = 21;
export function moodFor(streak, todayKey, hour) {
  if (streak.loggedToday) return "happy";
  if (hour >= DEADLINE_HOUR) return "worried";
  if (streak.current === 0 && streak.lost) return "sad";
  if (streak.frozen.has(addDays(todayKey, -1))) return "frozen";
  return "calm";
}

const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];
export const isMilestone = (n) => MILESTONES.includes(n) || (n > 0 && n % 100 === 0);

// What changed between two summaries, for the celebration after a save.
export function diffSummary(before, after) {
  const had = new Set(before.badges.filter((b) => b.earned).map((b) => b.id));
  return {
    xpGained: after.xp - before.xp,
    streak: after.streak.current,
    streakGrew: after.streak.current > before.streak.current,
    levelUp: after.level.level > before.level.level ? after.level.level : null,
    newBadges: after.badges.filter((b) => b.earned && !had.has(b.id)),
  };
}
