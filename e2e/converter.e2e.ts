import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { unzipSync } from 'fflate';
import { PNG } from 'pngjs';
import { parseAnimatedWebp } from '../tests/decoders/animated-webp';
import { parseApng } from '../tests/decoders/apng';
import { decodeAseprite } from '../tests/decoders/ase';

async function openSample(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try the slime' }).click();
  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByText('8 frames', { exact: false })).toBeVisible();
}

async function download(page: Page, button: RegExp): Promise<{ name: string; data: Buffer }> {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).click();
  const download = await downloadPromise;
  const path = await download.path();
  if (!path) throw new Error('Download has no path');
  return { name: download.suggestedFilename(), data: readFileSync(path) };
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

function startsWith(data: Uint8Array, bytes: number[], offset = 0): boolean {
  return bytes.every((byte, index) => data[offset + index] === byte);
}

function entries(data: Buffer): Record<string, Uint8Array> {
  return unzipSync(data);
}

test('home page renders without runtime errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Spritesheet to Animation');
  await page.screenshot({ path: 'test-results/home.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('the Mira sample loads as a 5x5 grid', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try Mira' }).click();

  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByText('25 frames · 256×256px')).toBeVisible();
  await expect(page.getByLabel('Speed (fps)')).toHaveValue('24');
});

test('the soldier sample loads as a 5x1 grid and auto-detects back to it', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try the soldier' }).click();

  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByText('4 frames · 96×96px')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Skip empty cells' })).toBeChecked();
  await expect(page.getByLabel('Rows', { exact: true })).toHaveValue('1');

  // An empty fifth cell and gaps inside the poses must not suggest four rows.
  await page.getByLabel('Columns', { exact: true }).fill('2');
  await page.getByLabel('Rows', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Auto-detect' }).click();
  await expect(page.getByLabel('Columns', { exact: true })).toHaveValue('5');
  await expect(page.getByLabel('Rows', { exact: true })).toHaveValue('1');
});

test('a single image loads as a 1x1 grid', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.locator('input[type=file]').setInputFiles('public/samples/slime-frame.png');

  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByLabel('Columns', { exact: true })).toHaveValue('1');
  await expect(page.getByLabel('Rows', { exact: true })).toHaveValue('1');
  await expect(page.getByText('1 frame · 32×32px')).toBeVisible();
});

test('skipping empty cells locks the empty cell in the sheet preview', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try the soldier' }).click();
  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByText('4 frames · 96×96px')).toBeVisible();

  const canvas = page.locator('.sheet-preview__canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Sheet preview has no box');

  // The fifth cell is empty and locked: clicking it must change nothing.
  await canvas.click({ position: { x: box.width * 0.9, y: box.height / 2 } });
  await expect(page.getByText('4 frames · 96×96px')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Skip empty cells' })).toBeChecked();

  // A drawn cell still toggles.
  await canvas.click({ position: { x: box.width * 0.1, y: box.height / 2 } });
  await expect(page.getByText('3 frames · 96×96px')).toBeVisible();
});

test('tool pages offer a sample output download', async ({ page }) => {
  await page.goto('/formats/spritesheet-to-qoi/');
  await expect(page.getByText('Sample output')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download sample' })).toHaveAttribute(
    'href',
    '/samples/slime-qoi-frames.zip',
  );
});

test('auto-detect restores the grid from transparent gaps', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try Mira' }).click();

  await page.getByLabel('Columns', { exact: true }).fill('2');
  await page.getByLabel('Rows', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Auto-detect' }).click();

  await expect(page.getByLabel('Columns', { exact: true })).toHaveValue('5');
  await expect(page.getByLabel('Rows', { exact: true })).toHaveValue('5');
});

test('frame size readout follows the grid', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try Mira' }).click();

  await expect(page.getByText('Frame size: 256 × 256 px')).toBeVisible();
});

test('ping-pong mirrors the animated sequence', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try the slime' }).click();

  await expect(page.getByText('8 frames · 32×32px')).toBeVisible();
  await page.getByLabel('Ping-pong').check();
  await expect(page.getByText('14 frames · 32×32px')).toBeVisible();
});

test('turning loop off stops the preview on the last frame', async ({ page }) => {
  await openSample(page);
  await page.getByLabel('Loop').uncheck();

  // Eight frames at 12 fps finish in about a second, then the preview holds
  // the last frame and the control flips to replay.
  await expect(page.getByRole('button', { name: 'Play preview' })).toBeVisible({
    timeout: 5000,
  });
  await expect(page.getByText('Frame 8 / 8')).toBeVisible();
});

