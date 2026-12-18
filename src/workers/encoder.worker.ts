import { encodeGif } from '../lib/encoders/gif';
import { encodePngFrames } from '../lib/encoders/png';
import { zipFiles } from '../lib/encoders/zip';
import { scaleFrame } from '../lib/spritesheet/transform';
import type { EncodeRequest, EncodeResponse } from '../lib/workers/protocol';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<EncodeRequest>) => void) | null;
  postMessage: (message: EncodeResponse, transfer?: Transferable[]) => void;
};

/** Return the exact ArrayBuffer for a view, copying only if it has an offset. */
function exactBuffer(data: Uint8Array): ArrayBuffer {
  if (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) {
    return data.buffer as ArrayBuffer;
  }
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

function sendDone(base: { id: number; name: string; mimeType: string }, data: Uint8Array): void {
  const buffer = exactBuffer(data);
  scope.postMessage(
    { id: base.id, kind: 'done', name: base.name, mimeType: base.mimeType, data: buffer },
    [buffer],
  );
}

scope.onmessage = (event) => {
  const { id, format, project, options } = event.data;

  try {
    if (format === 'gif') {
      const file = encodeGif(project, {
        scale: options.scale,
        loop: options.loop,
        onProgress: (progress, label) =>
          scope.postMessage({ id, kind: 'progress', progress, label }),
      });
      sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
      return;
    }

    if (format === 'png-frames') {
      const frames = encodePngFrames(
        project.frames.map((frame) => scaleFrame(frame, options.scale)),
      );
      const zip = zipFiles(frames, { name: 'frames.zip' });
      sendDone({ id, name: zip.name, mimeType: zip.mimeType }, zip.data);
      return;
    }

    scope.postMessage({ id, kind: 'error', message: `Unknown export format: ${String(format)}` });
  } catch (error) {
    scope.postMessage({
      id,
      kind: 'error',
      message: error instanceof Error ? error.message : 'Encoding failed.',
    });
  }
};
