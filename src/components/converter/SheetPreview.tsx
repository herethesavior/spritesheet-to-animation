import type { MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { cellIndex, type GridGeometry } from '../../lib/spritesheet/grid';
import type { GridSettings, RgbaImage } from '../../lib/spritesheet/types';

/** Keep the preview readable without letting a tall sheet balloon memory. */
const MAX_PREVIEW_HEIGHT = 520;

interface SheetPreviewProps {
  sheet: RgbaImage;
  geometry: GridGeometry | null;
  order: GridSettings['order'];
  excluded: ReadonlySet<number>;
  /** Cells the current settings will never include (empty cells when skipped). */
  locked: ReadonlySet<number>;
  onToggle: (index: number) => void;
}

/**
 * The uploaded sheet with a numbered grid overlay. Clicking a cell includes
 * or excludes that frame.
 */
export function SheetPreview({
  sheet,
  geometry,
  order,
  excluded,
  locked,
  onToggle,
}: SheetPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scaledRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const sourceRef = useRef<RgbaImage | null>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      setAvailableWidth(entries[0]?.contentRect.width ?? 0);
    });
    observer.observe(element);
    setAvailableWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || availableWidth === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Bound both axes: a tall narrow sheet must not allocate a canvas millions
    // of pixels high just because its width fits.
    const fit = Math.min(
      Math.min(availableWidth, 760) / sheet.width,
      MAX_PREVIEW_HEIGHT / sheet.height,
    );
    const displayWidth = Math.max(1, Math.round(sheet.width * fit));
    const displayHeight = Math.max(1, Math.round(sheet.height * fit));
    const pixelWidth = Math.round(displayWidth * dpr);
    const pixelHeight = Math.round(displayHeight * dpr);

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      canvas.style.width = `${displayWidth}px`;
      canvas.style.height = `${displayHeight}px`;
    }

    const context = canvas.getContext('2d');
    if (!context) return;

    // Cache only the display-sized sheet. Keeping a full-resolution copy
    // would double memory for large sheets. The key must also change when the
    // pixels change: two different sheets can share the same dimensions.
    if (sourceRef.current !== sheet) {
      sourceRef.current = sheet;
      scaledRef.current = null;
    }
    const key = `${sheet.width}x${sheet.height}@${pixelWidth}x${pixelHeight}`;
    let scaled = scaledRef.current;
    if (!scaled || scaled.key !== key) {
      const source = document.createElement('canvas');
      source.width = sheet.width;
      source.height = sheet.height;
      const sourceContext = source.getContext('2d');
      if (!sourceContext) return;
      sourceContext.putImageData(
        new ImageData(sheet.data as Uint8ClampedArray<ArrayBuffer>, sheet.width, sheet.height),
        0,
        0,
      );

      const scaledCanvas = document.createElement('canvas');
      scaledCanvas.width = pixelWidth;
      scaledCanvas.height = pixelHeight;
      const scaledContext = scaledCanvas.getContext('2d');
      if (!scaledContext) return;
      scaledContext.imageSmoothingEnabled = false;
      scaledContext.drawImage(source, 0, 0, pixelWidth, pixelHeight);

      scaled = { key, canvas: scaledCanvas };
      scaledRef.current = scaled;
    }

    context.clearRect(0, 0, pixelWidth, pixelHeight);
    context.drawImage(scaled.canvas, 0, 0);

    if (!geometry) return;

    const scaleX = canvas.width / sheet.width;
    const scaleY = canvas.height / sheet.height;
    const line = Math.max(1, Math.round(dpr));
    context.lineWidth = line;

    for (let row = 0; row < geometry.rows; row++) {
      for (let col = 0; col < geometry.columns; col++) {
        const index = cellIndex(row, col, geometry.columns, geometry.rows, order);
        const x = (geometry.originX + col * geometry.strideX) * scaleX;
        const y = (geometry.originY + row * geometry.strideY) * scaleY;
        const width = geometry.frameWidth * scaleX;
        const height = geometry.frameHeight * scaleY;
        const isLocked = locked.has(index);
        const isExcluded = excluded.has(index) || isLocked;

        if (isExcluded) {
          context.fillStyle = 'rgba(22, 19, 15, 0.55)';
          context.fillRect(x, y, width, height);
        }

        context.strokeStyle = isExcluded ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 90, 31, 0.95)';
        context.strokeRect(x + line / 2, y + line / 2, width - line, height - line);

        if (hovered === index && !isLocked) {
          context.fillStyle = 'rgba(255, 90, 31, 0.16)';
          context.fillRect(x, y, width, height);
          context.strokeStyle = 'rgba(255, 90, 31, 1)';
          context.lineWidth = line * 2;
          context.strokeRect(
            x + line,
            y + line,
            Math.max(0, width - line * 2),
            Math.max(0, height - line * 2),
          );
          context.lineWidth = line;
        }

        if (width > 30 && height > 22) {
          const label = String(index + 1);
          const fontSize = Math.max(9, Math.round(10 * dpr));
          context.font = `600 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
          const padding = Math.round(3 * dpr);
          const chipWidth = context.measureText(label).width + padding * 2;
          const chipHeight = fontSize + padding * 2;

          context.fillStyle = 'rgba(22, 19, 15, 0.78)';
          context.fillRect(x + 2 * dpr, y + 2 * dpr, chipWidth, chipHeight);
          context.fillStyle = '#ffffff';
          context.fillText(label, x + 2 * dpr + padding, y + 2 * dpr + fontSize + padding * 0.35);
        }
      }
    }
  }, [sheet, geometry, order, excluded, locked, availableWidth, hovered]);

  function hitTest(event: MouseEvent<HTMLCanvasElement>): number | null {
    if (!geometry) return null;
    const canvas = canvasRef.current;
    if (!canvas) return null;

    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * sheet.width;
    const y = ((event.clientY - rect.top) / rect.height) * sheet.height;

    const col = Math.floor((x - geometry.originX) / geometry.strideX);
    const row = Math.floor((y - geometry.originY) / geometry.strideY);
    if (col < 0 || row < 0 || col >= geometry.columns || row >= geometry.rows) return null;

    const left = geometry.originX + col * geometry.strideX;
    const top = geometry.originY + row * geometry.strideY;
    if (x >= left + geometry.frameWidth || y >= top + geometry.frameHeight) return null;

    return cellIndex(row, col, geometry.columns, geometry.rows, order);
  }

  function handleClick(event: MouseEvent<HTMLCanvasElement>): void {
    const index = hitTest(event);
    if (index !== null && !locked.has(index)) onToggle(index);
  }

  function handleMove(event: MouseEvent<HTMLCanvasElement>): void {
    const index = hitTest(event);
    setHovered((current) => (current === index ? current : index));
  }

  return (
    <div ref={containerRef} className="sheet-preview">
      <div className="sheet-preview__mat checkerboard">
        <canvas
          ref={canvasRef}
          className="sheet-preview__canvas"
          style={{ cursor: hovered !== null && locked.has(hovered) ? 'not-allowed' : 'crosshair' }}
          onClick={handleClick}
          onMouseMove={handleMove}
          onMouseLeave={() => setHovered(null)}
          aria-label={
            geometry
              ? `Sprite sheet with ${geometry.cells} numbered cells.${
                  locked.size > 0 ? ' Empty cells are excluded while the skip option is on.' : ''
                } Click a cell to include or exclude it.`
              : 'Uploaded sprite sheet.'
          }
          role="img"
        />
      </div>
    </div>
  );
}
