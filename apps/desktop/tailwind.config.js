/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require('@vibetree/ui/tailwind-preset')],
  content: ['./src/renderer/**/*.{ts,tsx}', '../../packages/ui/src/**/*.tsx']
};
