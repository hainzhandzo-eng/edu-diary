import React, { useRef, useState } from 'react';
import {
  Palette,
  Image as ImageIcon,
  Sparkles,
  RotateCcw,
  Upload,
  ChevronDown,
  ChevronUp,
  Wand2,
  BatteryCharging,
} from 'lucide-react';
import {
  DEFAULT_UI_SETTINGS,
  THEME_PRESETS,
  VIBE_PRESETS,
  WALLPAPER_OPTIONS,
  compressWallpaperFile,
  type BlurMode,
  type CardStyleMode,
  type CornerMode,
  type EffectDensityMode,
  type EffectId,
  type FontFamilyMode,
  type NavStyleMode,
  type ScaleMode,
  type SurfaceMode,
  type ThemePresetId,
  type UiSettings,
  type WallpaperId,
} from '../lib/theme';

interface AppearancePanelProps {
  settings: UiSettings;
  onChange: (next: UiSettings) => void;
}

const ACCENT_SWATCHES = [
  '#D91E2A',
  '#F43F5E',
  '#F97316',
  '#EAB308',
  '#10B981',
  '#06B6D4',
  '#3B82F6',
  '#A855F7',
];

const CSS_PREVIEW_CLASS: Record<string, string> = {
  halftone: 'bg-manga-halftone',
  'grid-cyber': 'bg-wp-grid-cyber',
  'mesh-aurora': 'bg-wp-mesh-aurora',
  'dots-minimal': 'bg-wp-dots-minimal',
  'stripes-diagonal': 'bg-wp-stripes-diagonal',
};

