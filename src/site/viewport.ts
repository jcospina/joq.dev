// Selects the site shell. App content responds independently to the space inside its window.
export const mobileViewport = "(width <= 1024px)";

/** Media for each shell's stylesheet (src/styles/shells/). Print falls to the desktop shell. */
export const mobileShellMedia = "screen and (width <= 1024px)";
export const desktopShellMedia = "not screen and (width <= 1024px)";
