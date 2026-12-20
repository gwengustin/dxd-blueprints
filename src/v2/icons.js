/* The music sources' line marks (Create your refuge, the music screen; also the design system page) */
const icon = (d) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const SOURCE_ICONS = {
  file: icon("M7 3h7l4 4v14H7zM14 3v4h4"),
  builtin: icon("M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"),
  none: icon("M5 5l14 14M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18"),
  // the apps: simple white line marks (not their logos)
  spotify: icon(
    "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M7 9.5c3.5-1 7-.6 10 1M7.8 12.6c2.8-.7 5.6-.4 8 .9M8.6 15.5c2-.5 4-.3 5.8.7",
  ),
  apple: icon(
    "M9 17V6l10-2v11M9 17a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M19 15a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0",
  ),
  ytmusic: icon(
    "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10M10.8 10v4l3.2-2z",
  ),
};
