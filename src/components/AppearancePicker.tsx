import { MODES, THEMES, type Appearance } from '../hooks/useAppearance';
import { FoodArt } from './FoodArt';
import { Segments } from './Segments';

interface Props {
  appearance: Appearance;
  dark: boolean;
  onChange: (next: Partial<Appearance>) => void;
}

export function AppearancePicker({ appearance, dark, onChange }: Props) {
  return (
    <>
      <Segments
        label="Helligkeit"
        options={MODES}
        value={appearance.mode}
        onChange={(mode) => onChange({ mode })}
      />
      <div className="themes" role="group" aria-label="Theme">
        {THEMES.map(({ id, name, description }) => (
          <button
            key={id}
            type="button"
            className="theme-tile"
            data-theme={id}
            data-scheme={dark ? 'dark' : 'light'}
            aria-pressed={id === appearance.theme}
            onClick={() => onChange({ theme: id })}
          >
            <span className="theme-shelf">
              <FoodArt art="greens" />
              <FoodArt art="milk" />
              <FoodArt art="pepper" />
            </span>
            <span className="theme-text">
              <b>{name}</b>
              <span className="muted">{description}</span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
