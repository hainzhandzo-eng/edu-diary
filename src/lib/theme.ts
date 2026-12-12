export type ThemePresetId =
  | 'crimson'
  | 'manga-noir'
  | 'cyber-blue'
  | 'emerald'
  | 'amethyst'
  | 'manga-paper'
  | 'oled-black'
  | 'gold-obsidian'
  | 'sakura-night'
  | 'nord-frost'
  | 'sunset-synth'
  | 'daylight-clean';

export type WallpaperId =
  | 'none'
  | 'halftone'
  | 'grid-cyber'
  | 'mesh-aurora'
  | 'dots-minimal'
  | 'stripes-diagonal'
  | 'manga-tokyo'
  | 'manga-moon'
  | 'manga-panels'
  | 'meme-cat'
  | 'meme-fine'
  | 'meme-brain'
  | 'custom';

export type EffectId =
  | 'none'
  | 'rain'
  | 'embers'
  | 'sakura'
  | 'dvd'
  | 'meme-matrix'
  | 'stars'
  | 'snow'
  | 'neural'
  | 'fireflies';

export type SurfaceMode = 'solid' | 'glass';
export type CornerMode = 'manga' | 'standard' | 'soft';
export type ScaleMode = 'compact' | 'normal' | 'large';
export type BlurMode = 'none' | 'low' | 'medium';
export type FontFamilyMode = 'system' | 'mono' | 'serif' | 'rounded';
export type CardStyleMode = 'default' | 'glow' | 'outlined' | 'elevated';
export type NavStyleMode = 'bar' | 'island' | 'compact';
export type EffectDensityMode = 'low' | 'medium' | 'high';

export interface UiSettings {
  theme: ThemePresetId;
  customAccent: string | null;
  wallpaper: WallpaperId;
  customWallpaperDataUrl: string | null;
  wallpaperDim: number; // 35..90 (%)
  wallpaperBlur: BlurMode;
  liveWallpaper: boolean; // GPU-only Ken Burns drift
  surface: SurfaceMode;
  corners: CornerMode;
  scale: ScaleMode;
  effect: EffectId;
  smoothUi: boolean;
  // Новые настройки
  fontFamily: FontFamilyMode;
  cardStyle: CardStyleMode;
  navStyle: NavStyleMode;
  effectDensity: EffectDensityMode;
  highContrast: boolean;
  ecoMode: boolean;
}

