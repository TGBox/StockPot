import { readRecipePage } from '../domain/recipeImport';
import type { RecipeDraft } from '../domain/recipes';

/**
 * Browsers may not read pages of other sites, and StockPot has no server of its own. This service
 * fetches the page instead. It learns the address of the recipe, but nothing about the stock.
 */
const READER = 'https://r.jina.ai/';
const TIMEOUT_MS = 30_000;

export type LoadProblem = 'offline' | 'busy' | 'blocked' | 'empty';

export class LoadError extends Error {
  constructor(readonly problem: LoadProblem) {
    super(problem);
  }
}

/** Loads the page and reads its recipe. Throws a `LoadError`, or the reason of the signal. */
export async function loadRecipe(url: string, signal: AbortSignal): Promise<RecipeDraft> {
  let html: string;
  try {
    const response = await fetch(READER + url, {
      headers: { 'X-Return-Format': 'html' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    if (response.status === 429) throw new LoadError('busy');
    if (!response.ok) throw new LoadError('blocked');
    html = await response.text();
  } catch (error) {
    signal.throwIfAborted();
    throw error instanceof LoadError ? error : new LoadError('offline');
  }
  const recipe = readRecipePage(html);
  if (!recipe) throw new LoadError('empty');
  return { ...recipe, source: url };
}
