import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

// The library would otherwise load this file from a public server.
prepareZXingModule({ overrides: { locateFile: () => wasmUrl } });

/** Finds the product code in a picture. The picture is not sent anywhere. */
export async function readBarcode(picture: Blob | ImageData): Promise<string | null> {
  const [result] = await readBarcodes(picture, {
    formats: ['EAN13', 'EAN8'],
    tryHarder: true,
    maxNumberOfSymbols: 1,
  });
  return result?.isValid ? result.text : null;
}
