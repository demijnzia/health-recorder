import test from "node:test";
import assert from "node:assert/strict";
import { addDays, weekStart, entryXp, levelFor, computeStreak, summarize, diffSummary, unanswered, FIELD_KEYS, moodFor } from "../src/game.js";

const log = (...keys) => Object.fromEntries(keys.map((k) => [k, { logged: true, mood: 3 }]));
// 2026-12-14 is a Monday

test("date helpers cross month and year ends", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(weekStart("2026-12-20"), "2026-12-14");
  assert.equal(weekStart("2026-12-14"), "2026-12-14");
});

test("no entries means no streak", () => {
  const s = computeStreak({}, "2026-12-16");
  assert.equal(s.current, 0);
  assert.equal(s.freezeAvailable, true);
});

test("today not logged yet keeps the streak", () => {
  const s = computeStreak(log("2026-12-14", "2026-12-15"), "2026-12-16");
  assert.equal(s.current, 2);
  assert.equal(s.loggedToday, false);
});

test("one missed day is frozen, and doesn't add to the streak", () => {
  const s = computeStreak(log("2026-12-14", "2026-12-16"), "2026-12-16");
  assert.equal(s.current, 2);
  assert.deepEqual([...s.frozen], ["2026-12-15"]);
  assert.equal(s.freezeAvailable, false);
});

test("a second miss in the same week resets, longest is kept", () => {
  const s = computeStreak(log("2026-12-14", "2026-12-15", "2026-12-18"), "2026-12-18");
  assert.equal(s.current, 1);
  assert.equal(s.longest, 2);
});

test("the freeze refills on Monday", () => {
  const s = computeStreak(log("2026-12-08", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-15"), "2026-12-15");
  assert.equal(s.current, 6);
  assert.equal(s.frozen.size, 2);
});

test("entries dated in the future are ignored", () => {
  assert.equal(summarize(log("2026-12-16", "2026-12-17"), "2026-12-16").stats.days, 1);
});

test("XP rewards logging weight but not the number", () => {
  const a = entryXp({ logged: true, weight: "50" });
  const b = entryXp({ logged: true, weight: "90" });
  assert.equal(a, 12);
  assert.equal(a, b);
});

test("level thresholds", () => {
  assert.equal(levelFor(0).level, 1);
  assert.equal(levelFor(99).level, 1);
  assert.equal(levelFor(100).level, 2);
  assert.equal(levelFor(300).level, 3);
});

test("saving reports XP, streak and new badges; re-saving reports nothing new", () => {
  const before = summarize(log("2026-12-14", "2026-12-15"), "2026-12-16");
  const after = summarize(log("2026-12-14", "2026-12-15", "2026-12-16"), "2026-12-16");
  const d = diffSummary(before, after);
  assert.equal(d.xpGained, 12);
  assert.equal(d.streak, 3);
  assert.deepEqual(d.newBadges.map((b) => b.id), ["s3"]);
  const again = diffSummary(after, after);
  assert.equal(again.xpGained, 0);
  assert.equal(again.streakGrew, false);
});

const full = { logged: true, rule: 2, complete: true, bedtime: "23:00", sleepHours: 8, waterMl: "2000", steps: "0", stairs: "0", proteinG: "60",
  readingHours: "0", weight: "60", mood: 3, showered: false, toothbrush: true, veggies: false, exercise: ["rest"], poopCount: "0", notes: "ok" };

test("zero, No and rest day count as answers; blanks don't", () => {
  assert.deepEqual(unanswered(full), []);
  assert.deepEqual(unanswered({ ...full, notes: "  ", veggies: null, exercise: [] }), ["veggies", "exercise"]);
  assert.equal(unanswered({}).length, FIELD_KEYS.length - 1);
});

test("a partly filled day doesn't count for the streak but keeps its field XP", () => {
  const part = { ...full, steps: "", complete: false };
  const s = summarize({ "2026-12-15": full, "2026-12-16": part }, "2026-12-16");
  assert.equal(s.streak.current, 1);
  assert.equal(s.streak.loggedToday, false);
  assert.equal(entryXp(full) - entryXp(part), 12);
  assert.equal(s.stats.exercise, 0);
});

test("a lost streak is reported with its length", () => {
  const s = computeStreak(log("2026-12-14", "2026-12-15"), "2026-12-18");
  assert.deepEqual(s.lost, { on: "2026-12-17", length: 2 });
  assert.equal(moodFor(s, "2026-12-18", 10), "sad");
  assert.equal(moodFor(s, "2026-12-18", 21), "worried");
});

test("moon is frozen the day after a freeze, happy once done", () => {
  const s = computeStreak(log("2026-12-14"), "2026-12-16");
  assert.equal(moodFor(s, "2026-12-16", 10), "frozen");
  assert.equal(moodFor(computeStreak(log("2026-12-16"), "2026-12-16"), "2026-12-16", 22), "happy");
});
