import React from 'react';

export const Spinner: React.FC = () => (
  <span
    aria-hidden="true"
    className="h-3 w-3 flex-none rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
  />
);
