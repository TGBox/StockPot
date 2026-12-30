import { Icon } from './Icon';
import { PhotoButton } from './PhotoButton';

interface Props {
  onPhoto: (photo: File) => void;
  onBarcode: () => void;
  onManual: () => void;
  onLeftover: () => void;
}

export function AddChoice({ onPhoto, onBarcode, onManual, onLeftover }: Props) {
  return (
    <div className="choices">
      <PhotoButton
        camera
        label="Kassenzettel fotografieren"
        className="phone-only"
        onPhoto={onPhoto}
      />
      <PhotoButton
        label="Foto vom Kassenzettel auswählen"
        className="secondary"
        onPhoto={onPhoto}
      />
      <button type="button" className="button secondary" onClick={onBarcode}>
        <Icon name="barcode" />
        Barcode scannen
      </button>
      <button type="button" className="button secondary" onClick={onManual}>
        Von Hand eintragen
      </button>
      <button type="button" className="button secondary" onClick={onLeftover}>
        Reste vom Essen
      </button>
      <p className="muted">
        Leg den Kassenzettel glatt und gerade hin, sodass er das Bild fast ausfüllt. Das Foto bleibt
        auf deinem Gerät.
      </p>
    </div>
  );
}
