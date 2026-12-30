import { useCallback, useEffect, useState } from 'react';
import { stepAmount, type FoodDraft, type FoodItem, type Outcome } from '../domain/food';
import type { FoodRepository } from '../storage/foodRepository';

export interface Notice {
  text: string;
  /** Entry as it was before the change; `null` means it did not exist. */
  undo?: { id: string; before: FoodItem | null };
}

const SAVE_FAILED =
  'Der Browser konnte nicht speichern. Gib Speicherplatz frei und versuch es noch einmal.';

/** `crypto.randomUUID` is missing on plain http, for example when a phone opens the dev server. */
function createId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export function useFood(repository: FoodRepository) {
  const [items, setItems] = useState(() => repository.load());
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => repository.subscribe(setItems), [repository]);

  const commit = useCallback(
    (next: FoodItem[], message: Notice | null) => {
      try {
        repository.save(next);
      } catch {
        setNotice({ text: SAVE_FAILED });
        return false;
      }
      setItems(next);
      setNotice(message);
      return true;
    },
    [repository],
  );

  const stamp = () => new Date().toISOString();

  const replace = (changed: FoodItem, message: Notice | null) =>
    commit(
      items.map((item) => (item.id === changed.id ? changed : item)),
      message,
    );

  function save(draft: FoodDraft, id?: string) {
    const before = items.find((item) => item.id === id) ?? null;
    const item: FoodItem = {
      ...before,
      ...draft,
      id: before?.id ?? createId(),
      updatedAt: stamp(),
    };
    const message = { text: `${item.name} gespeichert`, undo: { id: item.id, before } };
    return before ? replace(item, message) : commit([...items, item], message);
  }

  function finish(item: FoodItem, outcome: Outcome) {
    const verb = outcome === 'used' ? 'aufgebraucht' : 'weggeworfen';
    return replace(
      { ...item, outcome, updatedAt: stamp() },
      { text: `${item.name} ${verb}`, undo: { id: item.id, before: item } },
    );
  }

  function step(item: FoodItem, direction: 1 | -1) {
    const amount = stepAmount(item, direction);
    if (amount === 0) finish(item, 'used');
    else replace({ ...item, amount, updatedAt: stamp() }, null);
  }

  function undo() {
    if (!notice?.undo) return;
    const { id, before } = notice.undo;
    if (before) replace({ ...before, updatedAt: stamp() }, null);
    else
      commit(
        items.filter((item) => item.id !== id),
        null,
      );
  }

  return { items, notice, save, finish, step, undo, dismissNotice: () => setNotice(null) };
}