export interface ThemePreset {
  id: ThemePresetId;
  label: string;
  isLight: boolean;
  bgPrimary: string;
  bgSurface: string;
  bgElevated: string;
  borderColor: string;
  accentPrimary: string;
  accentBright: string;
  accentMuted: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'crimson',
    label: 'Чёрно-красная',
    isLight: false,
    bgPrimary: '#0B0B0D',
    bgSurface: '#141418',
    bgElevated: '#1D1D24',
    borderColor: '#2B2B36',
    accentPrimary: '#D91E2A',
    accentBright: '#EF233C',
    accentMuted: '#4A1117',
    textPrimary: '#F8F9FA',
    textSecondary: '#B8BCC8',
    textMuted: '#7C8192',
  },
  {
    id: 'oled-black',
    label: 'OLED Чёрный',
    isLight: false,
    bgPrimary: '#000000',
    bgSurface: '#08080A',
    bgElevated: '#121216',
    borderColor: '#24242C',
    accentPrimary: '#EF233C',
    accentBright: '#FF4D62',
    accentMuted: '#3B0D14',
    textPrimary: '#FFFFFF',
    textSecondary: '#C4C4D0',
    textMuted: '#7A7A8A',
  },
  {
    id: 'manga-noir',
    label: 'Манга Нуар',
    isLight: false,
    bgPrimary: '#070708',
    bgSurface: '#111114',
    bgElevated: '#1B1B20',
    borderColor: '#3A3A44',
    accentPrimary: '#E11D48',
    accentBright: '#FB7185',
    accentMuted: '#3F101D',
    textPrimary: '#FFFFFF',
    textSecondary: '#D4D4DC',
    textMuted: '#8B8B99',
  },
  {
    id: 'cyber-blue',
    label: 'Неон Токио',
    isLight: false,
    bgPrimary: '#070B14',
    bgSurface: '#0F1626',
    bgElevated: '#172238',
    borderColor: '#253552',
    accentPrimary: '#2563EB',
    accentBright: '#60A5FA',
    accentMuted: '#172554',
    textPrimary: '#F1F5F9',
    textSecondary: '#B6C5DC',
    textMuted: '#7488A6',
  },
  {
    id: 'emerald',
    label: 'Изумруд',
    isLight: false,
    bgPrimary: '#07100D',
    bgSurface: '#0E1C17',
    bgElevated: '#162922',
    borderColor: '#234036',
    accentPrimary: '#059669',
    accentBright: '#34D399',
    accentMuted: '#064E3B',
    textPrimary: '#ECFDF5',
    textSecondary: '#A7C7BA',
    textMuted: '#6B9080',
  },
  {
    id: 'amethyst',
    label: 'Аметист',
    isLight: false,
    bgPrimary: '#0D0914',
    bgSurface: '#161022',
    bgElevated: '#211833',
    borderColor: '#362852',
    accentPrimary: '#9333EA',
    accentBright: '#C084FC',
    accentMuted: '#3B0764',
    textPrimary: '#FAF5FF',
    textSecondary: '#C8B8DB',
    textMuted: '#8C7BA3',
  },
  {
    id: 'gold-obsidian',
    label: 'Золото',
    isLight: false,
    bgPrimary: '#0B0A08',
    bgSurface: '#15130E',
    bgElevated: '#211D15',
    borderColor: '#3A3222',
    accentPrimary: '#D97706',
    accentBright: '#FBBF24',
    accentMuted: '#452808',
    textPrimary: '#FEFCE8',
    textSecondary: '#D6CEB8',
    textMuted: '#8E846C',
  },
  {
    id: 'sakura-night',
    label: 'Ночная Сакура',
    isLight: false,
    bgPrimary: '#110910',
    bgSurface: '#1C111B',
    bgElevated: '#2A1A28',
    borderColor: '#452A42',
    accentPrimary: '#DB2777',
    accentBright: '#F472B6',
    accentMuted: '#4D112F',
    textPrimary: '#FDF2F8',
    textSecondary: '#D9B8CC',
    textMuted: '#99758B',
  },
  {
    id: 'nord-frost',
    label: 'Скандинавия',
    isLight: false,
    bgPrimary: '#1D222B',
    bgSurface: '#252B37',
    bgElevated: '#2E3645',
    borderColor: '#3E485C',
    accentPrimary: '#0EA5E9',
    accentBright: '#38BDF8',
    accentMuted: '#12344D',
    textPrimary: '#ECEFF4',
    textSecondary: '#C4CDDC',
    textMuted: '#8694AB',
  },
  {
    id: 'sunset-synth',
    label: 'Закат Synth',
    isLight: false,
    bgPrimary: '#120816',
    bgSurface: '#1D0E24',
    bgElevated: '#2B1636',
    borderColor: '#482559',
    accentPrimary: '#EA580C',
    accentBright: '#FB923C',
    accentMuted: '#4C1B0A',
    textPrimary: '#FFF7ED',
    textSecondary: '#D8BFE3',
    textMuted: '#987BA6',
  },
  {
    id: 'manga-paper',
    label: 'Манга-лист',
    isLight: true,
    bgPrimary: '#F3F1EA',
    bgSurface: '#FFFFFF',
    bgElevated: '#EAE6DC',
    borderColor: '#26262C',
    accentPrimary: '#C81E2B',
    accentBright: '#E11D48',
    accentMuted: '#FDE8EA',
    textPrimary: '#111114',
    textSecondary: '#44444F',
    textMuted: '#727280',
  },
  {
    id: 'daylight-clean',
    label: 'Светлая',
    isLight: true,
    bgPrimary: '#F1F5F9',
    bgSurface: '#FFFFFF',
    bgElevated: '#E2E8F0',
    borderColor: '#CBD5E1',
    accentPrimary: '#2563EB',
    accentBright: '#3B82F6',
    accentMuted: '#DBEAFE',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
  },
];

export interface WallpaperOption {
  id: WallpaperId;
  label: string;
  category: 'base' | 'css' | 'manga' | 'meme';
  fullUrl?: string;
  thumbUrl?: string;
}

