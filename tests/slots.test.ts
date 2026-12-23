import { DateTime } from "luxon";
import { expect, test } from "vitest";
import { slotsFor } from "@/lib/slots";

const base = { zone: "Europe/London", busy: [], durationMin: 60, bufferMin: 0, leadMin: 0, now: 0, stepMin: 30 };
const local = (ms: number[], zone: string) => ms.map((m) => DateTime.fromMillis(m, { zone }).toFormat("HH:mm"));
const at = (iso: string, zone = "Europe/London") => DateTime.fromISO(iso, { zone }).toMillis();

test("offers only times that finish before closing", () => {
  const s = slotsFor({ ...base, date: "2027-01-12", hours: [{ start: 540, end: 660 }] });
  expect(local(s, base.zone)).toEqual(["09:00", "09:30", "10:00"]);
});

test("busy time and clean-up time both block", () => {
  const busy = [{ from: at("2027-01-12T10:30"), to: at("2027-01-12T11:00") }];
  const s = slotsFor({ ...base, date: "2027-01-12", hours: [{ start: 540, end: 780 }], busy, bufferMin: 15 });
  // 09:30 would end at 10:30 but its clean-up runs to 10:45.
  expect(local(s, base.zone)).toEqual(["09:00", "11:00", "11:30", "12:00"]);
});

test("back to back is fine", () => {
  const busy = [{ from: at("2027-01-12T09:00"), to: at("2027-01-12T10:00") }];
  const s = slotsFor({ ...base, date: "2027-01-12", hours: [{ start: 540, end: 660 }], busy });
  expect(local(s, base.zone)).toEqual(["10:00"]);
});

test("respects notice", () => {
  const s = slotsFor({ ...base, date: "2027-01-12", hours: [{ start: 540, end: 720 }], now: at("2027-01-12T08:15"), leadMin: 60 });
  expect(local(s, base.zone)[0]).toBe("09:30");
});

test("opening time stays put when the clocks change", () => {
  const hours = [{ start: 540, end: 600 }];
  const before = slotsFor({ ...base, date: "2027-03-27", hours });
  const after = slotsFor({ ...base, date: "2027-03-28", hours });
  expect(local(before, base.zone)).toEqual(["09:00"]);
  expect(local(after, base.zone)).toEqual(["09:00"]);
  expect((after[0] - before[0]) / 3.6e6).toBe(23);
});

test("never offers a time the clocks skip", () => {
  const s = slotsFor({ ...base, date: "2027-03-28", hours: [{ start: 0, end: 240 }], durationMin: 30 });
  expect(local(s, base.zone)).toEqual(["00:00", "00:30", "02:00", "02:30", "03:00", "03:30"]);
});

test("a bad date gives nothing", () => {
  expect(slotsFor({ ...base, date: "2027-02-31", hours: [{ start: 540, end: 660 }] })).toEqual([]);
});
