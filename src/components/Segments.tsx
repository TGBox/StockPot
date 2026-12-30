interface Props<T extends string> {
  label: string;
  options: readonly { readonly id: T; readonly name: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A small set of choices of which exactly one is active. */
export function Segments<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map(({ id, name }) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}
