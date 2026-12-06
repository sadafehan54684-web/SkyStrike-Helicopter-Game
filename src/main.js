import './style.css';
import { Game } from './core/game.js';

const game = new Game(document.getElementById('game'));
game.start().catch((e) => {
  console.error(e);
  const t = document.getElementById('loadText');
  if (t) t.textContent = 'Error: ' + (e && e.message ? e.message : e);
});