test('playing frame is highlighted in the sheet and strip until toggled off', async ({ page }) => {
  await openSample(page);
  await page.getByLabel('Loop').uncheck();

  // The preview holds on the last frame, so the highlight is stable to assert.
  await expect(page.getByRole('button', { name: 'Play preview' })).toBeVisible({
    timeout: 5000,
  });
  await expect(page.getByText('Frame 8 / 8')).toBeVisible();

  const current = page.locator('.frame-chip[aria-current="true"]');
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute('aria-label', 'Frame 8');

  const overlayPainted = () =>
    page.evaluate(() => {
      const overlay = document.querySelector<HTMLCanvasElement>('.sheet-preview__overlay');
      if (!overlay) return false;
      const context = overlay.getContext('2d');
      if (!context) return false;
      const data = context.getImageData(0, 0, overlay.width, overlay.height).data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 200 && data[i] > 200 && data[i + 1] < 160) return true;
      }
      return false;
    });
  await expect.poll(overlayPainted).toBe(true);

  await page.getByLabel('Highlight playing frame').uncheck();
  await expect(page.locator('.frame-chip[aria-current="true"]')).toHaveCount(0);
  await expect.poll(overlayPainted).toBe(false);
});

test('workspace screenshot', async ({ page }) => {
  await openSample(page);
  await page.screenshot({ path: 'test-results/workspace.png', fullPage: true });
});

test('mobile workspace screenshot', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSample(page);
  await page.screenshot({ path: 'test-results/workspace-mobile.png', fullPage: true });
});

test('dark mode toggles and persists', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('dark workspace screenshot', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openSample(page);
  await page.screenshot({ path: 'test-results/workspace-dark.png', fullPage: true });
});

test('number fields can be cleared and retyped', async ({ page }) => {
  await openSample(page);
  const columns = page.getByLabel('Columns', { exact: true });

  await expect(columns).toHaveValue('4');
  await columns.fill('');
  await expect(columns).toHaveValue('');
  await columns.pressSequentially('2');
  await expect(columns).toHaveValue('2');
});

test('number fields have stepper buttons on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSample(page);
  const columns = page.getByLabel('Columns', { exact: true });

  await expect(columns).toHaveValue('4');
  await page.getByRole('button', { name: 'Increase Columns' }).click();
  await expect(columns).toHaveValue('5');
  await page.getByRole('button', { name: 'Decrease Columns' }).click();
  await expect(columns).toHaveValue('4');
});

test('animation preview keeps the frame aspect ratio', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();

  const png = new PNG({ width: 512, height: 256 });
  png.data.fill(255);
  await page.locator('input[type="file"]').setInputFiles({
    name: 'wide.png',
    mimeType: 'image/png',
    buffer: PNG.sync.write(png),
  });

  await expect(page.getByRole('heading', { name: 'Export', exact: true, level: 2 })).toBeVisible();
  await page.getByLabel('Columns', { exact: true }).fill('1');
  await page.getByLabel('Rows', { exact: true }).fill('4');

  // 512x64 frames: the rendered canvas must stay 8:1.
  const box = await page.getByLabel('Animation preview').boundingBox();
  if (!box) throw new Error('Animation preview has no bounding box');
  expect(box.width / box.height).toBeCloseTo(8, 1);
});

for (const width of [320, 390, 768, 1024, 1440, 1920]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });

    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );

    const offenders = () =>
      page.evaluate(() => {
        const viewport = document.documentElement.clientWidth;
        return [...document.querySelectorAll('*')]
          .map((element) => {
            const rect = element.getBoundingClientRect();
            return {
              tag: element.tagName.toLowerCase(),
              cls: typeof element.className === 'string' ? element.className : '',
              width: Math.round(rect.width),
              right: Math.round(rect.right),
            };
          })
          .filter((entry) => entry.right > viewport + 1)
          .slice(0, 8);
      });

    // Every page type, not just the converter.
    for (const path of [
      '/',
      '/formats/spritesheet-splitter/',
      '/formats/spritesheet-to-png/',
      '/formats/',
      '/guides/spritesheet-frame-size/',
    ]) {
      await page.goto(path);
      expect(await overflow(), `${path} at ${width}px`).toBeLessThanOrEqual(1);
    }

    // The workspace itself must also fit after loading a sheet.
    await page.goto('/');
    await page.locator('[data-hydrated="true"]').waitFor();
    await page.getByRole('button', { name: 'Try the slime' }).click();
    await expect(
      page.getByRole('heading', { name: 'Export', exact: true, level: 2 }),
    ).toBeVisible();
    const remaining = await overflow();
    expect(remaining, JSON.stringify(await offenders())).toBeLessThanOrEqual(1);
  });
}

