import { useEffect, useRef, useState } from 'react';
import type { IsoDate } from '../domain/dates';
import type { FoodDraft } from '../domain/food';
import { parseReceipt, type ReceiptItem } from '../domain/receipt';
import { ReadError, readReceipt, type ReadStep } from '../ocr/readReceipt';
import { PhotoButton } from './PhotoButton';
import { ReceiptReview } from './ReceiptReview';

interface Props {
  photo: File;
  today: IsoDate;
  onPhoto: (photo: File) => void;
  onManual: () => void;
  /** Returns false when the entries could not be stored. */
  onSave: (drafts: FoodDraft[]) => boolean;
}

type State = ReadStep | { step: 'done'; items: ReceiptItem[] } | { step: 'failed'; text: string };

const INTRO =
  'Auf dem Kassenzettel steht kein Ablaufdatum. Die Haltbarkeit ist deshalb geschätzt. Schau kurz drüber, bevor du alles übernimmst.';
const NOTHING_FOUND =
  'Auf dem Foto wurden keine Lebensmittel erkannt. Fotografiere den Zettel gerade, bei gutem Licht und möglichst nah.';
const FAILURES = {
  photo: 'Dieses Bild lässt sich nicht öffnen. Nimm ein Foto im Format JPEG oder PNG.',
  load: 'Die Texterkennung konnte nicht geladen werden. Beim ersten Kassenzettel brauchst du eine Internetverbindung.',
};

export function ReceiptScan({ photo, today, onPhoto, onManual, onSave }: Props) {
  const [state, setState] = useState<State>({ step: 'load' });
  const preview = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(photo);
    if (preview.current) preview.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    const abort = new AbortController();
    readReceipt(photo, setState, abort.signal).then(
      (text) => {
        if (abort.signal.aborted) return;
        const items = parseReceipt(text);
        setState(items.length ? { step: 'done', items } : { step: 'failed', text: NOTHING_FOUND });
      },
      (error: unknown) => {
        if (abort.signal.aborted) return;
        const reason = error instanceof ReadError ? error.reason : 'load';
        setState({ step: 'failed', text: FAILURES[reason] });
      },
    );
    return () => abort.abort();
  }, [photo]);

  if (state.step === 'done') {
    return <ReceiptReview intro={INTRO} items={state.items} today={today} onSave={onSave} />;
  }
  if (state.step === 'failed') {
    return (
      <div className="choices">
        <p className="error" role="alert">
          {state.text}
        </p>
        <PhotoButton camera label="Neu fotografieren" className="phone-only" onPhoto={onPhoto} />
        <PhotoButton label="Anderes Foto auswählen" className="secondary" onPhoto={onPhoto} />
        <button type="button" className="button secondary" onClick={onManual}>
          Von Hand eintragen
        </button>
      </div>
    );
  }
  return (
    <>
      <img ref={preview} className="receipt-photo" alt="Dein Kassenzettel" />
      <div className="progress">
        <p role="status">
          {state.step === 'load' ? 'Texterkennung wird vorbereitet' : 'Lebensmittel werden erkannt'}
        </p>
        <progress
          aria-label="Fortschritt"
          value={state.step === 'read' ? state.progress : undefined}
        />
      </div>
    </>
  );
}
