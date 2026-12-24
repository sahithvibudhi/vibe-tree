import { Button } from './ui/button';
import { TELEMETRY_DOCS, useTelemetry } from '../hooks/useTelemetry';

/** Asks once. Stays until answered, and nothing is sent before that */
export function TelemetryPrompt() {
  const { available, consent } = useTelemetry();
  if (!available || consent !== 'unset') return null;

  const answer = (granted: boolean) => void window.electronAPI.telemetry.setConsent(granted);

  return (
    <section
      aria-labelledby="telemetry-prompt-title"
      className="fixed bottom-4 right-4 z-40 w-80 rounded-lg border bg-card p-4 text-card-foreground shadow-lg"
    >
      <h2 id="telemetry-prompt-title" className="text-sm font-semibold">
        Help improve VibeTree?
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Share how long you use VibeTree, how many terminals you run, your app version and system.
        Never your code, prompts or file names.
      </p>
      <button
        type="button"
        onClick={() => void window.electronAPI.shell.openExternal(TELEMETRY_DOCS)}
        className="mt-1 text-sm underline underline-offset-2"
      >
        See exactly what is sent
      </button>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => answer(false)}>
          No thanks
        </Button>
        <Button variant="outline" onClick={() => answer(true)}>
          Share
        </Button>
      </div>
    </section>
  );
}
