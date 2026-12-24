import config from '../electron-builder.json';

const [app, applications] = config.dmg.contents;

/** Finder's window for the dmg, in points. Finder places the icons by their centre */
export const layout = {
  width: 660,
  height: 440,
  iconSize: config.dmg.iconSize,
  app,
  applications
};
