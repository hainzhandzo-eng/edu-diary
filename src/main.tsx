import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import { applyUiSettings, loadUiSettings } from './lib/theme';
import App from './App';

// Применяем сохранённую тему и цвета синхронно до рендера (без мигания)
applyUiSettings(loadUiSettings());

// Инициализация Telegram Mini App (если открыто внутри Telegram)
try {
  const tg = (window as unknown as {
    Telegram?: {
      WebApp?: {
        ready?: () => void;
        expand?: () => void;
        disableVerticalSwipes?: () => void;
      };
    };
  }).Telegram?.WebApp;
  if (tg) {
    tg.ready?.();
    tg.expand?.();
    tg.disableVerticalSwipes?.();
  }
} catch {
  // ignore
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
