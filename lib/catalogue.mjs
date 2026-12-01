// AgriData 1d: the data catalogue and the metric registry, machine-readable. A researcher, a partner or Oriya should
// never have to guess what a number means: each dataset says what one record is (its grain), where it comes from, its
// units and its limits; each metric says how it is calculated, from which datasets, at which level, and its version.

/** Levels of output, never mixed: a forecast is not an observation, an association is not a cause. */
export const LEVELS = Object.freeze({
  FACT: "Observed fact: taken directly from accepted records.",
  CALCULATED: "Calculated indicator: worked out from facts with a stated formula.",
  STATISTICAL: "Statistical finding: an association in the data, not proof of a cause.",
  FORECAST: "Forecast or recommendation: an estimate with uncertainty.",
});

/**
 * Datasets. grain = what exactly one record represents. Joining datasets of different grains without first bringing
 * them to the same grain multiplies values (24 hourly weather rows joined to one daily feed row = 24× the feed), so
 * every join in Flockence goes through a dataset at a stated common grain (FLOCK_DAY).
 */
export const DATASETS = Object.freeze([
  { id: "BIRD_EVENTS", name: "Bird events", grain: "One flock population event (placement, addition, loss, slaughter, live sale, household, transfer, split or merge)", keys: ["farm", "flock", "event"], unit: "birds", source: "Farm entry; Oriya-proposed entries confirmed by the farm", frequency: "Event", tables: ["Batch", "BirdMovement", "MortalityEvent", "SlaughterEvent"], quality: ["Ledger must balance", "Head counts are observations, not overwrites"], limitations: ["Birds that die in transit stay unresolved on the transfer"], allowedUse: "Farm management; aggregated sharing only with consent" },
  { id: "HEAD_COUNTS", name: "Head counts", grain: "One physical count of one flock on one day", keys: ["farm", "flock", "day"], unit: "birds", source: "Farm entry", frequency: "When counted", tables: ["BirdCount"], quality: ["Projections (\"Calculated after…\") are never counted as observations"], limitations: ["Counting large flocks is approximate"], allowedUse: "Farm management" },
  { id: "FEED_EVENTS", name: "Feed movements", grain: "One feed purchase, one issue to a flock, one return, or one physical store count", keys: ["farm", "feed", "flock", "event"], unit: "kg (entered unit kept)", source: "Farm entry, invoices", frequency: "Event", tables: ["FeedPurchase", "FeedUsage", "FeedStockCount", "FarmTransfer"], quality: ["Store reconciles between counts", "Every bag size is stated"], limitations: ["Feed issued is not feed eaten"], allowedUse: "Farm management; aggregated sharing only with consent" },
  { id: "WEIGHINGS", name: "Weighings", grain: "One weighing of a sample or a whole flock on one day", keys: ["farm", "flock", "day"], unit: "kg per bird", source: "Farm entry", frequency: "When weighed", tables: ["WeightRecord"], quality: ["Live and dressed weights are never mixed"], limitations: ["A small sample may not represent the flock"], allowedUse: "Farm management" },
  { id: "DAILY_CHECKS", name: "Daily flock checks", grain: "One check of one flock on one day", keys: ["farm", "flock", "day"], unit: "mixed", source: "Farm entry, offline phone entry", frequency: "Daily", tables: ["DailyFlockCheck"], quality: ["Missing days are shown, never filled"], limitations: ["Water and temperature are optional fields"], allowedUse: "Farm management" },
  { id: "HOUSE_SENSORS", name: "House sensor readings", grain: "One reading of one sensor at one moment", keys: ["farm", "sensor", "time"], unit: "°C, %", source: "SwitchBot, Govee, SensorPush, camera thermometers, gateways", frequency: "Minutes", tables: ["ThermometerReading"], quality: ["Implausible values are dropped at intake"], limitations: ["A sensor is linked to the house, not to a flock; Govee readings carry no reading time"], allowedUse: "Farm management" },
  { id: "OUTSIDE_WEATHER", name: "Outside weather", grain: "One weather observation for the farm's location at one moment", keys: ["farm", "time"], unit: "°C, %, mm, km/h", source: "WeatherAPI.com at the farm's pinned location", frequency: "When fetched", tables: ["WeatherSnapshot"], quality: ["Provider and fetch time kept"], limitations: ["A forecast grid point, not a station on the farm"], allowedUse: "Farm management; context for analysis" },
  { id: "SLAUGHTER", name: "Slaughter", grain: "One slaughter of one flock on one day", keys: ["farm", "flock", "event"], unit: "birds, kg", source: "Farm entry", frequency: "Event", tables: ["SlaughterEvent", "ProcessingOutput"], quality: ["Sent = slaughtered + condemned + dead on arrival + rejected"], limitations: ["The processor's own record is not yet linked"], allowedUse: "Farm management; aggregated sharing only with consent" },
  { id: "SALES", name: "Sales", grain: "One product line in one sale", keys: ["farm", "sale", "line"], unit: "quantity, BBD minor units", source: "Farm entry, offline phone entry, Aura orders", frequency: "Event", tables: ["Sale", "SaleItem"], quality: ["Live-bird lines leave the flock ledger"], limitations: ["Prices are commercially sensitive"], allowedUse: "Farm management; prices shared only aggregated and delayed" },
  { id: "FLOCK_DAY", name: "Flock-day facts (analysis area)", grain: "One flock on one calendar day (farm time)", keys: ["farm", "flock", "day"], unit: "mixed, per column", source: "Derived from the datasets above; never entered; rebuilt at any time", frequency: "Rebuilt on demand", tables: ["FlockDayFact"], quality: ["Every column says whether it was recorded that day", "Hourly sensor and weather readings are reduced to daily values before joining"], limitations: ["Only as complete as the farm's records"], allowedUse: "Farm analysis; never shared at farm level" },
]);

