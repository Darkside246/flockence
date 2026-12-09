import test from "node:test";
import assert from "node:assert/strict";
import { bucketOf, farmLocalToUtc, parseThermometerCsv, sensorFromFileName } from "../lib/thermometer-csv.mjs";

const HEAD = "﻿Timestamp for sample frequency every 1 min min, Temperature_Celsius,Relative_Humidity";

test("a SwitchBot export is averaged into 5-minute buckets, oldest first", () => {
  const text = [HEAD, "2026-07-11 17:07:00,28.7,79.9", "2026-07-11 17:08:00,28.9,79.7", "2026-07-11 17:05:00,28.5,80",
    "2026-07-11 17:10:00,29,79", "", "2026-07-11 17:11:00,bad,79", "2026-02-30 10:00:00,28,70"].join("\r\n");
  const r = parseThermometerCsv(text);
  assert.equal(r.ok, true);
  assert.deepEqual(r.rows, [{ local: "2026-07-11 17:05", c: 28.7, rh: 79.9 }, { local: "2026-07-11 17:10", c: 29, rh: 79 }]);
  assert.equal(r.read, 4);
  assert.equal(r.skipped, 2, "an unreadable temperature and a date that does not exist");
  assert.equal(r.first, "2026-07-11 17:05");
  assert.equal(r.device, "SWITCHBOT");
});

test("semicolons, Fahrenheit and a missing humidity column are understood; nonsense is refused", () => {
  const f = parseThermometerCsv("Date;Temperature (F)\n2026-08-01 12:00;95\n2026-08-01 12:03;95");
  assert.equal(f.ok, true);
  assert.deepEqual(f.rows, [{ local: "2026-08-01 12:00", c: 35, rh: null }]);
  assert.equal(f.device, "OTHER");
  assert.equal(parseThermometerCsv("name,colour\nA,red").ok, false);
  assert.equal(parseThermometerCsv("").ok, false);
  const hot = parseThermometerCsv("time,temp,humidity\n2026-08-01 12:00,95,50\n2026-08-01 12:05,30,140");
  assert.equal(hot.ok, false, "95 °C and 140% humidity are not readings");
});

test("sensor names from file names, buckets and farm time to UTC", () => {
  assert.equal(sensorFromFileName("Smart Thermometer 1_export_202608111704 (1).csv"), "Smart Thermometer 1");
  assert.equal(sensorFromFileName("Brooder.csv"), "Brooder");
  assert.equal(bucketOf("2026-07-11 17:09:59"), "2026-07-11 17:05");
  assert.equal(bucketOf("2026-07-11 24:00"), null);
  assert.equal(farmLocalToUtc("2026-07-11 17:05", "America/Barbados").toISOString(), "2026-07-11T21:05:00.000Z");
  // A zone with daylight saving: London is UTC+1 in July, UTC+0 in January.
  assert.equal(farmLocalToUtc("2026-07-11 17:05", "Europe/London").toISOString(), "2026-07-11T16:05:00.000Z");
  assert.equal(farmLocalToUtc("2026-01-11 17:05", "Europe/London").toISOString(), "2026-01-11T17:05:00.000Z");
});
