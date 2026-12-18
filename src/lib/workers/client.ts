import type { SpriteProject } from '../spritesheet/types';
import type {
  EncodeDone,
  EncodeOptions,
  EncodeRequest,
  EncodeResponse,
  ExportFormat,
} from './protocol';

interface Pending {
  resolve: (value: EncodeDone) => void;
  reject: (error: Error) => void;
  onProgress?: (progress: number, label?: string) => void;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function failAll(error: Error): void {
  for (const entry of pending.values()) entry.reject(error);
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;

  worker = new Worker(new URL('../../workers/encoder.worker.ts', import.meta.url), {
    type: 'module',
    name: 'spritesheet-encoder',
  });

  worker.onmessage = (event: MessageEvent<EncodeResponse>) => {
    const message = event.data;
    const entry = pending.get(message.id);
    if (!entry) return;

    if (message.kind === 'progress') {
      entry.onProgress?.(message.progress, message.label);
      return;
    }

    pending.delete(message.id);
    if (message.kind === 'done') entry.resolve(message);
    else entry.reject(new Error(message.message));
  };

  worker.onmessageerror = () => {
    failAll(new Error('The encoder sent an unreadable message.'));
  };

  worker.onerror = (event) => {
    failAll(new Error(event.message || 'The encoder crashed. Try a smaller sheet.'));
    worker?.terminate();
    worker = null;
  };

  return worker;
}

/** Stop the running encoder and reject anything waiting on it. */
export function cancelEncoding(): void {
  if (!worker) return;
  failAll(new Error('Encoding cancelled.'));
  worker.terminate();
  worker = null;
}

/** Encode in a Web Worker so the UI stays responsive. */
export function encodeProject(
  format: ExportFormat,
  project: SpriteProject,
  options: EncodeOptions,
  onProgress?: (progress: number, label?: string) => void,
): Promise<EncodeDone> {
  const id = nextId++;
  return new Promise<EncodeDone>((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    const request: EncodeRequest = { id, format, project, options };
    try {
      getWorker().postMessage(request);
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error('Could not start the encoder.'));
    }
  });
}
