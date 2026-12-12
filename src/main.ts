import '@fontsource/nunito/cyrillic-400.css';
import '@fontsource/nunito/cyrillic-700.css';
import '@fontsource/nunito/cyrillic-900.css';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-900.css';

import './styles/base.css';
import './styles/game.css';
import './styles/redball.css';
import './styles/hub.css';
import './styles/home-accordion.css';
import './styles/dots.css';
import './styles/parent-progress.css';

import { App } from './app';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Не найден #app');

const app = new App(root);

// QA-хук для автоматических проверок: ?qa=1
if (new URLSearchParams(location.search).has('qa')) {
  (window as unknown as { __bukvy?: App }).__bukvy = app;
}
