export function isStandaloneDisplayMode(displayModeMatches: boolean, legacyIosStandalone: boolean): boolean {
  return displayModeMatches || legacyIosStandalone;
}

export function readStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isStandaloneDisplayMode(window.matchMedia("(display-mode: standalone)").matches, standalone);
}

export function subscribeToStandaloneDisplayMode(onChange: (standalone: boolean) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const media = window.matchMedia("(display-mode: standalone)");
  const update = () => {
    const legacyIosStandalone = typeof navigator !== "undefined" && (navigator as Navigator & { standalone?: boolean }).standalone === true;
    onChange(isStandaloneDisplayMode(media.matches, legacyIosStandalone));
  };
  update();
  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }
  media.addListener(update);
  return () => media.removeListener(update);
}
