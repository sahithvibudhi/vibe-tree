import { coconut } from './art.js';

const RESET_MS = 5000;

const prompt = document.getElementById('prompt');
const text = prompt.textContent;
const buttons = [...document.querySelectorAll('[data-copy]')];
const host = document.getElementById('host');
const helper = document.getElementById('helper');

const isHandheld = matchMedia('(hover: none) and (pointer: coarse)').matches;
const canSend = isHandheld && typeof navigator.share === 'function';
const LABEL = canSend ? 'Send it to my computer' : 'Copy install prompt';

let timer;

const label = (words) => buttons.forEach((button) => (button.lastElementChild.textContent = words));

const rest = () => {
  label(LABEL);
  host.innerHTML = coconut('idle', '100%');
  helper.innerHTML = coconut('working', 132);
};

const react = (words, happy) => {
  label(words);
  if (happy) {
    host.innerHTML = coconut('done', '100%');
    helper.innerHTML = coconut('done', 132);
  }
  clearTimeout(timer);
  timer = setTimeout(rest, RESET_MS);
};

const copy = async () => {
  try {
    await navigator.clipboard.writeText(text);
    react('Copied, now paste it', true);
  } catch {
    document.getElementById('sheet').classList.add('open');
    getSelection().selectAllChildren(prompt);
    prompt.scrollIntoView({ block: 'center' });
    react('Selected, press copy', false);
  }
};

const send = async () => {
  try {
    await navigator.share({ title: 'Install VibeTree', text });
    react('Sent', true);
  } catch (error) {
    if (error.name !== 'AbortError') await copy();
  }
};

buttons.forEach((button) => button.addEventListener('click', canSend ? send : copy));
document.getElementById('show-all').addEventListener('click', () => {
  document.getElementById('sheet').classList.add('open');
});
if (canSend) document.documentElement.classList.add('can-send');
rest();
