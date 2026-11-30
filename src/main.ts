import '@fontsource/nunito/cyrillic-400.css';
import '@fontsource/nunito/cyrillic-700.css';
import '@fontsource/nunito/cyrillic-900.css';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-900.css';

import './styles/base.css';
import './styles/game.css';

import { App } from './app';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Не найден #app');

new App(root);
