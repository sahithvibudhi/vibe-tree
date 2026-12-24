import React, { useEffect, useState } from 'react';

const COPIED_MS = 1400;

/** Text that copies itself when clicked, and says so in place */
export const CopyButton: React.FC<{ text: string; className?: string }> = ({
  text,
  className = ''
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      aria-label={copied ? `Copied ${text}` : `Copy ${text}`}
      onClick={() => void copy()}
      className={`group inline-flex max-w-full items-center gap-1 rounded align-bottom hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
    >
      <span className="truncate">{text}</span>
      <svg
        aria-hidden="true"
        width={14}
        height={14}
        viewBox="0 0 14 14"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`flex-none ${copied ? 'text-working' : 'opacity-60 group-hover:opacity-100'}`}
      >
        <path d={copied ? 'M2.5 7.5L5.5 10.5L11.5 4' : 'M5 5H11V11H5ZM3 8.5V3H8.5'} />
      </svg>
    </button>
  );
};
