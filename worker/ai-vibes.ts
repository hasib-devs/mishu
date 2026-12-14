/** Mood palette shared by the hourly letter and the link-send chithi. */
export const VIBES = [
  "friendly",
  "sweet",
  "cute",
  "lovely",
  "motivational",
  "morning vibe",
  "midnight vibe",
  "inspirational",
  "career",
  "funny",
  "charming",
  "wise",
  "positive",
  "playful",
  "chatty",
  "childish",
  "magical",
  "mature",
] as const;

export type Vibe = (typeof VIBES)[number];

export function pickVibe(): Vibe {
  return VIBES[Math.floor(Math.random() * VIBES.length)] ?? VIBES[0];
}
