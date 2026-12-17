// What finishing farm setup fills in elsewhere (owner, 17 Dec 2026: "the information taken from onboarding should
// autopopulate their account"). Only empty settings are filled: an answer never overwrites something the farm set itself.
// Pure, so tested.

/** Approximate parish centres (degrees), only a starting pin for weather and heat warnings until the farm drags it. */
export const PARISH_CENTRES = Object.freeze({
  "Christ Church": [13.0727, -59.5310], "Saint Andrew": [13.2350, -59.5680], "Saint George": [13.1400, -59.5530],
  "Saint James": [13.1950, -59.6200], "Saint John": [13.1700, -59.4900], "Saint Joseph": [13.2010, -59.5300],
  "Saint Lucy": [13.2950, -59.6150], "Saint Michael": [13.1060, -59.6000], "Saint Peter": [13.2500, -59.6150],
  "Saint Philip": [13.1150, -59.4700], "Saint Thomas": [13.1800, -59.5850],
});

const blank = (value) => value == null || String(value).trim() === "";

/** The farm preferences to set from a finished setup, given the farm's current ones. Returns [{ key, value }]. */
export function preferencesFromSetup(profile, existing = {}) {
  const out = [];
  const centre = String(profile?.country ?? "").trim().toLowerCase() === "barbados" ? PARISH_CENTRES[profile?.parish] : undefined;
  if (centre && blank(existing.weather_latitude) && blank(existing.weather_longitude)) {
    out.push({ key: "weather_latitude", value: centre[0].toFixed(4) }, { key: "weather_longitude", value: centre[1].toFixed(4) });
    if (blank(existing.weather_location_name)) {
      out.push({ key: "weather_location_name", value: [profile.community, profile.parish].map((s) => String(s ?? "").trim()).filter(Boolean).join(", ").slice(0, 120) });
    }
  }
  const breeds = [...new Set((profile?.flocks ?? []).map((f) => String(f?.breed ?? "").trim()).filter(Boolean).map((b) => b.toLowerCase()))];
  if (breeds.length === 1 && blank(existing.default_breed)) {
    out.push({ key: "default_breed", value: (profile.flocks.find((f) => String(f.breed).trim().toLowerCase() === breeds[0]).breed.trim()).slice(0, 120) });
  }
  return out;
}
