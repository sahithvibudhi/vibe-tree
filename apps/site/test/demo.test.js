import assert from 'node:assert/strict';
import { test } from 'node:test';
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
} from '../js/demo.js';

const get = (tasks, id) => tasks.find((task) => task.id === id);

test('starts with three tasks that need you and one working', () => {
  assert.equal(SAMPLE_TASKS.filter(needsYou).length, 3);
  assert.equal(get(SAMPLE_TASKS, 'hooks').state, 'working');
});

test('an answer sends the agent back to work and shapes its result', () => {
  ANSWERS.forEach(({ result }, choice) => {
    const working = answerQuestion(SAMPLE_TASKS, 'seats', choice);
    assert.equal(get(working, 'seats').state, 'working');
    assert.equal(get(finishTurn(working, 'seats'), 'seats').line, result);
  });
  assert.equal(get(SAMPLE_TASKS, 'seats').state, 'question');
});

test('denying the command does not claim that tests ran', () => {
  assert.match(get(answerApproval(SAMPLE_TASKS, 'csv', true), 'csv').result, /tests pass/);
  assert.match(get(answerApproval(SAMPLE_TASKS, 'csv', false), 'csv').result, /did not run/);
});

test('moves on to a task that needs you before one that is working', () => {
  const answered = answerQuestion(SAMPLE_TASKS, 'seats', 0);
  assert.equal(nextTask(answered).id, 'csv');
  const onlyWorking = markDone(answerApproval(answered, 'csv', true), 'cap');
  assert.equal(nextTask(onlyWorking).state, 'working');
});

test('is finished when every task is marked done', () => {
  const done = SAMPLE_TASKS.reduce((tasks, { id }) => markDone(tasks, id), SAMPLE_TASKS);
  assert.equal(isAllDone(SAMPLE_TASKS), false);
  assert.equal(isAllDone(done), true);
});
