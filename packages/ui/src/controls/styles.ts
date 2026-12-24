const button =
  'inline-flex h-7 flex-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50';

export const primaryButton = `${button} border-primary bg-primary font-semibold text-primary-foreground shadow-key transition-[transform,box-shadow] duration-75 hover:bg-primary/90 active:translate-y-0.5 active:shadow-none`;
export const plainButton = `${button} border-input bg-card font-medium hover:border-muted-foreground`;
export const card = 'overflow-hidden rounded-lg border bg-card';
const fieldBase =
  'rounded-md text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
export const field = `${fieldBase} border border-input bg-card`;
export const quietField = `${fieldBase} bg-transparent font-medium hover:bg-accent`;
export const iconButton =
  'inline-flex h-7 w-7 flex-none items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';
