import React from 'react';
import { Chevron } from './Chevron';
import { field, quietField } from './styles';

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  /** Without a border, for toolbars */
  quiet?: boolean;
}

export const Select: React.FC<SelectProps> = ({ quiet, ...props }) => (
  <span className="relative inline-flex min-w-0">
    <select
      {...props}
      className={`${quiet ? quietField : field} h-7 max-w-44 appearance-none truncate pl-2.5 pr-7`}
    />
    <Chevron
      open
      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
    />
  </span>
);