export const AppearancePanel: React.FC<AppearancePanelProps> = ({ settings, onChange }) => {
  const [expanded, setExpanded] = useState(true);
  const [wpTab, setWpTab] = useState<'all' | 'css' | 'manga' | 'meme'>('all');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const patch = (partial: Partial<UiSettings>) => {
    onChange({ ...settings, ...partial });
  };

  const handleUploadWallpaper = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    try {
      const dataUrl = await compressWallpaperFile(file);
      patch({
        wallpaper: 'custom',
        customWallpaperDataUrl: dataUrl,
        surface: settings.surface === 'solid' ? 'glass' : settings.surface,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Не удалось загрузить обои');
    }
  };

  const visibleWallpapers = WALLPAPER_OPTIONS.filter((w) => {
    if (wpTab === 'all') return true;
    return w.category === wpTab || w.category === 'base';
  });

  const segBtn = (active: boolean) =>
    `touch-target px-2.5 py-2 rounded-lg text-xs font-semibold border text-center ${
      active
        ? 'bg-accent text-white border-accent-bright'
        : 'bg-bg-elevated text-ink-secondary border-line'
    }`;

  const isImageWallpaper =
    settings.wallpaper !== 'none' && !CSS_PREVIEW_CLASS[settings.wallpaper];

  return (
    <section className="p-4 rounded-xl bg-bg-surface border border-line space-y-4">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left"
      >
        <div className="flex items-center gap-2">
          <Palette size={20} className="text-accent-bright shrink-0" />
          <div>
            <h2 className="text-base font-bold text-ink-primary">Настройки интерфейса</h2>
            <p className="text-xs text-ink-secondary">
              12 тем, шрифты, карточки, обои, эффекты и режимы (сохраняются на устройстве)
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp size={18} className="text-ink-muted shrink-0" />
        ) : (
          <ChevronDown size={18} className="text-ink-muted shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="space-y-5 pt-2 border-t border-line">
          {/* 0. Вайб-пресеты в 1 клик */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wide text-ink-secondary flex items-center gap-1.5">
              <Wand2 size={14} className="text-accent-bright" />
              <span>Готовые образы в 1 клик</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {VIBE_PRESETS.map((vp) => (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => patch(vp.patch)}
                  className="touch-target px-2.5 py-2 rounded-lg bg-bg-elevated border border-line hover:border-accent-bright text-xs font-semibold text-ink-primary text-center"
                >
                  {vp.label}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Цветовые темы */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wide text-ink-secondary">
              Цветовая тема ({THEME_PRESETS.length})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {THEME_PRESETS.map((t) => {
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => patch({ theme: t.id as ThemePresetId, customAccent: null })}
                    className={`touch-target p-2.5 rounded-lg border text-left flex items-center gap-2 ${
                      active
                        ? 'border-accent-bright bg-bg-elevated'
                        : 'border-line bg-bg-primary'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: t.bgPrimary, borderColor: t.borderColor }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: t.accentPrimary }}
                      />
                    </span>
                    <span className="text-xs font-semibold text-ink-primary truncate">
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Свой акцентный цвет */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-secondary">
                Свой акцентный цвет
              </span>
              {settings.customAccent && (
                <button
                  type="button"
                  onClick={() => patch({ customAccent: null })}
                  className="text-xs text-accent-bright font-semibold"
                >
                  По теме
                </button>
              )}
            </div>
            <div className="flex items-center flex-wrap gap-2">
              {ACCENT_SWATCHES.map((hex) => {
                const active = settings.customAccent?.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => patch({ customAccent: hex })}
                    aria-label={`Акцент ${hex}`}
                    className="w-8 h-8 rounded-full border-2"
                    style={{
                      backgroundColor: hex,
                      borderColor: active ? 'var(--text-primary)' : 'transparent',
                    }}
                  />
                );
              })}
              <label className="touch-target px-2.5 py-1.5 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-primary flex items-center gap-1.5 cursor-pointer">
                <input
                  type="color"
                  value={settings.customAccent || '#D91E2A'}
                  onChange={(e) => patch({ customAccent: e.target.value })}
                  className="w-5 h-5 p-0 border-0 bg-transparent cursor-pointer"
                />
                <span>Свой</span>
              </label>
            </div>
          </div>

          {/* 3. Обои: CSS + Манга + Мемы + Своё фото */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-secondary flex items-center gap-1.5">
                <ImageIcon size={14} className="text-accent-bright" />
                <span>Обои (CSS, Манга, Мемы)</span>
              </span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-2.5 py-1.5 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-primary flex items-center gap-1"
              >
                <Upload size={13} />
                <span>Своё фото</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleUploadWallpaper}
                className="hidden"
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ['all', 'Все'],
                  ['css', 'CSS'],
                  ['manga', 'Манга'],
                  ['meme', 'Мемы'],
                ] as ['all' | 'css' | 'manga' | 'meme', string][]
              ).map(([tabId, tabLabel]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setWpTab(tabId)}
                  className={`py-1.5 rounded-lg text-xs font-semibold border ${
                    wpTab === tabId
                      ? 'bg-accent text-white border-accent-bright'
                      : 'bg-bg-primary text-ink-secondary border-line'
                  }`}
                >
                  {tabLabel}
                </button>
              ))}
            </div>

            {uploadError && (
              <div className="p-2 rounded-lg bg-accent-muted border border-accent text-xs text-ink-primary">
                {uploadError}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              {visibleWallpapers.map((wp) => {
                const active = settings.wallpaper === wp.id;
                const cssClass = CSS_PREVIEW_CLASS[wp.id];
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() =>
                      patch({
                        wallpaper: wp.id as WallpaperId,
                        surface:
                          wp.id !== 'none' && settings.wallpaper === 'none'
                            ? 'glass'
                            : settings.surface,
                      })
                    }
                    className={`rounded-lg overflow-hidden border text-left flex flex-col ${
                      active ? 'border-accent-bright ring-1 ring-accent-bright' : 'border-line'
                    }`}
                  >
                    <div className="h-20 w-full bg-bg-primary relative overflow-hidden flex items-center justify-center">
                      {wp.thumbUrl ? (
                        <img
                          src={wp.thumbUrl}
                          alt={wp.label}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      ) : cssClass ? (
                        <div className={`w-full h-full ${cssClass}`} />
                      ) : (
                        <span className="text-[11px] text-ink-muted">Чистый фон</span>
                      )}
                    </div>
                    <div className="px-2 py-1.5 bg-bg-elevated text-[11px] font-semibold text-ink-primary truncate">
                      {wp.label}
                    </div>
                  </button>
                );
              })}

              {settings.customWallpaperDataUrl && (
                <button
                  type="button"
                  onClick={() => patch({ wallpaper: 'custom' })}
                  className={`rounded-lg overflow-hidden border text-left flex flex-col ${
                    settings.wallpaper === 'custom'
                      ? 'border-accent-bright ring-1 ring-accent-bright'
                      : 'border-line'
                  }`}
                >
                  <div className="h-20 w-full bg-bg-primary overflow-hidden">
                    <img
                      src={settings.customWallpaperDataUrl}
                      alt="Свои обои"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-2 py-1.5 bg-bg-elevated text-[11px] font-semibold text-ink-primary truncate">
                    Свои обои
                  </div>
                </button>
              )}
            </div>

            {isImageWallpaper && (
              <div className="p-3 rounded-lg bg-bg-primary border border-line space-y-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-secondary">Затемнение обоев (читаемость)</span>
                    <span className="font-bold text-ink-primary">{settings.wallpaperDim}%</span>
                  </div>
                  <input
                    type="range"
                    min={35}
                    max={90}
                    step={5}
                    value={settings.wallpaperDim}
                    onChange={(e) => patch({ wallpaperDim: Number(e.target.value) })}
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs text-ink-secondary">Размытие обоев</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['none', 'Чётко'],
                        ['low', 'Лёгкое'],
                        ['medium', 'Мягкое'],
                      ] as [BlurMode, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => patch({ wallpaperBlur: id })}
                        className={segBtn(settings.wallpaperBlur === id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-ink-primary">
                      Живые обои (плавный дрейф)
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      Медленное движение картинки через GPU
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.liveWallpaper}
                    onChange={(e) => patch({ liveWallpaper: e.target.checked })}
                    className="w-5 h-5 accent-[var(--accent-primary)] shrink-0"
                  />
                </label>
              </div>
            )}
          </div>

          {/* 4. Шрифт и стиль карточек */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wide text-ink-secondary">
                Шрифт интерфейса
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  [
                    ['system', 'Системный'],
                    ['mono', 'Моно (код)'],
                    ['serif', 'Книжный'],
                    ['rounded', 'Округлый'],
                  ] as [FontFamilyMode, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch({ fontFamily: id })}
                    className={segBtn(settings.fontFamily === id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wide text-ink-secondary">
                Стиль карточек
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  [
                    ['default', 'Обычный'],
                    ['glow', 'Неон'],
                    ['outlined', 'Контур'],
                    ['elevated', 'Тень'],
                  ] as [CardStyleMode, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch({ cardStyle: id })}
                    className={segBtn(settings.cardStyle === id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5. Поверхность, углы, масштаб, навигация */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wide text-ink-secondary">
                Поверхность карточек
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['solid', 'Плотные'],
                    ['glass', 'Стекло'],
                  ] as [SurfaceMode, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch({ surface: id })}
                    className={segBtn(settings.surface === id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wide text-ink-secondary">
                Стиль углов
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['manga', 'Острые'],
                    ['standard', 'Стандарт'],
                    ['soft', 'Мягкие'],
                  ] as [CornerMode, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch({ corners: id })}
                    className={segBtn(settings.corners === id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wide text-ink-secondary">
                Плотность интерфейса
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['compact', 'Компакт'],
                    ['normal', 'Стандарт'],
                    ['large', 'Крупнее'],
                  ] as [ScaleMode, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch({ scale: id })}
                    className={segBtn(settings.scale === id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wide text-ink-secondary">
                Нижняя панель
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['bar', 'Полоса'],
                    ['island', 'Капсула'],
                    ['compact', 'Иконки'],
                  ] as [NavStyleMode, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch({ navStyle: id })}
                    className={segBtn(settings.navStyle === id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 6. Анимированные эффекты + интенсивность */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wide text-ink-secondary flex items-center gap-1.5">
              <Sparkles size={14} className="text-accent-bright" />
              <span>Анимированный фон (автопауза и адаптация FPS)</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {(
                [
                  ['none', 'Выкл (Эко)'],
                  ['rain', 'Манга-дождь'],
                  ['embers', 'Искры'],
                  ['sakura', 'Лепестки'],
                  ['stars', 'Звёзды'],
                  ['snow', 'Снегопад'],
                  ['neural', 'Нейросеть'],
                  ['fireflies', 'Светлячки'],
                  ['dvd', 'Отскок DVD'],
                  ['meme-matrix', 'Мем-матрица'],
                ] as [EffectId, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => patch({ effect: id, ecoMode: id !== 'none' ? false : settings.ecoMode })}
                  className={segBtn(settings.effect === id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {settings.effect !== 'none' && !settings.ecoMode && (
              <div className="space-y-1.5">
                <div className="text-xs text-ink-secondary">Интенсивность эффекта</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['low', 'Лёгкая'],
                      ['medium', 'Средняя'],
                      ['high', 'Максимум'],
                    ] as [EffectDensityMode, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => patch({ effectDensity: id })}
                      className={segBtn(settings.effectDensity === id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 7. Переключатели: Плавность, Контраст, Эко-режим */}
          <div className="space-y-2">
            <label className="flex items-center justify-between gap-3 p-3 rounded-lg bg-bg-primary border border-line cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-ink-primary">
                  Плавные отклики кнопок
                </div>
                <div className="text-[11px] text-ink-muted">
                  Лёгкие 140ms переходы при нажатии
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.smoothUi}
                onChange={(e) => patch({ smoothUi: e.target.checked })}
                className="w-5 h-5 accent-[var(--accent-primary)] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-lg bg-bg-primary border border-line cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-ink-primary">
                  Повышенный контраст
                </div>
                <div className="text-[11px] text-ink-muted">
                  Более чёткие границы и текст (удобно на ярком солнце)
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.highContrast}
                onChange={(e) => patch({ highContrast: e.target.checked })}
                className="w-5 h-5 accent-[var(--accent-primary)] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-lg bg-bg-primary border border-line cursor-pointer">
              <div className="flex items-start gap-2">
                <BatteryCharging size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-ink-primary">
                    Режим энергосбережения (Эко)
                  </div>
                  <div className="text-[11px] text-ink-muted">
                    Отключает эффекты, размытие и анимации — максимум скорости и батареи
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.ecoMode}
                onChange={(e) => patch({ ecoMode: e.target.checked })}
                className="w-5 h-5 accent-[var(--accent-primary)] shrink-0"
              />
            </label>
          </div>

          {/* Сброс */}
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_UI_SETTINGS })}
            className="w-full touch-target px-3 py-2 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-secondary flex items-center justify-center gap-1.5"
          >
            <RotateCcw size={14} />
            <span>Сбросить оформление по умолчанию</span>
          </button>
        </div>
      )}
    </section>
  );
};
