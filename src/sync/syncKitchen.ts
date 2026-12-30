import { parseKitchen, type Kitchen, type KitchenStore } from '../storage/kitchenStore';
import { ConflictError, SyncError, type RemoteFile } from './githubFile';
import { isSameKitchen, mergeKitchens } from './mergeKitchen';

const FORMAT = 1;
const ATTEMPTS = 4;

export function parseFile(text: string): Kitchen {
  try {
    const { format, ...tables } = JSON.parse(text) as Record<string, unknown>;
    if (format !== FORMAT) throw new Error('Unknown format');
    return parseKitchen(tables);
  } catch {
    // Never replace a file that this version does not understand.
    throw new SyncError('unreadable');
  }
}

/**
 * Brings the store and the file to the same state.
 * `isActive` is asked after every wait, so nothing happens once syncing was switched off.
 */
export async function syncKitchen(
  store: KitchenStore,
  file: RemoteFile,
  isActive: () => boolean,
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const remote = await file.read();
    if (!isActive()) return;
    // Read only now, so changes made while waiting are included.
    const local = store.load();
    const theirs = remote && parseFile(remote.text);
    const merged = theirs ? mergeKitchens(local, theirs) : local;
    if (!isSameKitchen(merged, local)) {
      try {
        store.save(merged);
      } catch {
        throw new SyncError('storage');
      }
    }
    if (theirs && isSameKitchen(merged, theirs)) return;
    try {
      return await file.write(JSON.stringify({ format: FORMAT, ...merged }), remote?.version);
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      if (attempt === ATTEMPTS) throw new SyncError('busy');
      if (!isActive()) return;
    }
  }
}
