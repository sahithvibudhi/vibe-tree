import React from 'react';

interface StepHeadingProps {
  title: string;
  children: React.ReactNode;
}

export const StepHeading: React.FC<StepHeadingProps> = ({ title, children }) => (
  <header className="mb-5">
    <h2 className="font-display text-[26px] font-semibold leading-8">{title}</h2>
    <p className="mt-1.5 text-sm text-muted-foreground">{children}</p>
  </header>
);
