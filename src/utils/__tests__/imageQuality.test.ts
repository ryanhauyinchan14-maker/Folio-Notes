// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearImageElementCache,
  drawCommittedImage,
} from '../../canvas/imageRenderer';
import type { PageImage } from '../../types/notes';
import {
  buildPlacedPageImage,
  MAX_IMAGE_LONGEST_EDGE,
  processUploadedImage,
} from '../imageImport';

describe('Infinite Whiteboard high-resolution image fidelity', () => {
  const OriginalImage = globalThis.Image;
  const OriginalFileReader = globalThis.FileReader;

  afterEach(() => {
    clearImageElementCache();
    globalThis.Image = OriginalImage;
    globalThis.FileReader = OriginalFileReader;
    vi.restoreAllMocks();
  });

  it('preserves 4K images (3840x2160) untouched and downscales oversized images (>6144px) with high-quality smoothing', async () => {
    const raw4kUrl = 'data:image/png;base64,RAW_4K_IMAGE';
    const raw8kUrl = 'data:image/jpeg;base64,RAW_8K_IMAGE';
    let currentDataUrl = raw4kUrl;

    class MockFileReader {
      result: string | ArrayBuffer | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL() {
        this.result = currentDataUrl;
        queueMicrotask(() => this.onload?.());
      }
    }

    let nextNaturalW = 3840;
    let nextNaturalH = 2160;
    class MockImage {
      naturalWidth = 0;
      naturalHeight = 0;
      width = 0;
      height = 0;
      complete = false;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private _src = '';
      get src() {
        return this._src;
      }
      set src(val: string) {
        this._src = val;
        this.naturalWidth = nextNaturalW;
        this.naturalHeight = nextNaturalH;
        this.width = nextNaturalW;
        this.height = nextNaturalH;
        this.complete = true;
        queueMicrotask(() => this.onload?.());
      }
    }

    globalThis.FileReader = MockFileReader as unknown as typeof FileReader;
    globalThis.Image = MockImage as unknown as typeof Image;

    // 1. 4K image stays exact (byte-for-byte dataUrl untouched, full 3840x2160 dimensions)
    expect(MAX_IMAGE_LONGEST_EDGE).toBe(6144);
    const res4k = await processUploadedImage(
      new Blob(['4k'], { type: 'image/png' }),
    );
    expect(res4k.dataUrl).toBe(raw4kUrl);
    expect(res4k.naturalWidth).toBe(3840);
    expect(res4k.naturalHeight).toBe(2160);

    // 2. Oversized 8000x4000 JPEG downscales cleanly to 6144x3072 with high smoothing + 0.95 quality
    currentDataUrl = raw8kUrl;
    nextNaturalW = 8000;
    nextNaturalH = 4000;
    const mockCtx = {
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low' as ImageSmoothingQuality,
      drawImage: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D,
    );
    const toDataUrlSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/jpeg;base64,DOWNSCALED_8K');

    const res8k = await processUploadedImage(
      new Blob(['8k'], { type: 'image/jpeg' }),
    );
    expect(res8k.naturalWidth).toBe(6144);
    expect(res8k.naturalHeight).toBe(3072);
    expect(mockCtx.imageSmoothingEnabled).toBe(true);
    expect(mockCtx.imageSmoothingQuality).toBe('high');
    expect(mockCtx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 6144, 3072);
    expect(toDataUrlSpy).toHaveBeenCalledWith('image/jpeg', 0.95);
  });

  it('places 4K unbounded whiteboard images at 960x540 while keeping smaller images at 1:1 natural size', () => {
    const placed4k = buildPlacedPageImage({
      dataUrl: 'data:image/png;base64,4k',
      naturalWidth: 3840,
      naturalHeight: 2160,
      paper: { width: 1200, height: 800 },
      centerX: 0,
      centerY: 0,
      zIndex: 1,
      unbounded: true,
    });
    expect(placed4k.width).toBe(960);
    expect(placed4k.height).toBe(540);
    expect(placed4k.naturalWidth).toBe(3840);
    expect(placed4k.naturalHeight).toBe(2160);

    const placedSmall = buildPlacedPageImage({
      dataUrl: 'data:image/png;base64,small',
      naturalWidth: 600,
      naturalHeight: 400,
      paper: { width: 1200, height: 800 },
      centerX: 100,
      centerY: 100,
      zIndex: 2,
      unbounded: true,
    });
    expect(placedSmall.width).toBe(600);
    expect(placedSmall.height).toBe(400);
  });

  it('sets high imageSmoothingQuality on Canvas 2D before drawing committed images', () => {
    class MockLoadedImage {
      naturalWidth = 3840;
      naturalHeight = 2160;
      complete = true;
      onload: (() => void) | null = null;
      src = '';
    }
    globalThis.Image = MockLoadedImage as unknown as typeof Image;

    const smoothedStates: Array<{ enabled: boolean; quality: ImageSmoothingQuality }> = [];
    const mockCtx = {
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low' as ImageSmoothingQuality,
      globalAlpha: 1,
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(() => {
        smoothedStates.push({
          enabled: mockCtx.imageSmoothingEnabled,
          quality: mockCtx.imageSmoothingQuality,
        });
      }),
    } as unknown as CanvasRenderingContext2D;

    const sampleImg: PageImage = {
      id: 'hq-wb-img',
      dataUrl: 'data:image/png;base64,HQ_SAMPLE',
      x: 0,
      y: 0,
      width: 960,
      height: 540,
      naturalWidth: 3840,
      naturalHeight: 2160,
      crop: { x: 0, y: 0, width: 1, height: 1 },
      borderRadius: 0,
      opacity: 1,
      flipX: false,
      flipY: false,
      zIndex: 1,
      createdAt: 1,
      updatedAt: 1,
    };

    drawCommittedImage(mockCtx, sampleImg);
    expect(mockCtx.drawImage).toHaveBeenCalledTimes(1);
    expect(smoothedStates).toEqual([{ enabled: true, quality: 'high' }]);
  });
});