const formatPages: [string, string][] = [
  ['/formats/spritesheet-to-gif/', 'gif'],
  ['/formats/spritesheet-to-aseprite/', 'aseprite'],
  ['/formats/spritesheet-to-flc/', 'flic'],
  ['/formats/spritesheet-to-pixly/', 'pixly'],
  ['/formats/spritesheet-to-png/', 'png-frames'],
  ['/formats/spritesheet-to-webp/', 'webp-frames'],
  ['/formats/spritesheet-to-jpeg/', 'jpeg-frames'],
  ['/formats/spritesheet-to-bmp/', 'bmp-frames'],
  ['/formats/spritesheet-to-tga/', 'tga-frames'],
  ['/formats/spritesheet-to-qoi/', 'qoi-frames'],
  ['/formats/spritesheet-to-pcx/', 'pcx-frames'],
  ['/formats/spritesheet-to-ico/', 'ico'],
  ['/formats/spritesheet-splitter/', 'png-frames'],
];

for (const [path, format] of formatPages) {
  test(`format page ${path} presets ${format}`, async ({ page }) => {
    await page.goto(path);
    await page.locator('[data-hydrated="true"]').waitFor();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.getByRole('button', { name: 'Try the slime' }).click();
    await expect(
      page.getByRole('heading', { name: 'Export', exact: true, level: 2 }),
    ).toBeVisible();
    await expect(page.getByLabel('Format')).toHaveValue(format);
  });
}

test('content pages screenshot', async ({ page }) => {
  const pages: [string, string][] = [
    ['/formats/spritesheet-to-gif/', 'tool-page'],
    ['/guides/how-to-split-a-spritesheet/', 'guide'],
    ['/formats/', 'formats'],
    ['/guides/', 'guides'],
    ['/404.html', '404'],
  ];

  for (const [path, name] of pages) {
    await page.goto(path);
    await page.waitForTimeout(150);
    await page.screenshot({
      path: `test-results/${name}.png`,
      fullPage: true,
      animations: 'disabled',
    });
  }
});

const cases: {
  id: string;
  button: RegExp;
  filename: RegExp;
  verify: (data: Buffer) => void;
}[] = [
  {
    id: 'gif',
    button: /Download GIF/,
    filename: /^animation\.gif$/,
    verify: (data) => expect(startsWith(data, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])).toBe(true),
  },
  {
    id: 'apng',
    button: /Download APNG/,
    filename: /^animation\.png$/,
    verify: (data) => {
      const parsed = parseApng(new Uint8Array(data));
      expect(parsed.animation).toEqual({ frameCount: 8, playCount: 0 });
      expect(parsed.frameControls).toHaveLength(8);
    },
  },
  {
    id: 'webp-animated',
    button: /Download animated WebP/,
    filename: /^animation\.webp$/,
    verify: (data) => {
      const parsed = parseAnimatedWebp(new Uint8Array(data));
      expect(parsed.animation).toBe(true);
      expect(parsed.frames).toHaveLength(8);
      expect(parsed.canvasWidth).toBe(32);
      expect(parsed.canvasHeight).toBe(32);
    },
  },
  {
    id: 'aseprite',
    button: /Download \.aseprite/,
    filename: /^animation\.aseprite$/,
    verify: (data) => expect(startsWith(data, [0xe0, 0xa5], 4)).toBe(true),
  },
  {
    id: 'flic',
    button: /Download FLIC/,
    filename: /^animation\.flc$/,
    verify: (data) => expect(startsWith(data, [0x12, 0xaf], 4)).toBe(true),
  },
  {
    id: 'pixly',
    button: /Download \.anim/,
    filename: /\.zip$/,
    verify: (data) => {
      const files = entries(data);
      expect(Object.keys(files).sort()).toEqual(['animation.anim', 'animation.png']);
      const xml = new TextDecoder().decode(files['animation.anim']);
      expect(xml).toContain('<PixlyAnimation version="1.5">');
      expect(startsWith(files['animation.png'], PNG_MAGIC)).toBe(true);
    },
  },
  {
    id: 'png-frames',
    button: /Download 8 PNGs/,
    filename: /\.zip$/,
    verify: (data) => {
      const files = entries(data);
      expect(Object.keys(files)).toHaveLength(8);
      for (const file of Object.values(files)) expect(startsWith(file, PNG_MAGIC)).toBe(true);
    },
  },
  {
    id: 'webp-frames',
    button: /Download 8 WebPs/,
    filename: /\.zip$/,
    verify: (data) => {
      const files = entries(data);
      expect(Object.keys(files)).toHaveLength(8);
      for (const file of Object.values(files)) {
        expect(new TextDecoder().decode(file.subarray(0, 4))).toBe('RIFF');
        expect(new TextDecoder().decode(file.subarray(8, 12))).toBe('WEBP');
      }
    },
  },
  {
    id: 'jpeg-frames',
    button: /Download 8 JPGs/,
    filename: /\.zip$/,
    verify: (data) => {
      const files = entries(data);
      expect(Object.keys(files)).toHaveLength(8);
      for (const file of Object.values(files)) {
        expect(file[0]).toBe(0xff);
        expect(file[1]).toBe(0xd8);
      }
    },
  },
  {
    id: 'bmp-frames',
    button: /Download 8 BMPs/,
    filename: /\.zip$/,
    verify: (data) => {
      const files = entries(data);
      expect(Object.keys(files)).toHaveLength(8);
      for (const file of Object.values(files)) {
        expect(new TextDecoder().decode(file.subarray(0, 2))).toBe('BM');
      }
    },
  },
  {
    id: 'tga-frames',
    button: /Download 8 TGAs/,
    filename: /\.zip$/,
    verify: (data) => {
      const files = entries(data);
      expect(Object.keys(files)).toHaveLength(8);
      for (const file of Object.values(files)) {
        expect(file[2]).toBe(2); // uncompressed true-color
        expect(file[16]).toBe(32); // BGRA
      }
    },
  },
  {
    id: 'qoi-frames',
    button: /Download 8 QOIs/,
    filename: /\.zip$/,
    verify: (data) => {
      const files = entries(data);
      expect(Object.keys(files)).toHaveLength(8);
      for (const file of Object.values(files)) {
        expect(new TextDecoder().decode(file.subarray(0, 4))).toBe('qoif');
      }
    },
  },
  {
    id: 'pcx-frames',
    button: /Download 8 PCXs/,
    filename: /\.zip$/,
    verify: (data) => {
      const files = entries(data);
      expect(Object.keys(files)).toHaveLength(8);
      for (const file of Object.values(files)) {
        expect(file[0]).toBe(0x0a); // PCX manufacturer
        expect(file[file.length - 769]).toBe(0x0c); // palette marker
      }
    },
  },
  {
    id: 'ico',
    button: /Download 8 ICOs/,
    filename: /\.zip$/,
    verify: (data) => {
      const files = entries(data);
      expect(Object.keys(files)).toHaveLength(8);
      for (const file of Object.values(files)) {
        expect(startsWith(file, [0x00, 0x00, 0x01, 0x00])).toBe(true);
      }
    },
  },
];

