import { coconut, say, star, tree } from './art.js';
import './prompt.js';
import './tasks.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;

document.getElementById('scene').innerHTML =
  tree({
    x: 330,
    y: 540,
    height: 440,
    spread: 226,
    count: 7,
    size: 29,
    wood: 'var(--wood)',
    interactive: true
  }) +
  say(-14, 268, 194, 'Refund or credit?') +
  say(356, 38, 212, 'Can I run npm test?');

document.getElementById('star-tree').innerHTML =
  tree({
    x: 230,
    y: 420,
    height: 330,
    spread: 170,
    count: 5,
    size: 25,
    wood: 'var(--wood)',
    interactive: true
  }) + star(230, 70, 40);

document.getElementById('sleeper').innerHTML = coconut('asleep', 104);

const drop = (event) => {
  const fruit = event.target.closest('.fruit');
  if (!fruit || reducedMotion.matches || fruit.classList.contains('fall')) return;
  fruit.classList.remove('grow');
  fruit.classList.add('fall');
  fruit.addEventListener('animationend', () => fruit.classList.replace('fall', 'grow'), {
    once: true
  });
};
document.getElementById('scene').addEventListener('click', drop);
document.getElementById('star-tree').addEventListener('click', drop);

const GAZE = 3;
addEventListener(
  'pointermove',
  (event) => {
    document
      .querySelectorAll('.coco[data-mood=idle], .coco[data-mood=needs-you]')
      .forEach((element) => {
        const box = element.getBoundingClientRect();
        const x = event.clientX - box.left - box.width / 2;
        const y = event.clientY - box.top - box.height * 0.6;
        const distance = Math.hypot(x, y) || 1;
        const reach = Math.min(GAZE, distance / 40);
        element.style.setProperty('--gx', `${(x / distance) * reach}px`);
        element.style.setProperty('--gy', `${(y / distance) * reach}px`);
      });
  },
  { passive: true }
);

const isNight = () => (root.dataset.theme ? root.dataset.theme === 'dark' : prefersDark.matches);
const paintSky = () => root.classList.toggle('night', isNight());
prefersDark.addEventListener('change', paintSky);
document.getElementById('sun').addEventListener('click', () => {
  root.dataset.theme = isNight() ? 'light' : 'dark';
  paintSky();
});
paintSky();

const agent = navigator.userAgent;
const system = [
  ['Mac', /Macintosh/],
  ['Windows', /Windows/],
  ['Linux', /X11.*Linux/]
].find(([, pattern]) => pattern.test(agent))?.[0];
if (system && navigator.maxTouchPoints < 2) {
  document.getElementById('download').textContent = `download it for ${system}`;
}

const film = document.getElementById('film');
new IntersectionObserver(
  ([entry]) => {
    if (!entry.isIntersecting) film.pause();
    else if (!reducedMotion.matches) film.play().catch(() => {});
  },
  { threshold: 0.4 }
).observe(film);
