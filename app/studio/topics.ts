// Presentation only. Access and publication rules stay with the server.
const topics = new Map<string, string>([
  ["FLOCK_POPULATION", "Flocks & growth"], ["BIRD_EVENTS", "Flocks & growth"],
  ["HEAD_COUNTS", "Flocks & growth"], ["WEIGHINGS", "Flocks & growth"],
  ["FLOCK_DAY", "Flocks & growth"], ["MORTALITY", "Health & welfare"],
  ["FEED", "Feed & water"], ["FEED_EVENTS", "Feed & water"],
  ["DAILY_CHECKS", "Daily operations"], ["HOUSE_SENSORS", "Climate & sensors"],
  ["OUTSIDE_WEATHER", "Climate & sensors"], ["SLAUGHTER", "Processing & logistics"],
  ["SALES", "Sales & expenses"],
]);

export function topicFor(key: string) {
  return topics.get(key) ?? "Other records";
}
