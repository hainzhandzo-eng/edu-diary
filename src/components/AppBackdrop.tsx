import React, { useEffect, useRef } from 'react';
import {
  WALLPAPER_OPTIONS,
  getActivePreset,
  type UiSettings,
} from '../lib/theme';

interface AppBackdropProps {
  settings: UiSettings;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  rot: number;
  vrot: number;
  label?: string;
}

const DVD_COLORS = ['#EF233C', '#38BDF8', '#A855F7', '#22C55E', '#FACC15', '#FB923C'];
const MEME_GLYPHS = ['ДЗ', '2', '?', 'Zzz', '404', 'π', '0/10', 'SOS', '∞'];

/**
 * Изолированный фоновый слой с обоями и ультра-оптимизированными эффектами:
 * - Лимит 30 FPS (экономия батареи на телефонах)
 * - Лимит DPR <= 1.25
 * - Автопауза при сворачивании вкладки / Telegram (visibilitychange)
 * - Автоотключение при системной настройке prefers-reduced-motion
 */
export const AppBackdrop: React.FC<AppBackdropProps> = ({ settings }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const preset = getActivePreset(settings);

  const wallpaperUrl =
    settings.wallpaper === 'custom'
      ? settings.customWallpaperDataUrl
      : WALLPAPER_OPTIONS.find((w) => w.id === settings.wallpaper)?.fullUrl ?? null;

  const blurPx =
    settings.wallpaperBlur === 'low'
      ? '3px'
      : settings.wallpaperBlur === 'medium'
        ? '6px'
        : '0px';

  useEffect(() => {
    if (settings.effect === 'none') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let paused = document.hidden;
    let lastFrame = 0;
    const FRAME_INTERVAL = 1000 / 30; // 30 FPS cap

    const accent = settings.customAccent || preset.accentBright;
    const isLight = preset.isLight;

    // DVD state
    const dvd = {
      x: 40,
      y: 80,
      vx: 2.3,
      vy: 1.9,
      w: 84,
      h: 40,
      colorIdx: 0,
    };

    const count =
      settings.effect === 'rain'
        ? 28
        : settings.effect === 'embers'
          ? 22
          : settings.effect === 'meme-matrix'
            ? 20
            : 18;
    const particles: Particle[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dvd.x = Math.min(dvd.x, Math.max(10, width - dvd.w - 10));
      dvd.y = Math.min(dvd.y, Math.max(10, height - dvd.h - 10));
    };

    const spawn = (randomY: boolean): Particle => {
      if (settings.effect === 'rain') {
        return {
          x: Math.random() * (width + 120),
          y: randomY ? Math.random() * height : -30 - Math.random() * 60,
          vx: -1.6 - Math.random() * 0.9,
          vy: 9 + Math.random() * 6,
          size: 16 + Math.random() * 20,
          alpha: 0.14 + Math.random() * 0.2,
          rot: 0,
          vrot: 0,
        };
      }
      if (settings.effect === 'embers') {
        return {
          x: Math.random() * width,
          y: randomY ? Math.random() * height : height + 10 + Math.random() * 40,
          vx: (Math.random() - 0.5) * 0.6,
          vy: -0.5 - Math.random() * 1.0,
          size: 1.5 + Math.random() * 2.4,
          alpha: 0.25 + Math.random() * 0.45,
          rot: 0,
          vrot: 0,
        };
      }
      if (settings.effect === 'meme-matrix') {
        return {
          x: Math.random() * Math.max(200, width - 30) + 12,
          y: randomY ? Math.random() * height : -20 - Math.random() * 60,
          vx: 0,
          vy: 1.4 + Math.random() * 2.1,
          size: 12 + Math.floor(Math.random() * 5),
          alpha: 0.22 + Math.random() * 0.35,
          rot: 0,
          vrot: 0,
          label: MEME_GLYPHS[Math.floor(Math.random() * MEME_GLYPHS.length)],
        };
      }
      // sakura / ink petals
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -15 - Math.random() * 40,
        vx: -0.35 - Math.random() * 0.65,
        vy: 0.8 + Math.random() * 0.9,
        size: 4 + Math.random() * 4,
        alpha: 0.22 + Math.random() * 0.32,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.05,
      };
    };

    resize();
    if (settings.effect !== 'dvd') {
      for (let i = 0; i < count; i++) {
        particles.push(spawn(true));
      }
    }

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (paused) return;
      if (now - lastFrame < FRAME_INTERVAL) return;
      lastFrame = now;

      ctx.clearRect(0, 0, width, height);

      if (settings.effect === 'dvd') {
        dvd.x += dvd.vx;
        dvd.y += dvd.vy;
        let bounced = false;
        if (dvd.x <= 6) {
          dvd.x = 6;
          dvd.vx = Math.abs(dvd.vx);
          bounced = true;
        } else if (dvd.x + dvd.w >= width - 6) {
          dvd.x = width - dvd.w - 6;
          dvd.vx = -Math.abs(dvd.vx);
          bounced = true;
        }
        if (dvd.y <= 6) {
          dvd.y = 6;
          dvd.vy = Math.abs(dvd.vy);
          bounced = true;
        } else if (dvd.y + dvd.h >= height - 6) {
          dvd.y = height - dvd.h - 6;
          dvd.vy = -Math.abs(dvd.vy);
          bounced = true;
        }
        if (bounced) {
          dvd.colorIdx = (dvd.colorIdx + 1) % DVD_COLORS.length;
        }
        const col = DVD_COLORS[dvd.colorIdx];
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.strokeRect(dvd.x, dvd.y, dvd.w, dvd.h);
        ctx.fillStyle = col;
        ctx.font = '900 18px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('DVD', dvd.x + dvd.w / 2, dvd.y + dvd.h / 2 + 1);
        ctx.globalAlpha = 1;
        return;
      }

      if (settings.effect === 'meme-matrix') {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.y += p.vy;
          if (p.y > height + 24) {
            particles[i] = spawn(false);
            continue;
          }
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = i % 3 === 0 ? accent : isLight ? '#18181B' : '#22C55E';
          ctx.font = `700 ${p.size}px ui-monospace, SFMono-Regular, monospace`;
          ctx.fillText(p.label || '?', p.x, p.y);
        }
        ctx.globalAlpha = 1;
        return;
      }

      if (settings.effect === 'rain') {
        ctx.lineWidth = 1.1;
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > height + 30 || p.x < -40) {
            particles[i] = spawn(false);
            continue;
          }
          ctx.globalAlpha = p.alpha;
          ctx.strokeStyle = i % 5 === 0 ? accent : isLight ? '#1F2937' : '#E5E7EB';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.8, p.y + p.size);
          ctx.stroke();
        }
      } else if (settings.effect === 'embers') {
        ctx.fillStyle = accent;
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.x += p.vx + Math.sin(now * 0.001 + i) * 0.25;
          p.y += p.vy;
          if (p.y < -15) {
            particles[i] = spawn(false);
            continue;
          }
          ctx.globalAlpha = p.alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.x += p.vx + Math.sin(now * 0.0012 + i) * 0.35;
          p.y += p.vy;
          p.rot += p.vrot;
          if (p.y > height + 20 || p.x < -20) {
            particles[i] = spawn(false);
            continue;
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = i % 3 === 0 ? accent : isLight ? '#26262C' : '#F4F4F5';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    };

    const onVisibility = () => {
      paused = document.hidden;
    };

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [settings.effect, settings.customAccent, preset.accentBright, preset.isLight]);

  const dimOpacity = settings.wallpaperDim / 100;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden"
      style={{ zIndex: 0, contain: 'strict' }}
    >
      {/* Статичный или живой слой обоев */}
      {settings.wallpaper === 'halftone' && (
        <div className="absolute inset-0 bg-manga-halftone" />
      )}

      {wallpaperUrl && (
        <>
          <img
            src={wallpaperUrl}
            alt=""
            decoding="async"
            loading="eager"
            className={`w-full h-full object-cover object-center select-none ${
              settings.liveWallpaper ? 'live-wallpaper-anim' : ''
            }`}
            style={{
              transform: !settings.liveWallpaper
                ? blurPx !== '0px'
                  ? 'scale(1.04) translateZ(0)'
                  : 'translateZ(0)'
                : undefined,
              filter: blurPx !== '0px' ? `blur(${blurPx})` : undefined,
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: preset.bgPrimary,
              opacity: dimOpacity,
            }}
          />
        </>
      )}

      {/* Ультра-лёгкий Canvas-слой эффектов */}
      {settings.effect !== 'none' && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          style={{ transform: 'translateZ(0)' }}
        />
      )}
    </div>
  );
};
