import { useEffect, useRef, useState } from 'react';
import { readBarcode } from '../barcode/readBarcode';

const PAUSE_MS = 60;

/**
 * Ways to look at a picture, taken in turn. The reader misses blurred codes unless they are
 * enlarged, and codes that are tilted by about 30 degrees unless they are turned back.
 */
const VIEWS = [
  { part: 1, scale: 1, turn: 0 },
  { part: 2 / 3, scale: 2, turn: 0 },
  { part: 1, scale: 1, turn: Math.PI / 6 },
  { part: 1, scale: 1, turn: -Math.PI / 6 },
];

export type CameraState = 'starting' | 'on' | 'denied' | 'missing' | 'broken';

/** Shows the camera in a video element and reports the first barcode that was read twice in a row. */
export function useBarcodeCamera(onCode: (code: string) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>('starting');
  const report = useRef(onCode);
  useEffect(() => {
    report.current = onCode;
  });

  useEffect(() => {
    let isActive = true;
    let stream: MediaStream | undefined;
    let timer = 0;
    const stop = () => {
      isActive = false;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };

    async function start() {
      const element = video.current;
      // Browsers leave out `mediaDevices` on plain http.
      if (!element || !navigator.mediaDevices) return setState('missing');
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (!isActive) return stop();
        element.srcObject = stream;
        await element.play();
      } catch (error) {
        const isDenied = error instanceof DOMException && error.name === 'NotAllowedError';
        if (isActive) setState(isDenied ? 'denied' : 'missing');
        return;
      }
      if (!isActive) return;
      setState('on');

      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      let last: string | null = null;
      let turn = 0;
      const look = async () => {
        if (!context || !element.videoWidth) return null;
        const view = VIEWS[turn++ % VIEWS.length];
        canvas.width = Math.round(element.videoWidth * view.part * view.scale);
        canvas.height = Math.round(element.videoHeight * view.part * view.scale);
        context.translate(canvas.width / 2, canvas.height / 2);
        context.rotate(view.turn);
        context.scale(view.scale, view.scale);
        context.drawImage(element, -element.videoWidth / 2, -element.videoHeight / 2);
        return readBarcode(context.getImageData(0, 0, canvas.width, canvas.height));
      };
      const next = async () => {
        try {
          const code = await look();
          if (!isActive) return;
          // The check digit alone lets one in ten misreadings pass.
          if (code && code === last) {
            stop();
            return report.current(code);
          }
          last = code ?? last;
        } catch {
          stop();
          return setState('broken');
        }
        timer = window.setTimeout(() => void next(), PAUSE_MS);
      };
      void next();
    }
    void start();
    return stop;
  }, []);

  return { video, state };
}
