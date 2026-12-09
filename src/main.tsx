import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import App from './App';

// Инициализация Telegram Mini App (если открыто внутри Telegram)
const tg = (window as unknown as {
  Telegram?: {
    WebApp?: {
      ready: () => void;
      expand: () => void;
      setHeaderColor?: (color: string) => void;
      setBackgroundColor?: (color: string) => void;
      disableVerticalSwipes?: () => void;
    };
  };
}).Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor?.('#141418');
  tg.setBackgroundColor?.('#0B0B0D');
  tg.disableVerticalSwipes?.();
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