export const WALLPAPER_OPTIONS: WallpaperOption[] = [
  { id: 'none', label: 'Без обоев', category: 'base' },
  { id: 'halftone', label: 'Скринтон (CSS)', category: 'css' },
  { id: 'grid-cyber', label: 'Кибер-сетка', category: 'css' },
  { id: 'mesh-aurora', label: 'Сияние (CSS)', category: 'css' },
  { id: 'dots-minimal', label: 'Точки (CSS)', category: 'css' },
  { id: 'stripes-diagonal', label: 'Диагональ (CSS)', category: 'css' },
  {
    id: 'manga-tokyo',
    label: 'Токийский дождь',
    category: 'manga',
    fullUrl: '/wallpapers/manga-tokyo.webp',
    thumbUrl: '/wallpapers/manga-tokyo-thumb.webp',
  },
  {
    id: 'manga-moon',
    label: 'Красная луна',
    category: 'manga',
    fullUrl: '/wallpapers/manga-moon.webp',
    thumbUrl: '/wallpapers/manga-moon-thumb.webp',
  },
  {
    id: 'manga-panels',
    label: 'Панели и тушь',
    category: 'manga',
    fullUrl: '/wallpapers/manga-panels.webp',
    thumbUrl: '/wallpapers/manga-panels-thumb.webp',
  },
  {
    id: 'meme-cat',
    label: 'Кот в 3 ночи',
    category: 'meme',
    fullUrl: '/wallpapers/meme-cat.webp',
    thumbUrl: '/wallpapers/meme-cat-thumb.webp',
  },
  {
    id: 'meme-fine',
    label: 'Всё норм 🔥',
    category: 'meme',
    fullUrl: '/wallpapers/meme-fine.webp',
    thumbUrl: '/wallpapers/meme-fine-thumb.webp',
  },
  {
    id: 'meme-brain',
    label: 'Мегамозг',
    category: 'meme',
    fullUrl: '/wallpapers/meme-brain.webp',
    thumbUrl: '/wallpapers/meme-brain-thumb.webp',
  },
];

export interface VibePreset {
  id: string;
  label: string;
  patch: Partial<UiSettings>;
}

export const VIBE_PRESETS: VibePreset[] = [
  {
    id: 'oled-eco',
    label: 'OLED Эко',
    patch: {
      theme: 'oled-black',
      customAccent: null,
      wallpaper: 'none',
      effect: 'none',
      surface: 'solid',
      cardStyle: 'outlined',
      corners: 'standard',
      navStyle: 'bar',
      fontFamily: 'system',
      ecoMode: true,
    },
  },
  {
    id: 'cyber-neural',
    label: 'Кибер-нейро',
    patch: {
      theme: 'amethyst',
      customAccent: null,
      wallpaper: 'grid-cyber',
      effect: 'neural',
      effectDensity: 'medium',
      surface: 'glass',
      cardStyle: 'glow',
      corners: 'soft',
      navStyle: 'island',
      fontFamily: 'mono',
      ecoMode: false,
      smoothUi: true,
    },
  },
  {
    id: 'cozy-nord',
    label: 'Уютный Nord',
    patch: {
      theme: 'nord-frost',
      customAccent: null,
      wallpaper: 'mesh-aurora',
      effect: 'snow',
      effectDensity: 'low',
      surface: 'glass',
      cardStyle: 'elevated',
      corners: 'soft',
      navStyle: 'island',
      fontFamily: 'rounded',
      ecoMode: false,
      smoothUi: true,
    },
  },
  {
    id: 'daylight-min',
    label: 'Светлый день',
    patch: {
      theme: 'daylight-clean',
      customAccent: null,
      wallpaper: 'dots-minimal',
      effect: 'none',
      surface: 'solid',
      cardStyle: 'elevated',
      corners: 'soft',
      navStyle: 'bar',
      fontFamily: 'system',
      ecoMode: false,
      smoothUi: true,
    },
  },
];

export const DEFAULT_UI_SETTINGS: UiSettings = {
  theme: 'crimson',
  customAccent: null,
  wallpaper: 'none',
  customWallpaperDataUrl: null,
  wallpaperDim: 68,
  wallpaperBlur: 'none',
  liveWallpaper: false,
  surface: 'solid',
  corners: 'standard',
  scale: 'normal',
  effect: 'none',
  smoothUi: false,
  fontFamily: 'system',
  cardStyle: 'default',
  navStyle: 'bar',
  effectDensity: 'medium',
  highContrast: false,
  ecoMode: false,
};

const STORAGE_KEY = 'edu_diary_ui_settings_v1';
const CHANGE_EVENT = 'edu-diary-ui-settings-changed';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return [217, 30, 42];
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [217, 30, 42];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(r1 + (r2 - r1) * w, g1 + (g2 - g1) * w, b1 + (b2 - b1) * w);
}

export function loadUiSettings(): UiSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_UI_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UiSettings>;
    return {
      ...DEFAULT_UI_SETTINGS,
      ...parsed,
      wallpaperDim:
        typeof parsed.wallpaperDim === 'number'
          ? Math.max(35, Math.min(90, parsed.wallpaperDim))
          : DEFAULT_UI_SETTINGS.wallpaperDim,
    };
  } catch {
    return { ...DEFAULT_UI_SETTINGS };
  }
}

