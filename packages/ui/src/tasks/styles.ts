const button =
  'inline-flex h-7 flex-none items-center justify-center whitespace-nowrap rounded-md border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50';

export const primaryButton = `${button} border-primary bg-primary font-semibold text-primary-foreground hover:bg-primary/90`;
export const plainButton = `${button} border-input bg-card font-medium hover:border-muted-foreground`;
export const card = 'overflow-hidden rounded-lg border bg-card';
export const field =
  'rounded-md border border-input bg-card text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
