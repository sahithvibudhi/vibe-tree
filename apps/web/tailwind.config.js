/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require('@vibetree/ui/tailwind-preset')],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}', '../../packages/{auth,ui}/src/**/*.tsx']
};
