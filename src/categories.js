// De zes aandachtsgebieden. Dezelfde sleutels worden gebruikt in de tabel assessments
// (één kolom per gebied, waarde 1-5) en in tips.category_tag. Eén plek, zodat Home en
// Progress hetzelfde gebied hetzelfde noemen. ("repair" is een tip-categorie voor de
// First Aid Kit en hoort bewust niet bij het profiel.)
export const CATEGORIES = [
  { key: "attentiveness", label: "Attentiveness", icon: "eye" },
  { key: "gestures",      label: "Gestures",      icon: "gift" },
  { key: "presence",      label: "Presence",      icon: "phoneOff" },
  { key: "awareness",     label: "Awareness",     icon: "calendar" },
  { key: "priority",      label: "Priority",      icon: "star" },
  { key: "appreciation",  label: "Appreciation",  icon: "heart" },
];

export function categoryByKey(key) {
  return CATEGORIES.find((c) => c.key === key) || null;
}

// Hoe een gebied in het profiel staat: "growth" (laagste gebied of 1-2), "strength" (4-5)
// of "steady" (3). Bewust geen oordeel over de relatie: het profiel is een zelfbeoordeling.
export function standingOf(assessment, key) {
  const value = assessment?.[key];
  if (!value) return null;
  const lowest = Math.min(...CATEGORIES.map((c) => assessment[c.key] || 5));
  if (value <= 2 || (value === lowest && value <= 3)) return { value, kind: "growth" };
  if (value >= 4) return { value, kind: "strength" };
  return { value, kind: "steady" };
}
