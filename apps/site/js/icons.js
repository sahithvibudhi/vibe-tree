import { fruit } from './art.js';

export const ICONS = {
  needs:
    '<svg class="i" viewBox="0 0 24 24" style="color:var(--attention)"><circle cx="12" cy="12" r="10"/><path d="M12 7v6M12 17h.01"/></svg>',
  working: '<svg class="spin" viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9"/></svg>',
  done: `<svg viewBox="0 0 16 16">${fruit(8, 9.4, 6)}</svg>`
};
