const key = "konseling-theme";

export const themeScript = `(function(){try{var t=localStorage.getItem('${key}');document.documentElement.dataset.theme=t==='light'||t==='dark'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch(e){document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}})();`;

export function isDarkTheme() {
  return document.documentElement.dataset.theme === "dark";
}

export function toggleTheme() {
  const theme = isDarkTheme() ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(key, theme);
  } catch {
    // The toggle still works when browser storage is blocked.
  }
}

export function subscribeTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  const media = matchMedia("(prefers-color-scheme: dark)");
  const update = () => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(key);
    } catch {}
    document.documentElement.dataset.theme =
      saved === "light" || saved === "dark"
        ? saved
        : media.matches
          ? "dark"
          : "light";
  };
  const storage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) update();
  };
  media.addEventListener("change", update);
  window.addEventListener("storage", storage);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", update);
    window.removeEventListener("storage", storage);
  };
}
