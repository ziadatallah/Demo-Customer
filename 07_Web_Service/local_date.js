// The calendar day on this computer (owner, 11 December 2026: an evening export in Ohio was dated the next day,
// because dates were taken in UTC). Installed apps run on the user's computer, so this is the user's day; a hosted
// site uses its server's time zone.
export function localDay(date = new Date()) {
  const z = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${z(date.getMonth() + 1)}-${z(date.getDate())}`;
}
