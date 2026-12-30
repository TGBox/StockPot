import { useEffect, useState } from 'react';

export const THEMES = [
  { id: 'kraeutergarten', name: 'Kräutergarten', description: 'Warm und rund' },
  { id: 'blaubeere', name: 'Blaubeere', description: 'Verspielt und weich' },
  { id: 'rote-bete', name: 'Rote Bete', description: 'Klassisch wie ein Kochbuch' },
  { id: 'zitrone', name: 'Zitrone', description: 'Hell und kräftig' },
  { id: 'meersalz', name: 'Meersalz', description: 'Klar und ruhig' },
  { id: 'schiefer', name: 'Schiefer', description: 'Schlicht und kantig' },
] as const;
export type ThemeId = (typeof THEMES)[number]['id'];

export const MODES = [
  { id: 'light', name: 'Hell' },
  { id: 'dark', name: 'Dunkel' },
  { id: 'system', name: 'Wie Gerät' },
] as const;
export type Mode = (typeof MODES)[number]['id'];

export interface Appearance {
  theme: ThemeId;
  mode: Mode;
}

export const APPEARANCE_KEY = 'stockpot.appearance.v1';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function load(): Appearance {
  let stored: Partial<Appearance> | null = null;
  try {
    stored = JSON.parse(
      localStorage.getItem(APPEARANCE_KEY) ?? 'null',
    ) as Partial<Appearance> | null;
  } catch {
    // Unreadable settings fall back to the defaults below.
  }
  return {
    theme: THEMES.find(({ id }) => id === stored?.theme)?.id ?? 'kraeutergarten',
    mode: MODES.find(({ id }) => id === stored?.mode)?.id ?? 'system',
  };
}

export function useAppearance() {
  const [appearance, setAppearance] = useState(load);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(DARK_QUERY).matches);
  const dark = appearance.mode === 'dark' || (appearance.mode === 'system' && systemDark);

  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY);
    const update = () => setSystemDark(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = appearance.theme;
    root.dataset.scheme = dark ? 'dark' : 'light';
    const color = getComputedStyle(root).getPropertyValue('--wall').trim();
    if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [appearance.theme, dark]);

  function change(next: Partial<Appearance>) {
    const merged = { ...appearance, ...next };
    setAppearance(merged);
    try {
      localStorage.setItem(APPEARANCE_KEY, JSON.stringify(merged));
    } catch {
      // The choice then lasts until the app is closed.
    }
  }

  return { appearance, dark, change };
}
