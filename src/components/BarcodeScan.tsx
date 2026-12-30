import { useEffect, useRef, useState, type FormEvent } from 'react';
import { findProduct, isBarcode, type Product } from '../barcode/findProduct';
import { readBarcode } from '../barcode/readBarcode';
import type { IsoDate } from '../domain/dates';
import type { FoodItem } from '../domain/food';
import { useBarcodeCamera, type CameraState } from '../hooks/useBarcodeCamera';
import { PhotoButton } from './PhotoButton';

interface Props {
  /** Food of the past, too, because its barcodes are known already. */
  food: FoodItem[];
  today: IsoDate;
  onProduct: (product: Product) => void;
}

const CAMERA_TEXTS: Record<CameraState, string> = {
  starting: 'Kamera wird gestartet',
  on: 'Halte den Strichcode nah und möglichst gerade ins Bild.',
  denied:
    'StockPot darf die Kamera nicht benutzen. Erlaub sie in den Einstellungen des Browsers, nimm ein Foto oder tipp die Nummer ein.',
  missing: 'Hier ist keine Kamera verfügbar. Nimm ein Foto oder tipp die Nummer ein.',
  broken:
    'Der Barcode-Leser konnte nicht geladen werden. Tipp die Nummer ein oder versuch es mit Internetverbindung noch einmal.',
};

export function BarcodeScan({ food, today, onProduct }: Props) {
  const [isSearching, setIsSearching] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const abort = useRef<AbortController>(null);
  useEffect(() => () => abort.current?.abort(), []);

  async function search(code: string) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setError('');
    setIsSearching(true);
    try {
      onProduct(await findProduct(code, food, today, controller.signal));
    } catch {
      // The dialog was closed or another code was searched.
    }
  }
  const { video, state } = useBarcodeCamera((code) => void search(code));

  async function readPhoto(photo: File) {
    setError('');
    try {
      const code = await readBarcode(photo);
      if (code) return await search(code);
      setError('Auf dem Foto ist kein Barcode zu erkennen. Fotografiere ihn nah und scharf.');
    } catch {
      setError('Dieses Bild lässt sich nicht lesen. Nimm ein Foto im Format JPEG oder PNG.');
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const code = typed.replace(/\s/g, '');
    if (!isBarcode(code)) {
      return setError('Diese Nummer stimmt nicht. Tipp alle Ziffern unter dem Strichcode ab.');
    }
    void search(code);
  }

  const hasCamera = state === 'starting' || state === 'on';
  return (
    <div className="choices">
      <video
        ref={video}
        className="barcode-video"
        hidden={!hasCamera || isSearching}
        muted
        playsInline
        aria-label="Kamerabild"
      />
      <p role="status">{isSearching ? 'Produkt wird gesucht' : CAMERA_TEXTS[state]}</p>
      {!isSearching && (
        <>
          <PhotoButton label="Foto vom Barcode" className="secondary" onPhoto={readPhoto} />
          <form className="add-line" onSubmit={submit} noValidate>
            <input
              aria-label="Nummer unter dem Strichcode"
              placeholder="Oder Nummer eintippen"
              inputMode="numeric"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
            <button type="submit" className="button">
              Suchen
            </button>
          </form>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="muted">
        Das Kamerabild bleibt auf deinem Gerät. Nur die Nummer geht an die offene Datenbank{' '}
        <a href="https://de.openfoodfacts.org" target="_blank" rel="noreferrer">
          Open Food Facts
        </a>
        , von dort kommen Name und Menge.
      </p>
    </div>
  );
}
