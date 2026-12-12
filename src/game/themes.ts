import { OrbElement, ThemeId, ThemeSpec } from './types';

export interface OrbVisualSpec {
  id: OrbElement;
  label: string;
  highlight: string;
  core: string;
  mid: string;
  rim: string;
  glow: string;
  arcColor: string;
}

export const ORB_VISUALS: Record<OrbElement, OrbVisualSpec> = {
  ruby: {
    id: 'ruby',
    label: 'Ruby Fire',
    highlight: '#ffd8d2',
    core: '#ff5263',
    mid: '#c81d3d',
    rim: '#5c071b',
    glow: 'rgba(255, 78, 98, 0.55)',
    arcColor: '#ff7b89',
  },
  sapphire: {
    id: 'sapphire',
    label: 'Sapphire Ice',
    highlight: '#d6f7ff',
    core: '#35c6ff',
    mid: '#1265d6',
    rim: '#07225e',
    glow: 'rgba(53, 198, 255, 0.55)',
    arcColor: '#7be0ff',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Plasma',
    highlight: '#d9ffea',
    core: '#2ce895',
    mid: '#0c8e58',
    rim: '#053a24',
    glow: 'rgba(44, 232, 149, 0.52)',
    arcColor: '#7dffbe',
  },
  topaz: {
    id: 'topaz',
    label: 'Topaz Volt',
    highlight: '#fff5cc',
    core: '#ffc93c',
    mid: '#d47c08',
    rim: '#592c02',
    glow: 'rgba(255, 201, 60, 0.55)',
    arcColor: '#ffe078',
  },
  amethyst: {
    id: 'amethyst',
    label: 'Amethyst Void',
    highlight: '#f1d6ff',
    core: '#bd6bff',
    mid: '#6e24c9',
    rim: '#2d0b5c',
    glow: 'rgba(189, 107, 255, 0.55)',
    arcColor: '#d9a1ff',
  },
};

export const THEMES: Record<ThemeId, ThemeSpec> = {
  cosmic_nebula: {
    id: 'cosmic_nebula',
    name: 'Cosmic Nebula',
    tagline: 'Deep astral observatory & silver astrolabe',
    cost: 0,
    bgOuter: '#060914',
    bgInner: '#121a36',
    bgAccent: '#1c2b59',
    surface: 'rgba(13, 19, 38, 0.92)',
    surfaceBorder: 'rgba(126, 168, 255, 0.22)',
    accent: '#60b6ff',
    accentSoft: 'rgba(96, 182, 255, 0.16)',
    coreInner: '#e8f7ff',
    coreMid: '#4f9eff',
    coreOuter: '#1c3e8f',
    ringColor: 'rgba(136, 184, 255, 0.34)',
    dangerColor: '#ff5568',
    gridColor: 'rgba(124, 168, 255, 0.08)',
    starTint: '#cfe2ff',
  },
  solar_forge: {
    id: 'solar_forge',
    name: 'Solar Forge',
    tagline: 'Volcanic brass crucible & molten corona',
    cost: 120,
    bgOuter: '#120807',
    bgInner: '#2c130d',
    bgAccent: '#4a1f10',
    surface: 'rgba(30, 14, 11, 0.92)',
    surfaceBorder: 'rgba(255, 168, 88, 0.25)',
    accent: '#ff9b42',
    accentSoft: 'rgba(255, 155, 66, 0.18)',
    coreInner: '#fff4d1',
    coreMid: '#ff8a2b',
    coreOuter: '#992c0a',
    ringColor: 'rgba(255, 179, 102, 0.34)',
    dangerColor: '#ff4252',
    gridColor: 'rgba(255, 164, 84, 0.09)',
    starTint: '#ffe1bd',
  },
  cyber_matrix: {
    id: 'cyber_matrix',
    name: 'Cyber Matrix',
    tagline: 'Precision vector lattice & jade resonance',
    cost: 220,
    bgOuter: '#050f0d',
    bgInner: '#0a241f',
    bgAccent: '#0f3b31',
    surface: 'rgba(8, 25, 22, 0.92)',
    surfaceBorder: 'rgba(64, 232, 180, 0.24)',
    accent: '#2ee6a8',
    accentSoft: 'rgba(46, 230, 168, 0.16)',
    coreInner: '#e0fff6',
    coreMid: '#21d49b',
    coreOuter: '#095c44',
    ringColor: 'rgba(68, 232, 184, 0.34)',
    dangerColor: '#ff5266',
    gridColor: 'rgba(64, 232, 180, 0.09)',
    starTint: '#c2ffea',
  },
  royal_obsidian: {
    id: 'royal_obsidian',
    name: 'Royal Obsidian Gold',
    tagline: 'Burnished champagne gold & onyx vault',
    cost: 350,
    bgOuter: '#09080d',
    bgInner: '#1b1721',
    bgAccent: '#2e241b',
    surface: 'rgba(20, 17, 24, 0.94)',
    surfaceBorder: 'rgba(232, 191, 106, 0.3)',
    accent: '#ecc268',
    accentSoft: 'rgba(236, 194, 104, 0.16)',
    coreInner: '#fff9e0',
    coreMid: '#e6b44c',
    coreOuter: '#6e490d',
    ringColor: 'rgba(236, 194, 104, 0.36)',
    dangerColor: '#ff4f64',
    gridColor: 'rgba(236, 194, 104, 0.09)',
    starTint: '#ffefc7',
  },
};

export const THEME_LIST: ThemeSpec[] = [
  THEMES.cosmic_nebula,
  THEMES.solar_forge,
  THEMES.cyber_matrix,
  THEMES.royal_obsidian,
];

export const BOOSTER_COSTS = {
  black_hole: 55,
  transmute: 65,
  time_freeze: 45,
} as const;
