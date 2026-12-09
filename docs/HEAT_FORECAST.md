# Pen heat forecast (8 December 2026)

The owner asked for heat stress to be seen **before** it happens, for every pen, with or without a thermometer, at
night as well as by day, with humidity counted, and without false alarms or false data.

Code: `lib/heat-forecast-rules.mjs` (pure rules, `tests/heat-forecast-rules.test.mjs`), `lib/heat-forecast.ts` (reads
the data, `tests/heat-forecast.db.mjs`), `app/api/heat-forecast/route.ts`, `components/heat-forecast.tsx` (Housing
page, `#heat-forecast`). Early warning `DRINKING_UP` in `lib/economics-rules.mjs`.

## How a pen's forecast is made

1. **Weather.** The farm's hourly forecast (WeatherAPI.com, already fetched every hour by `lib/weather.ts`).
2. **The pen.** Each pen thermometer linked in Settings → Devices → Sensors and pens is paired with the outside
   reading taken within 40 minutes of it, over the last 21 days. The median difference (temperature and humidity) is
   learned for each 3-hour block of the day (at least 3 pairs), with an all-day median (at least 6 pairs) as the
   fallback. The median is used so that one odd reading (a door left open, a sensor in the sun) does not move it.
   - **Cloud cover:** a roof in full sun heats the pen. Daytime hours (07:00-18:00, and not when the UV index is 0) are
     sunny when cloud cover is 50% or less, and cloudy above. WMO cloud amounts: up to 4 oktas is few or scattered
     cloud, 5 or more is broken or overcast. Each daytime block is also learned separately for sunny and cloudy hours
     (at least 3 pairs each). The forecast's hourly cloud cover then picks the matching one, falling back to the
     all-weather offset. The cloud cover at each stored outside reading comes from the same hour of the forecast
     stored with it (WeatherAPI.com, `cloud` and `uv`, kept since 8 December 2026). Older readings count only for the
     all-weather offset.
   - The latest thermometer reading from the last 30 minutes is used for the current hour. When a pen has several
     thermometers, the hottest one is used.
   - **Without a thermometer** the pen gets the outside weather, and the screen says so.
3. **Heat index.** This is the temperature-humidity-velocity index of Tao & Xin (2003), measured on 46-day-old,
   2.8 kg Ross broilers: THVI = (0.85 × dry bulb + 0.15 × wet bulb) × V^-0.058.
   - Humidity enters through the wet-bulb temperature (Stull 2011), because humid air stops birds cooling by panting.
   - The limits are the paper's two-hour values: above 34 is an alert, above 37 danger, above 38 an emergency. The
     90-minute values (35/38/40) are not used, because a tropical afternoon lasts hours.
   - Air speed at bird level is not known, so still air (0.2 m/s) is assumed.
4. **Birds**, from the flock ledger's split of birds by house:
   - The level is raised one step when the pen is above its hot-climate stocking maximum, or has broilers above 3 kg
     in an open-sided hot house (Ross 2025 p. 98, the same rules as the existing heat-stress guidance).
   - A normal hour is never raised to an alert.
   - Brooding chicks (under 12 days) are not rated with the index. Instead the pen is compared with Cobb's target air
     temperature for their age at the forecast humidity (Cobb 2020). They are named only when the pen is more than
     3 °C above that target, and that is a note, never an alert.
   - Layers use the index as a guide; it was measured on broilers.
5. **Nights** (21:00–06:00) are shown with the coolest pen hour. A night with 3 or more hours above the alert line is
   a "hot night": the birds get no cool-down after the day.

## Guarding against false alarms

- **Messages only for danger or worse, or a hot night.** An alert-level afternoon is shown in the app but sends
  nothing. On September's pen readings, alert-level hours came on most days, so sending them would train people to
  ignore the messages.
- Each message goes out at most once a farm day per pen (the farm alert rules). A message for today goes out from
  06:00, never in the night for an afternoon. A message for tomorrow, or for tonight's hot night, goes out from 15:00.
- Every forecast says what it is based on: measured now, learned from the thermometer, or outside weather only.
- Nothing is written to the records. It is a warning, separate from the flock data.
- `DRINKING_UP` compares water per kg of feed, not water alone, so normal growth (water and feed rising together)
  does not raise it. A leak also raises it, and the message says so.

### Checked on real pen data

The owner's pen thermometer for September 2026 (one reading a minute, about 43,000 readings) was run through the
index in still air:

- **Alert:** on most days from about 09:00 to 16:00.
- **Danger:** on 6 days (4, 5, 6, 10, 22 and 30 September).
- **Nights:** the pen stayed around 30 °C and 75% humidity, just under the alert line.

