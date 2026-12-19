import { encodeAnimatedWebp } from '../lib/encoders/animated-webp';
import { encodeApng } from '../lib/encoders/apng';
import { encodeAseprite } from '../lib/encoders/aseprite';
import { encodeBmp } from '../lib/encoders/bmp';
import { encodeWithCanvas } from '../lib/encoders/canvas';
import { encodeFlic } from '../lib/encoders/flic';
import { encodeGif } from '../lib/encoders/gif';
import { encodeIco } from '../lib/encoders/ico';
import { encodePcx } from '../lib/encoders/pcx';
import { encodePixlyFiles } from '../lib/encoders/pixly';
import { encodePngFrames } from '../lib/encoders/png';
import { encodeQoi } from '../lib/encoders/qoi';
import { encodeTga } from '../lib/encoders/tga';
import type { EncodedFile } from '../lib/encoders/types';
import { zipFiles } from '../lib/encoders/zip';
import { prepareProject } from '../lib/spritesheet/project';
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

function sendProgress(id: number, progress: number, label?: string): void {
  scope.postMessage({ id, kind: 'progress', progress, label });
}

/** One file stays as-is; several are packed into a ZIP. */
function bundle(files: EncodedFile[], zipName: string): EncodedFile {
  return files.length === 1 ? files[0] : zipFiles(files, { name: zipName });
}

scope.onmessage = async (event) => {
  const { id, format, project, options } = event.data;

  try {
    const scaled = prepareProject(project, options.scale);

    switch (format) {
      case 'gif': {
        const file = encodeGif(scaled, {
          loop: options.loop,
          onProgress: (progress, label) => sendProgress(id, progress, label),
        });
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'apng': {
        const file = encodeApng(scaled, { loop: options.loop });
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'webp-animated': {
        const file = await encodeAnimatedWebp(scaled, {
          quality: options.quality,
          loop: options.loop,
          onProgress: (progress, label) => sendProgress(id, progress, label),
        });
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'aseprite': {
        const file = encodeAseprite(scaled);
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'flic': {
        const file = encodeFlic(scaled, {
          variant: options.flicVariant,
          background: options.background,
        });
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'pixly': {
        const file = encodePixlyFiles(scaled);
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'png-frames': {
        const file = bundle(encodePngFrames(scaled.frames), 'png-frames.zip');
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'bmp-frames': {
        const file = bundle(
          scaled.frames.map((frame) => encodeBmp(frame)),
          'bmp-frames.zip',
        );
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'tga-frames': {
        const file = bundle(
          scaled.frames.map((frame) => encodeTga(frame)),
          'tga-frames.zip',
        );
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'qoi-frames': {
        const file = bundle(
          scaled.frames.map((frame) => encodeQoi(frame)),
          'qoi-frames.zip',
        );
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'pcx-frames': {
        const file = bundle(
          scaled.frames.map((frame) => encodePcx(frame, { background: options.background })),
          'pcx-frames.zip',
        );
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'ico': {
        const file = bundle(
          scaled.frames.map((frame) => encodeIco(frame)),
          'ico-frames.zip',
        );
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      case 'webp-frames':
      case 'jpeg-frames': {
        const mimeType = format === 'webp-frames' ? 'image/webp' : 'image/jpeg';
        const files: EncodedFile[] = [];
        for (let index = 0; index < scaled.frames.length; index++) {
          files.push(
            await encodeWithCanvas(scaled.frames[index], mimeType, {
              quality: options.quality,
              background: options.background,
            }),
          );
          sendProgress(
            id,
            (index + 1) / scaled.frames.length,
            `Encoding frame ${index + 1} of ${scaled.frames.length}`,
          );
        }
        const file = bundle(files, `${format}.zip`);
        sendDone({ id, name: file.name, mimeType: file.mimeType }, file.data);
        return;
      }

      default:
        scope.postMessage({
          id,
          kind: 'error',
          message: `Unknown export format: ${String(format)}`,
        });
    }
  } catch (error) {
    scope.postMessage({
      id,
      kind: 'error',
      message: error instanceof Error ? error.message : 'Encoding failed.',
    });
  }
};
