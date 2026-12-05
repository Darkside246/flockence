// The photograph and words on the sign-in, sign-up, reset and partner pages (directive §35). Change them here: every
// auth page reads this one place. Photos must be the owner's own or properly licensed (public/brand/CREDITS.md).
// `images` are tried in order; the first that loads is shown (the owner's own photo first, licensed stock after).

export const AUTH_PHOTO = {
  images: ["/brand/hen-dusk.jpg", "/brand/hen-chicks.jpg"],
  /** Large line over the photo on wide screens. */
  headline: "One farm. One connected intelligence.",
  /** One or two sentences under the headline. */
  text: "Manage every flock, every feed bag and every production record from one connected agricultural workspace.",
  /** A short line about what the photo shows, at the foot of the photo. */
  caption: "Hen and chicks in the farmyard",
} as const;