**Confirmed by the owner (8 December 2026):** on those six days the birds were seen panting and some were lost. So the danger level matched what happened in that pen. This is one pen and one month. The "forecast against what happened" check below keeps testing it.

### Four months and three thermometers (checked 9 December 2026)

The owner's exports, one reading a minute: sensor 1 from 11 July to 1 November 2026, sensors 2 and 3 from 11 July
to 11 August. Hourly averages were run through the same index. The raw files stay with the owner, not in the
repository.

- **The message rule is balanced on this pen.** "At least one danger hour" caught all 6 confirmed September days
  and flagged no other September day. Looser rules raise false alarms: "index above 36.5" added 2 days, and
  "8 or more alert hours" added 13. Over the four months, danger was reached on 8 days.
- **Daily shape.** The pen is coolest at 06:00 (28.3 °C on average) and hottest at 12:00–13:00 (32.7 °C). Alert
  hours start about 09:00 and end about 16:00, warming about 0.8 °C an hour after 07:00. Cooling has to be running
  by 09:00 on hot days, not at noon.
- **Nights give little relief, but rarely reach alert.** The night average stays near 29 °C with a dew point
  near 24.5 °C. Only 4 nights in four months had 3 or more alert hours, so the hot-night message stays rare.
- **Moisture builds up during the day.** Water in the air rises from about 22 g/m³ at night to 24–25 g/m³ at
  midday, and rose from July to October as the rainy season came. Wetter air makes panting less effective, which
  is why the index weighs humidity.
- **A morning reading alone does not predict danger well enough.** A pen at 31 °C or more at 08:00 caught 7 of
  8 danger days, but also 11 days that stayed safe. The weather forecast stays the basis for warnings.
- **Pens differ by time of day.** Sensor 1's pen was 1.3–1.6 °C warmer than the other two at night and about the
  same at 09:00–11:00. The forecast learns each pen's own difference.
- **Readings far above the pen's usual.** On 20–22 July, sensors 2 and 3 jumped by 3–4 °C in ten minutes, reaching
  44 °C between 09:30 and 11:50, while sensor 1 read 33 °C. The owner says sun cannot reach the thermometers: each
  hangs on a post in the middle of its pen at chicken height. One of the three is in the brooder, which runs hot on
  purpose. The cause of the July readings is not known yet (heaters, the thermometers being moved, or real heat).
  - Since then, a live reading more than 4 °C above the pen's learned value for that hour is shown with a "check
    the pen now" note. While readings stay that far off, the forecast uses the learned value, so one odd reading
    cannot send a heat message.
  - **Brooding pens are excluded.** There the reading is always used, so an overheated brooder is never hidden.
  - Learned offsets are medians, so a few odd mornings do not move them.
  - The farm should record which thermometer is in the brooder, so that pen is set up with brooding flocks.
- **Gaps.** All three sensors stopped together for 1¾ hours on 14 July (a hub or Wi-Fi drop). Sensor 1 was off
  for 10½ hours on 6 October, and sensor 3 for 3 days from 23 July. The forecast uses a reading only if it is less
  than 30 minutes old, so a gap falls back to the learned estimate.

## Known limits, and what to build next to keep it balanced

- **Air speed.** Still air makes the index cautious. Fans that move air over the birds lower the real risk, but a
  pen setting for air speed at bird level is not built yet.
- **Outside the tested range.** The index was tested at 35–41 °C air temperature. Below that it is extrapolated.
- **Outside-only pens.** These are only as good as the forecast and may miss how hot a tin roof makes the pen.
- **Checking forecasts against what happened (built 9 Dec 2026).** Each pen with a thermometer shows, on its card,
  how the forecast did over the last 14 farm days: danger forecast on how many days, measured on how many, caught,
  missed and false alarms, with the dates.
  - The forecast for a day is the one stored at 06:00 (what a morning message used), worked out with the pen's
    current learned difference, so it checks the method as it is today.
  - The measured level is that pen's own thermometer, hour by hour, with the same index (the hottest thermometer if
    there are several). A day needs at least 18 hours of readings.
  - Still to add: camera panting share, the daily check's panting box and losses beside the thermometer, and using
    the misses and false alarms to adjust that pen alone.
- **Camera cross-check.** In heat checks, the detector's panting model counts open beaks against the birds counted
  in the same picture (at least 10 birds), and the check is told the share panting (`pantingShare` in
  `lib/detector-rules.mjs`). It is the measured check on the forecast: danger forecast and birds panting together.
- **Thermometer history.** It is learned only where outside weather was stored at the same times. An imported
  thermometer export from before the farm's weather was set up cannot be paired yet.
