export const farmPreferenceKeys = [
  "default_feed_bag_price",
  "default_chick_cost",
  "default_slaughter_cost",
  "weather_location_name",
  "weather_latitude",
  "weather_longitude",
  // Feed defaults: the farm's usual bag size (kg), how feed is usually counted out (BAG, KG, LB or MEASURE),
  // the feed-in-store warning level in days, and the usual breed pre-filled on new flocks.
  "default_bag_kg",
  "feed_record_method",
  "feed_low_days",
  "default_breed",
  // Dashboard choices: sections and cameras the owner hid (JSON lists; everything shows until hidden).
  "dashboard_hidden",
  "dashboard_cameras_hidden",
];

/** A JSON list of up to 50 short names, as the dashboard choices are stored. */
export function isNameList(value: string) {
  try {
    const list = JSON.parse(value);
    return Array.isArray(list) && list.length <= 50 && list.every((x) => typeof x === "string" && x.length > 0 && x.length <= 120);
  } catch { return false; }
}

const keys = new Set(farmPreferenceKeys);

export function isFarmPreferenceKey(key: unknown): key is string {
  return typeof key === "string" && keys.has(key);
}