export function saveUiSettings(next: UiSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    try {
      const fallback: UiSettings = {
        ...next,
        wallpaper: next.wallpaper === 'custom' ? 'none' : next.wallpaper,
        customWallpaperDataUrl: null,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
    } catch {
      // ignore
    }
  }
  applyUiSettings(next);
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
}

export function subscribeUiSettings(cb: (s: UiSettings) => void): () => void {
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<UiSettings>;
    cb(custom.detail ?? loadUiSettings());
  };
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}

export function getActivePreset(settings: UiSettings): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === settings.theme) ?? THEME_PRESETS[0];
}

export function applyUiSettings(settings: UiSettings): void {
  const root = document.documentElement;
  const preset = getActivePreset(settings);

  const accentPrimary = settings.customAccent || preset.accentPrimary;
  const accentBright = settings.customAccent
    ? mixHex(settings.customAccent, '#FFFFFF', 0.22)
    : preset.accentBright;
  const accentMuted = settings.customAccent
    ? mixHex(settings.customAccent, preset.bgPrimary, preset.isLight ? 0.84 : 0.72)
    : preset.accentMuted;

  const [ar, ag, ab] = hexToRgb(accentPrimary);
  const [sr, sg, sb] = hexToRgb(preset.bgSurface);
  const [er, eg, eb] = hexToRgb(preset.bgElevated);

  const effectiveSurface = settings.ecoMode ? 'solid' : settings.surface;
  const surfaceAlpha = effectiveSurface === 'glass' ? (preset.isLight ? 0.8 : 0.76) : 1;
  const elevatedAlpha = effectiveSurface === 'glass' ? (preset.isLight ? 0.86 : 0.82) : 1;

  root.style.setProperty('--bg-primary', preset.bgPrimary);
  root.style.setProperty('--bg-surface', `rgba(${sr}, ${sg}, ${sb}, ${surfaceAlpha})`);
  root.style.setProperty('--bg-elevated', `rgba(${er}, ${eg}, ${eb}, ${elevatedAlpha})`);
  root.style.setProperty('--bg-surface-solid', preset.bgSurface);
  root.style.setProperty('--border-color', preset.borderColor);

  root.style.setProperty('--accent-primary', accentPrimary);
  root.style.setProperty('--accent-bright', accentBright);
  root.style.setProperty('--accent-muted', accentMuted);
  root.style.setProperty('--accent-rgb', `${ar}, ${ag}, ${ab}`);

  root.style.setProperty('--text-primary', preset.textPrimary);
  root.style.setProperty('--text-secondary', preset.textSecondary);
  root.style.setProperty('--text-muted', preset.textMuted);
  root.style.colorScheme = preset.isLight ? 'light' : 'dark';

  root.dataset.theme = preset.id;
  root.dataset.themeMode = preset.isLight ? 'light' : 'dark';
  root.dataset.surface = effectiveSurface;
  root.dataset.corners = settings.corners;
  root.dataset.scale = settings.scale;
  root.dataset.font = settings.fontFamily;
  root.dataset.cardStyle = settings.cardStyle;
  root.dataset.navStyle = settings.navStyle;
  root.dataset.highContrast = settings.highContrast ? 'true' : 'false';
  root.dataset.ecoMode = settings.ecoMode ? 'true' : 'false';
  root.dataset.smoothUi = settings.smoothUi && !settings.ecoMode ? 'true' : 'false';
  root.dataset.hasWallpaper = settings.wallpaper !== 'none' ? 'true' : 'false';

  // Синхронизация статус-бара Android / iOS PWA (<meta name="theme-color">)
  try {
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = preset.bgSurface;
  } catch {
    // ignore
  }

  // Синхронизация цвета шапки и фона с Telegram Mini App
  try {
    const tg = (window as unknown as {
      Telegram?: {
        WebApp?: {
          setHeaderColor?: (c: string) => void;
          setBackgroundColor?: (c: string) => void;
        };
      };
    }).Telegram?.WebApp;
    if (tg) {
      tg.setHeaderColor?.(preset.bgSurface);
      tg.setBackgroundColor?.(preset.bgPrimary);
    }
  } catch {
    // ignore outside Telegram
  }
}

export function compressWallpaperFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Неподдерживаемый формат изображения'));
      img.onload = () => {
        const maxSide = 960;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas недоступен'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.76);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
