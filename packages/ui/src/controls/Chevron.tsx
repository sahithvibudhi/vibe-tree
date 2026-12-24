import React from 'react';

interface ChevronProps {
  /** Points down when open, right when closed */
  open: boolean;
  className?: string;
}

export const Chevron: React.FC<ChevronProps> = ({ open, className = 'text-muted-foreground' }) => (
  <svg
    aria-hidden="true"
    width={10}
    height={10}
    viewBox="0 0 10 10"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`flex-none ${className}`}
  >
    <path d={open ? 'M1 3l4 4 4-4' : 'M3 1l4 4-4 4'} />
  </svg>
);
