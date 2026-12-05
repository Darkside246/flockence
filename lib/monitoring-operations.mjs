// Directive §48 (Farm monitoring workspace). /cameras and /devices are grouped under one sub-navigation, with a view
// for each kind of thing being monitored. Nothing here connects to a camera or device, changes one, or invents a
// state: connection states come from what the farm's services report, with the time they last reported.

/** The §48 views, in order, each pointing at the section that shows it. */
export const MONITORING_OPERATIONS = [
  { key: "cameras", label: "Cameras", href: "/devices#cameras" },
  { key: "live", label: "Live streams", href: "/cameras#live" },
  { key: "stills", label: "Still images", href: "/cameras#stills" },
  { key: "recordings", label: "Recordings", href: "/cameras#recordings" },
  { key: "vision", label: "Farm Vision", href: "/cameras#vision" },
  { key: "smart-devices", label: "Smart devices", href: "/devices#smart-devices" },
  { key: "sensors", label: "Sensors", href: "/devices#sensors" },
  { key: "gateways", label: "Gateways", href: "/devices#gateways" },
  { key: "environment", label: "Environmental readings", href: "/devices#environment" },
];

/** The camera page's views, opened from the monitoring menu by #hash (or ?tab= from older links). */
export const CAMERA_TABS = ["live", "stills", "recordings", "vision"];

/** Which camera tab a link opens: ?tab= (older links, such as the daily Vision email) or #tab. Null keeps the current one. */
export function cameraTabForLocation(search, hash) {
  const fromQuery = new URLSearchParams(String(search ?? "")).get("tab");
  const fromHash = String(hash ?? "").replace(/^#/, "");
  return [fromHash, fromQuery].find((t) => CAMERA_TABS.includes(t)) ?? null;
}

/** A gateway's readings are stale after five minutes without a report (the rule /devices already used). */
export const STALE_AFTER_MS = 5 * 60_000;

/**
 * A gateway's connection state from the time it last reported, never assumed: "waiting" before its first report,
 * "reporting" within five minutes, "stale" after that.
 */
export function gatewayConnection(observedAt, now) {
  const t = Date.parse(String(observedAt ?? ""));
  if (!Number.isFinite(t)) return { state: "waiting", label: "Waiting for the first readings", observedAt: null };
  const stale = Number(now) - t > STALE_AFTER_MS;
  return { state: stale ? "stale" : "reporting", label: stale ? "Not reporting; readings are stale" : "Reporting", observedAt: new Date(t).toISOString() };
}

/** Kinds that measure something (sensors) and kinds that are appliances (smart devices). */
export const SENSOR_KINDS = ["temperature", "humidity", "door", "leak"];
export const SMART_DEVICE_KINDS = ["switch", "power"];

/**
 * Every reading from every gateway, split into sensors and smart devices. Each row carries its gateway's name and the
 * time that gateway last reported, so no reading is shown without its timestamp.
 */
export function splitReadings(links, now) {
  const sensors = [], smartDevices = [];
  for (const link of Array.isArray(links) ? links : []) {
    const connection = gatewayConnection(link?.observedAt, now);
    for (const device of Array.isArray(link?.devices) ? link.devices : []) {
      const row = { key: `${link.id}:${device.id}`, gateway: link.name, connection, device };
      if (SENSOR_KINDS.includes(device.kind)) sensors.push(row);
      else if (SMART_DEVICE_KINDS.includes(device.kind)) smartDevices.push(row);
    }
  }
  return { sensors, smartDevices };
}

/** How old a measurement is, in words, for an environmental reading's "as of". */
export function readingAge(readAt, now) {
  const t = Date.parse(String(readAt ?? ""));
  if (!Number.isFinite(t)) return null;
  const minutes = Math.max(0, Math.round((Number(now) - t) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}
