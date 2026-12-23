/** How long ago, as a person would say it. */
export function ago(when: string | number): string {
  const at = typeof when === "number" ? when : Date.parse(when), m = Math.round((Date.now() - at) / 60_000), days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (days < 1) return m < 90 ? "1 hour ago" : `${Math.round(m / 60)} hours ago`;
  if (days === 1) return "yesterday";
  return new Date(at).toLocaleDateString("en", days < 7 ? { weekday: "long" } : { day: "numeric", month: "short" });
}