/** Metrics. Each names its inputs and its level; inputs missing on a farm make the metric missing, never zero. */
export const METRICS = Object.freeze([
  { id: "live_birds", name: "Live birds", level: "CALCULATED", unit: "birds", inputs: ["BIRD_EVENTS", "HEAD_COUNTS"], formula: "Placed + added + moved in + received + returned − died − culled − missing − slaughtered − sold live − household − moved out − sent away; the latest head count is used as the observation.", version: 1 },
  { id: "mortality_percent", name: "Mortality", level: "CALCULATED", unit: "%", inputs: ["BIRD_EVENTS"], formula: "(died + culled + missing) ÷ birds that ever joined the flock × 100.", version: 1 },
  { id: "feed_per_bird_day", name: "Feed put out per bird per day", level: "CALCULATED", unit: "g/bird/day", inputs: ["FEED_EVENTS", "BIRD_EVENTS"], formula: "Feed issued ÷ bird-days (live birds summed over the days feed was recorded).", version: 1 },
  { id: "feed_eaten_per_bird_day", name: "Feed eaten per bird per day", level: "CALCULATED", unit: "g/bird/day", inputs: ["FEED_EVENTS", "BIRD_EVENTS"], formula: "Feed eaten (issued + yesterday's leftover − today's leftover − spilt − returned, weighed days only) ÷ bird-days of those days.", version: 1 },
  { id: "fcr", name: "Feed conversion ratio", level: "CALCULATED", unit: "kg feed / kg gain", inputs: ["FEED_EVENTS", "WEIGHINGS", "BIRD_EVENTS"], formula: "Feed put out between two live weighings ÷ (live birds × average weight at the second − at the first).", version: 1 },
  { id: "daily_check_coverage", name: "Daily check coverage", level: "CALCULATED", unit: "%", inputs: ["DAILY_CHECKS"], formula: "Days with a daily check ÷ days the flock was on the farm × 100.", version: 1 },
  { id: "hot_days", name: "Hot days", level: "FACT", unit: "days", inputs: ["HOUSE_SENSORS", "OUTSIDE_WEATHER"], formula: "Days whose highest house temperature (or, without a house sensor, outside temperature) reached 32 °C.", version: 1 },
  { id: "livability_percent", name: "Livability", level: "CALCULATED", unit: "%", inputs: ["BIRD_EVENTS"], formula: "100 − mortality %: birds that did not die, get culled or go missing, of all that joined the flock.", version: 1 },
  { id: "cycle_fcr", name: "Cycle feed conversion", level: "CALCULATED", unit: "kg feed / kg live", inputs: ["FEED_EVENTS", "SLAUGHTER", "WEIGHINGS", "BIRD_EVENTS"], formula: "All feed put out ÷ all live weight produced (live weight sent to slaughter + live birds still on the farm × latest average weight).", version: 1 },
  { id: "epef", name: "Production efficiency (EPEF)", level: "CALCULATED", unit: "score", inputs: ["BIRD_EVENTS", "FEED_EVENTS", "SLAUGHTER", "WEIGHINGS"], formula: "Livability % × average live weight kg ÷ (age in days × cycle FCR) × 100. Broilers only.", version: 1 },
  { id: "cost_per_kg_cash", name: "Cash cost per kg", level: "CALCULATED", unit: "BBD/kg", inputs: ["BIRD_EVENTS", "FEED_EVENTS", "SLAUGHTER", "SALES"], formula: "Chicks + feed + bedding + flock expenses + slaughter + transport paid + the flock's share of farm-wide costs (by birds on the farm each day) ÷ dressed kg (or estimated live kg before slaughter).", version: 1 },
  { id: "cost_per_kg_full", name: "Full cost per kg", level: "CALCULATED", unit: "BBD/kg", inputs: ["BIRD_EVENTS", "FEED_EVENTS", "SLAUGHTER", "SALES"], formula: "As cash cost, but only economic costs, with transport at its full economic value. Unpaid labour is not recorded and is listed as missing.", version: 1 },
  { id: "early_warning", name: "Early warning", level: "FACT", unit: "warning", inputs: ["DAILY_CHECKS", "BIRD_EVENTS", "FEED_EVENTS", "HOUSE_SENSORS", "OUTSIDE_WEATHER"], formula: "Water 20%+ below the 3 days before; deaths double the week's average and 0.1%+ of birds; feed 25%+ below the 3 days before; a hot day with losses above average. A prompt to check, never a diagnosis.", version: 1 },
  { id: "losses_on_hot_days", name: "Losses on hot days compared with other days", level: "STATISTICAL", unit: "deaths per 1,000 birds per day", inputs: ["BIRD_EVENTS", "HOUSE_SENSORS", "OUTSIDE_WEATHER"], formula: "Average daily deaths per 1,000 live birds on hot days, and on other days of the same flock. An association to look into, not a cause: age, density, ventilation and disease also differ between days.", version: 1 },
]);

export const METRIC_IDS = METRICS.map((m) => m.id);
export const metric = (id) => METRICS.find((m) => m.id === id) ?? null;

/** Checks the catalogue against itself: every metric uses known datasets and a known level. Used by the tests. */
export function catalogueProblems() {
  const ids = new Set(DATASETS.map((d) => d.id));
  const problems = [];
  for (const d of DATASETS) if (!d.grain || !d.keys?.length || !d.tables?.length) problems.push(`${d.id}: grain, keys and tables are required`);
  for (const m of METRICS) {
    if (!(m.level in LEVELS)) problems.push(`${m.id}: unknown level ${m.level}`);
    for (const i of m.inputs) if (!ids.has(i)) problems.push(`${m.id}: unknown dataset ${i}`);
    if (!m.formula || !Number.isInteger(m.version)) problems.push(`${m.id}: formula and version are required`);
  }
  if (new Set(METRIC_IDS).size !== METRIC_IDS.length) problems.push("Duplicate metric ids");
  return problems;
}
