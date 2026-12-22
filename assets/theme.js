/*
 * The app's look (the "Workbench" style): one muted blue for actions and the current place, warm
 * neutral grays, thin borders instead of shadows, small corner radii, and Inter.
 *
 * The pages use Tailwind class names; this redefines what those names mean, so the whole app changes
 * from here. indigo, violet, purple and blue all become the one blue; slate and gray become the neutral
 * grays; emerald, teal and green become one muted green. Load it right after the Tailwind script. tools/tailwind.config.js reuses it for local builds.
 */
(function (global) {
  "use strict";
  const blue = {
    50: "#F5F7FA", 100: "#E9EEF5", 200: "#D3DCE8", 300: "#A9BAD2", 400: "#6F8DBE", 500: "#3A67AF",
    600: "#2557A7", 700: "#1F4A8E", 800: "#1B3C6E", 900: "#172F55", 950: "#0F1E36"
  };
  const neutral = {
    50: "#F7F7F5", 100: "#F0F0ED", 200: "#E3E3DF", 300: "#CFCFCA", 400: "#A3A39E", 500: "#6E706B",
    600: "#55575A", 700: "#3F4144", 800: "#2B2D30", 900: "#1F2124", 950: "#121315"
  };
  // One muted green for "done" and "covered", in place of Tailwind's bright mint greens.
  const green = {
    50: "#F3F7F4", 100: "#E3EDE6", 200: "#C6DACD", 300: "#97BBA3", 400: "#5E9672", 500: "#3B7A52",
    600: "#2F6B45", 700: "#275A3A", 800: "#20492F", 900: "#1A3B27", 950: "#0E2016"
  };
  // Darker than Tailwind's own, so text in them (and white text on them) meets WCAG AA contrast.
  const amber = { 600: "#B45309", 700: "#92400E" };
  const rose = { 600: "#BE123C", 700: "#9F1239" };
  const orange = { 600: "#C2410C", 700: "#9A3412" };
  const theme = {
    theme: {
      extend: {
        colors: { indigo: blue, violet: blue, purple: blue, blue, slate: neutral, gray: neutral, emerald: green, teal: green, green, amber, rose, orange },
        fontFamily: { sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"] },
        borderRadius: { lg: "6px", xl: "8px", "2xl": "8px", "3xl": "10px" },
        // Flat: borders do the work. Overlays (menus, dialogs) keep a soft shadow so they read as on top.
        boxShadow: {
          xs: "none", sm: "none", DEFAULT: "none", md: "none", inner: "none",
          lg: "0 4px 16px rgba(31, 33, 36, 0.08)",
          xl: "0 8px 28px rgba(31, 33, 36, 0.12)",
          "2xl": "0 12px 40px rgba(31, 33, 36, 0.16)"
        }
      }
    }
  };
  global.OER_THEME = theme;
  if (global.tailwind) global.tailwind.config = theme;
})(typeof window !== "undefined" ? window : globalThis);
