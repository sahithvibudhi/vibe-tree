import { useEffect, useState } from 'react';

interface LineNoteFormProps {
  location: string;
  onSend: (text: string) => Promise<boolean>;
  onClose: () => void;
  onOpenChange?: (open: boolean) => void;
}

export function LineNoteForm({ location, onSend, onClose, onOpenChange }: LineNoteFormProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    onOpenChange?.(true);
    return () => onOpenChange?.(false);
  }, [onOpenChange]);

  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    const sent = await onSend(text.trim());
    setSending(false);
    if (sent) onClose();
  };

  return (
    <div className="p-2 border-y bg-background font-sans">
      <textarea
        autoFocus
        rows={2}
        value={text}
        aria-label={`Note about ${location}`}
        placeholder={`Tell the agent about ${location}...`}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') onClose();
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            send();
          }
        }}
        className="w-full px-2.5 py-1.5 text-xs border border-input bg-background text-foreground rounded resize-none focus:outline-none focus:ring-2 focus:ring-ring/15"
      />
      <div className="mt-1.5 flex justify-end gap-1.5 text-xs font-medium">
        <button
          type="button"
          onClick={onClose}
          className="h-7 px-2.5 rounded text-muted-foreground hover:bg-accent"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={send}
          disabled={!text.trim() || sending}
          className="h-7 px-2.5 rounded bg-primary text-primary-foreground disabled:opacity-50"
        >
          Send to agent
        </button>
      </div>
    </div>
  );
}
