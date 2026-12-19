import { expect, type Page, test } from '@playwright/test';
import { PNG } from 'pngjs';

function solidPng(width: number, height: number, color: [number, number, number]): Buffer {
  const png = new PNG({ width, height });
  for (let offset = 0; offset < png.data.length; offset += 4) {
    png.data[offset] = color[0];
    png.data[offset + 1] = color[1];
    png.data[offset + 2] = color[2];
    png.data[offset + 3] = 255;
  }
  return PNG.sync.write(png);
}

async function dropPng(page: Page, data: Buffer) {
  const transfer = await page.evaluateHandle(
    (bytes) => {
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array(bytes)], 'sheet.png', { type: 'image/png' }));
      return dt;
    },
    [...data],
  );
  await page.dispatchEvent('body', 'drop', { dataTransfer: transfer });
}

/** Delay the worker request so an export is still running when the test acts. */
async function delayWorker(page: Page, ms: number) {
  await page.addInitScript((delay) => {
    const original = Worker.prototype.postMessage as unknown as (
      this: Worker,
      ...args: unknown[]
    ) => void;
    (Worker.prototype as unknown as { postMessage: (...args: unknown[]) => void }).postMessage =
      function (this: Worker, ...args: unknown[]) {
        setTimeout(() => {
          try {
            original.apply(this, args);
          } catch {
            // The worker may have been terminated on purpose.
          }
        }, delay);
      };
  }, ms);
}

test('the last selected sample wins when two loads overlap', async ({ page }) => {
  await page.route('**/samples/slime.png', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });

  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try the slime' }).click();
  await page.getByRole('button', { name: 'Try Mira' }).click();

  await page.waitForTimeout(2500);
  await expect(page.getByLabel('Speed (fps)')).toHaveValue('24');
});

test('changing the sheet during an export does not download a stale file', async ({ page }) => {
  await delayWorker(page, 1200);
  let downloads = 0;
  page.on('download', () => downloads++);

  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try the slime' }).click();
  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();

  await page.getByRole('button', { name: /Download GIF/ }).click();
  await expect(page.getByText('Encoding…').first()).toBeVisible();
  await page.getByRole('button', { name: 'Change sheet' }).click();

  await page.waitForTimeout(2500);
  expect(downloads).toBe(0);
});

test('changing format during an export cancels the stale job', async ({ page }) => {
  await delayWorker(page, 1200);
  let downloads = 0;
  page.on('download', () => downloads++);

  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try the slime' }).click();
  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();

  await page.getByRole('button', { name: /Download GIF/ }).click();
  await expect(page.getByText('Encoding…').first()).toBeVisible();
  await page.getByLabel('Format').selectOption('apng');

  await page.waitForTimeout(2500);
  expect(downloads).toBe(0);
  await expect(page.getByRole('button', { name: /Download APNG/ })).toBeEnabled();
});

test('rapid export clicks start a single job', async ({ page }) => {
  await delayWorker(page, 800);
  let downloads = 0;
  page.on('download', () => downloads++);

  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try the slime' }).click();
  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();

  await page.getByRole('button', { name: /Download GIF/ }).evaluate((button) => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });

  await page.waitForTimeout(3000);
  expect(downloads).toBe(1);
});

test('invalid and oversized sheets report an error and leave the uploader usable', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  const input = page.locator('input[type="file"]');

  await input.setInputFiles({
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from('this is not an image'),
  });
  await expect(page.getByRole('alert')).toContainText(/Could not read that image/);

  await input.setInputFiles({
    name: 'too-wide.png',
    mimeType: 'image/png',
    buffer: solidPng(9000, 1, [255, 0, 0]),
  });
  await expect(page.getByRole('alert')).toContainText(/8192px on a side/);

  await input.setInputFiles({
    name: 'valid.png',
    mimeType: 'image/png',
    buffer: solidPng(64, 64, [0, 128, 0]),
  });
  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();
});

test('the sheet preview updates when a replacement sheet has the same size', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'red.png',
    mimeType: 'image/png',
    buffer: solidPng(64, 64, [255, 0, 0]),
  });
  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();

  await dropPng(page, solidPng(64, 64, [0, 0, 255]));

  // Frame thumbnails redraw from the new sheet, so wait for one of them.
  await page.waitForFunction(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.frame-chip__canvas');
    return canvas?.getContext('2d')?.getImageData(0, 0, 1, 1).data[2] === 255;
  });

  const previewPixel = await page.locator('.sheet-preview__canvas').evaluate((canvas) => {
    const element = canvas as HTMLCanvasElement;
    const context = element.getContext('2d');
    const x = Math.floor(element.width / 8);
    const y = Math.floor(element.height / 8);
    return [...(context?.getImageData(x, y, 1, 1).data ?? [])];
  });
  expect(previewPixel.slice(0, 4)).toEqual([0, 0, 255, 255]);
});

test('a tall sheet preview stays bounded instead of allocating millions of pixels', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'tall.png',
    mimeType: 'image/png',
    buffer: solidPng(16, 1024, [255, 0, 0]),
  });
  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();

  const box = await page.locator('.sheet-preview__canvas').boundingBox();
  if (!box) throw new Error('Sheet preview has no bounding box');
  expect(box.height).toBeLessThanOrEqual(521);
  expect(box.width).toBeLessThanOrEqual(761);
});

test('a multi-megapixel sheet loads and slices', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'large.png',
    mimeType: 'image/png',
    buffer: solidPng(2048, 2048, [20, 40, 80]),
  });

  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByText('16 frames · 512×512px')).toBeVisible();
});

test('excluded frames follow their cell when the grid order changes', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try the slime' }).click();
  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();

  await page.locator('.frame-chip').nth(1).click();
  await expect(page.getByText('7 frames', { exact: false })).toBeVisible();

  await page.getByText('Advanced options').click();
  await page.getByLabel('Frame order').selectOption('column-major');

  // Row 0, column 1 was excluded. Column-major puts that same cell at index 2.
  await expect(page.locator('.frame-chip').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.frame-chip').nth(2)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('7 frames', { exact: false })).toBeVisible();
});