for (const testCase of cases) {
  test(`exports ${testCase.id}`, async ({ page }) => {
    await openSample(page);
    await page.getByLabel('Format').selectOption(testCase.id);
    const result = await download(page, testCase.button);

    expect(result.name).toMatch(testCase.filename);
    expect(result.data.length).toBeGreaterThan(0);
    testCase.verify(result.data);
  });
}

test('Aseprite export carries row tags', async ({ page }) => {
  await openSample(page);
  await page.getByLabel('Format').selectOption('aseprite');
  await page.getByLabel('Row tag names').fill('idle, walk');

  const result = await download(page, /Download \.aseprite/);
  const decoded = decodeAseprite(new Uint8Array(result.data));

  expect(decoded.frames).toHaveLength(8);
  expect(decoded.tags).toEqual([
    { name: 'idle', from: 0, to: 3, direction: 0 },
    { name: 'walk', from: 4, to: 7, direction: 0 },
  ]);
});

test('the browser decodes the animated exports', async ({ page }) => {
  for (const [id, button, mime] of [
    ['apng', /Download APNG/, 'image/png'],
    ['webp-animated', /Download animated WebP/, 'image/webp'],
  ] as const) {
    await openSample(page);
    await page.getByLabel('Format').selectOption(id);
    const result = await download(page, button);

    const info = await page.evaluate(
      async ({ bytes, type }) => {
        const Decoder = (
          window as unknown as {
            ImageDecoder: new (init: {
              data: Uint8Array;
              type: string;
            }) => {
              tracks: {
                ready: Promise<void>;
                selectedTrack: { frameCount: number; animated: boolean } | null;
              };
            };
          }
        ).ImageDecoder;
        const decoder = new Decoder({ data: new Uint8Array(bytes), type });
        await decoder.tracks.ready;
        return {
          frameCount: decoder.tracks.selectedTrack?.frameCount ?? 0,
          animated: decoder.tracks.selectedTrack?.animated ?? false,
        };
      },
      { bytes: [...result.data], type: mime },
    );

    expect(info.animated, id).toBe(true);
    expect(info.frameCount, id).toBe(8);
  }
});
