import React from 'react';

/** Rolls in the characters that changed, and leaves the rest still */
export const RollingNumber: React.FC<{ children: string | number }> = ({ children }) => {
  const characters = [...String(children)];
  return (
    <span className="inline-flex overflow-hidden whitespace-pre tabular-nums">
      {characters.map((character, index) => (
        <span
          key={`${characters.length - index}${character}`}
          className="motion-safe:animate-roll-in"
        >
          {character}
        </span>
      ))}
    </span>
  );
};
