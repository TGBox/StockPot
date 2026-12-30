import { Icon } from './Icon';

interface Props {
  label: string;
  /** Opens the camera instead of the photo library on phones. */
  camera?: boolean;
  className?: string;
  onPhoto: (photo: File) => void;
}

export function PhotoButton({ label, camera, className = '', onPhoto }: Props) {
  return (
    <label className={`button photo-button ${className}`}>
      <Icon name={camera ? 'camera' : 'image'} />
      {label}
      <input
        type="file"
        accept="image/*"
        capture={camera ? 'environment' : undefined}
        onChange={(event) => {
          const photo = event.target.files?.[0];
          // Cleared, so the same photo can be chosen again.
          event.target.value = '';
          if (photo) onPhoto(photo);
        }}
      />
    </label>
  );
}
