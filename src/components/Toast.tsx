import { useEffect, useRef } from 'react';
import type { Notice } from '../hooks/useKitchen';
import { Icon } from './Icon';

interface Props {
  notice: Notice;
  onUndo: () => void;
  onDismiss: () => void;
}

const VISIBLE_MS = 10_000;

export function Toast({ notice, onUndo, onDismiss }: Props) {
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });
  useEffect(() => {
    // Failures have no undo and stay until they are read.
    if (!notice.undo) return;
    const timer = window.setTimeout(() => dismiss.current(), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <div className="toast">
      <span>{notice.text}</span>
      {notice.undo && (
        <button type="button" className="toast-undo" onClick={onUndo}>
          Rückgängig
        </button>
      )}
      <button
        type="button"
        className="icon-button"
        aria-label="Meldung schließen"
        onClick={onDismiss}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
