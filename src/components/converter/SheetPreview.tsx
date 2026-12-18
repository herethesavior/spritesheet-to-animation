import type { MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { cellIndex, type GridGeometry } from '../../lib/spritesheet/grid';
import type { GridSettings, RgbaImage } from '../../lib/spritesheet/types';

interface SheetPreviewProps {
  sheet: RgbaImage;
  geometry: GridGeometry | null;
  order: GridSettings['order'];
  excluded: ReadonlySet<number>;
  onToggle: (index: number) => void;
}

/**
 * The uploaded sheet with a numbered grid overlay. Clicking a cell includes
 * or excludes that frame.
 */
export function SheetPreview({ sheet, geometry, order, excluded, onToggle }: SheetPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scaledRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const [availableWidth, setAvailableWidth] = useState(0);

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
    const displayWidth = Math.min(availableWidth, 760);
    const displayHeight = Math.max(1, Math.round((displayWidth * sheet.height) / sheet.width));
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
    // would double memory for large sheets.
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
        const isExcluded = excluded.has(index);

        if (isExcluded) {
          context.fillStyle = 'rgba(22, 19, 15, 0.55)';
          context.fillRect(x, y, width, height);
        }

        context.strokeStyle = isExcluded ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 90, 31, 0.95)';
        context.strokeRect(x + line / 2, y + line / 2, width - line, height - line);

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
  }, [sheet, geometry, order, excluded, availableWidth]);

  function handleClick(event: MouseEvent<HTMLCanvasElement>): void {
    if (!geometry) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * sheet.width;
    const y = ((event.clientY - rect.top) / rect.height) * sheet.height;

    const col = Math.floor((x - geometry.originX) / geometry.strideX);
    const row = Math.floor((y - geometry.originY) / geometry.strideY);
    if (col < 0 || row < 0 || col >= geometry.columns || row >= geometry.rows) return;

    const left = geometry.originX + col * geometry.strideX;
    const top = geometry.originY + row * geometry.strideY;
    if (x >= left + geometry.frameWidth || y >= top + geometry.frameHeight) return;

    onToggle(cellIndex(row, col, geometry.columns, geometry.rows, order));
  }

  return (
    <div ref={containerRef} className="sheet-preview">
      <canvas
        ref={canvasRef}
        className="sheet-preview__canvas"
        onClick={handleClick}
        aria-label={
          geometry
            ? `Sprite sheet with ${geometry.cells} numbered cells. Click a cell to include or exclude it.`
            : 'Uploaded sprite sheet.'
        }
        role="img"
      />
    </div>
  );
}
