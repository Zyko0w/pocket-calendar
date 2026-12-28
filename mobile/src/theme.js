import { createContext, useContext } from 'react';

/* Mêmes jetons que la version Windows (desktop/web/styles.css), communs aux logiciels Pocket :
   aplats, filets fins, titres en Archivo Black, texte en Inter, heures en JetBrains Mono.
   `accent` sert aux fonds, `accentText` aux textes et aux icônes. */
export const palettes = {
  light: {
    dark: false,
    bg: '#FFFFFF', surface: '#FAFAFC', surface2: '#F1F1F5', surface3: '#E7E7EE', input: '#FFFFFF',
    ink: '#111118', muted: '#5B5B6A', line: '#E1E1E8', lineStrong: '#CFCFD8', grid: '#EDEDF2',
    accent: '#0A7A50', accentText: '#08613F', onAccent: '#FFFFFF', danger: '#B91C1C', ok: '#13703A', warn: '#8A5300',
    cat: { cours: '#2F6AF5', sae: '#8250E6', rendu: '#DC3049', eval: '#C96A00', stage: '#0B859C', perso: '#C2389B' },
    mix: 0.10, mixPast: 0.04, onLive: '#FFFFFF', liveDepth: 0.12,
  },
  dark: {
    dark: true,
    bg: '#050507', surface: '#0C0C10', surface2: '#15151B', surface3: '#1E1E26', input: '#09090D',
    ink: '#F4F4F7', muted: '#9B9BAA', line: '#25252D', lineStrong: '#34343E', grid: '#19191F',
    accent: '#0B8457', accentText: '#62E0A9', onAccent: '#FFFFFF', danger: '#F87171', ok: '#3DDC97', warn: '#F5B83D',
    cat: { cours: '#5B9BFF', sae: '#B08CFF', rendu: '#FF7385', eval: '#FFA045', stage: '#35C4DC', perso: '#EE7FCB' },
    mix: 0.15, mixPast: 0.06, onLive: '#08080B', liveDepth: 0,
  },
};

export const fonts = {
  display: 'ArchivoBlack_400Regular',
  mono: 'JetBrainsMono_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
};

/** Mélange une couleur hex avec le fond, comme color-mix() côté web. */
export function tint(hex, amount, base) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = p(hex), [r2, g2, b2] = p(base);
  const m = (a, b) => Math.round(a * amount + b * (1 - amount)).toString(16).padStart(2, '0');
  return `#${m(r1, r2)}${m(g1, g2)}${m(b1, b2)}`;
}

/** Couleur de texte lisible dérivée d'un calque (72 % calque, 28 % encre). */
export const catInk = (t, c) => tint(c, 0.72, t.ink);
/** Fond d'un bloc en cours : couleur pleine, un peu assombrie en clair. */
export const liveBg = (t, c) => (t.liveDepth ? tint(c, 1 - t.liveDepth, '#000000') : c);

export const ThemeContext = createContext(palettes.light);
export const useTheme = () => useContext(ThemeContext);
