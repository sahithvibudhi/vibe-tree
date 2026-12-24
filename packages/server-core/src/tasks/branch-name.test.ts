import { describe, expect, it } from 'vitest';
import { branchNameFor } from './branch-name';

const free = () => false;

describe('branchNameFor', () => {
  it.each([
    ["Fix the login page's redirect!", 'fix-the-login-pages-redirect'],
    ['Señal café', 'senal-cafe'],
    ['See https://example.com/issue/12 and fix', 'see-and-fix'],
    ['修复登录', 'task'],
    [
      'Retry webhooks that fail because of a slow downstream service',
      'retry-webhooks-that-fail-because-of-a'
    ],
    ['a'.repeat(80), 'a'.repeat(40)]
  ])('names %s', (title, expected) => {
    expect(branchNameFor(title, free)).toBe(expected);
  });

  it('counts up until the name is free', () => {
    const taken = new Set(['fix-login', 'fix-login-2']);
    expect(branchNameFor('Fix login', (name) => taken.has(name))).toBe('fix-login-3');
  });
});
