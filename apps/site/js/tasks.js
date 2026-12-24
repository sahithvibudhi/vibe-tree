import { coconut, dayCard } from './art.js';
import {
  ANSWERS,
  SAMPLE_TASKS,
  answerApproval,
  answerQuestion,
  finishTurn,
  isAllDone,
  markDone,
  needsYou,
  nextTask
} from './demo.js';
import { ICONS } from './icons.js';

const PROJECT = 'acme-shop';
const FIRST_TURN_MS = 9000;
const TURN_MS = 4500;

const app = document.getElementById('app');
const list = document.getElementById('list');
const pane = document.getElementById('pane');
const count = document.getElementById('count');

let tasks;
let picked;
let timers = [];

const row = (task, kind, line) =>
  `<button class="row" data-id="${task.id}" aria-current="${task.id === picked}">${ICONS[kind]}<span><b>${task.title}</b><small>${line}</small></span></button>`;

const group = (name, kind, items, line) =>
  items.length
    ? `<h3 class="${kind}">${name}</h3>${items.map((task) => row(task, kind, line(task))).join('')}`
    : '';

const drawList = () => {
  const waiting = tasks.filter(needsYou);
  const inState = (state) => tasks.filter((task) => task.state === state);
  list.innerHTML =
    group('Needs you', 'needs', waiting, (task) => task.line) +
    group('Working', 'working', inState('working'), () => 'Claude Code is working') +
    group('Done', 'done', inState('done'), () => PROJECT);
  count.textContent = waiting.length;
  count.hidden = waiting.length === 0;
};

const heading = (mood, title, detail, button = '') =>
  `<div class="top">${coconut(mood, 84)}<div><h3 tabindex="-1">${title}</h3><p>${detail}</p></div>${button}</div>`;

const summary = (title, detail) => `<div class="sum"><p><b>${title}</b></p><p>${detail}</p></div>`;

const option = ({ label, detail }, index) =>
  `<label for="answer-${index}"><input type="radio" name="answer" id="answer-${index}" value="${index}"><span><b>${label}</b><span>${detail}</span></span></label>`;

const PANES = {
  question: () =>
    `<p class="ask" id="ask">When a seat is removed partway through a billing period, what happens to the unused amount?</p>
    <form><div class="opts" role="radiogroup" aria-labelledby="ask">${ANSWERS.map(option).join('')}</div>
    <div class="acts"><button class="btn" disabled>Send answer</button></div></form>`,
  approval: () =>
    `<p class="ask">Claude Code asks to use Bash</p><code class="cmd">npm test</code>
    <div class="acts"><button class="btn" data-act="allow">Allow</button><button class="btn plain" data-act="deny">Deny</button></div>`,
  working: () =>
    summary(
      'Claude Code is working',
      tasks.some(needsYou) ? 'You can leave it and answer another one.' : 'Give it a moment.'
    ),
  review: (task) => summary('Claude Code finished its turn', task.result),
  done: (task) => summary('Done', task.result)
};

const MARK_DONE = '<button class="btn" data-act="done">Mark done</button>';

const drawPane = () => {
  if (isAllDone(tasks)) {
    pane.innerHTML = `${heading('done', 'Nothing needs you', 'That was all four.')}${dayCard(tasks.length)}<p class="after">The app gives you this picture at the end of a day. It shows no project names or code, so you can post it.</p>`;
    return;
  }
  const task = tasks.find(({ id }) => id === picked);
  const mood = needsYou(task) ? 'needs-you' : task.state;
  pane.innerHTML =
    heading(
      mood,
      task.title,
      `${task.branch} in ${PROJECT}`,
      task.state === 'review' ? MARK_DONE : ''
    ) + PANES[task.state](task);
};

const drawListKeepingFocus = () => {
  const focused = document.activeElement?.dataset.id;
  drawList();
  if (focused) list.querySelector(`[data-id=${focused}]`)?.focus({ preventScroll: true });
};

const finishLater = (id, delay) =>
  timers.push(
    setTimeout(() => {
      tasks = finishTurn(tasks, id);
      drawListKeepingFocus();
      if (picked === id) drawPane();
    }, delay)
  );

const showNext = () => {
  picked = nextTask(tasks).id;
  drawList();
  drawPane();
  pane.querySelector('h3').focus({ preventScroll: true });
  if (app.getBoundingClientRect().top < 0) app.scrollIntoView({ block: 'start' });
};

const start = () => {
  timers.forEach(clearTimeout);
  timers = [];
  tasks = SAMPLE_TASKS;
  picked = tasks[0].id;
  drawList();
  drawPane();
  finishLater('hooks', FIRST_TURN_MS);
};

document.getElementById('again').addEventListener('click', start);

list.addEventListener('click', (event) => {
  const chosen = event.target.closest('[data-id]');
  if (!chosen) return;
  picked = chosen.dataset.id;
  drawListKeepingFocus();
  drawPane();
  if (pane.getBoundingClientRect().top > innerHeight * 0.6) pane.scrollIntoView({ block: 'end' });
});

pane.addEventListener('change', () => {
  pane.querySelector('form .btn').disabled = false;
});

pane.addEventListener('submit', (event) => {
  event.preventDefault();
  tasks = answerQuestion(tasks, picked, Number(new FormData(event.target).get('answer')));
  finishLater(picked, TURN_MS);
  showNext();
});

pane.addEventListener('click', (event) => {
  const action = event.target.closest('[data-act]')?.dataset.act;
  if (!action) return;
  if (action === 'done') {
    tasks = markDone(tasks, picked);
  } else {
    tasks = answerApproval(tasks, picked, action === 'allow');
    finishLater(picked, TURN_MS);
  }
  showNext();
});

start();
