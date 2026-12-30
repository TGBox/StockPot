import type { Worker } from 'tesseract.js';
import { joinWords } from '../domain/receipt';
import { cleanPhoto } from './cleanImage';

declare const __OCR_PATH__: string;

export type ReadStep = { step: 'load' } | { step: 'read'; progress: number };

/** Why a photo could not be read: the image itself, or the recognition that did not load. */
export class ReadError extends Error {
  constructor(readonly reason: 'photo' | 'load') {
    super(reason);
  }
}

/** Reads the text of a photo on this device. The photo is not sent anywhere. */
export async function readReceipt(
  photo: Blob,
  onStep: (step: ReadStep) => void,
  signal: AbortSignal,
): Promise<string> {
  onStep({ step: 'load' });
  const image = await cleanPhoto(photo).catch(() => {
    throw new ReadError('photo');
  });
  signal.throwIfAborted();

  const base = new URL(__OCR_PATH__, document.baseURI).href;
  let worker: Worker | undefined;
  try {
    const { createWorker, PSM } = await import('tesseract.js');
    worker = await new Promise<Worker>((resolve, reject) => {
      createWorker('deu', undefined, {
        workerPath: `${base}worker.min.js`,
        workerBlobURL: false,
        corePath: base,
        langPath: base,
        // The service worker already keeps the files.
        cacheMethod: 'none',
        logger: ({ status, progress }) => {
          if (status === 'recognizing text' && !signal.aborted) onStep({ step: 'read', progress });
        },
        // The promise alone never settles when the language file is missing.
        errorHandler: reject,
      }).then(resolve, reject);
    });
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN });
    const { data } = await worker.recognize(image, { rotateAuto: true }, { blocks: true });
    signal.throwIfAborted();
    return (data.blocks ?? [])
      .flatMap((block) => block.paragraphs)
      .flatMap((paragraph) => paragraph.lines)
      .map((line) => joinWords(line.words))
      .join('\n');
  } catch (error) {
    signal.throwIfAborted();
    console.error('Text recognition failed', error);
    throw new ReadError('load');
  } finally {
    await worker?.terminate();
  }
}
