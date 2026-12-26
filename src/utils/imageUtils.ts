export interface LoadedImageSource {
  source: HTMLImageElement | HTMLCanvasElement;
  width: number;
  height: number;
  ratio: number;
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = '';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function hasPositiveDimension(attr: string | null): boolean {
  if (!attr) return false;
  const trimmed = attr.trim();
  if (!trimmed || trimmed.endsWith('%')) return false;
  const value = parseFloat(trimmed);
  return Number.isFinite(value) && value > 0;
}

async function tryRasterizeViewBoxSvg(url: string): Promise<LoadedImageSource | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('svg') && !/\.svg(?:$|[?#])/i.test(url)) {
      return null;
    }
    const text = await response.text();
    if (!/<svg[\s>]/i.test(text)) {
      return null;
    }

    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const svg = doc.documentElement;
    if (!svg || svg.tagName.toLowerCase() !== 'svg') return null;

    if (
      hasPositiveDimension(svg.getAttribute('width')) &&
      hasPositiveDimension(svg.getAttribute('height'))
    ) {
      return null;
    }

    const viewBox = svg.getAttribute('viewBox');
    if (!viewBox) return null;
    const parts = viewBox
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length !== 4 || !parts.every(Number.isFinite)) return null;
    const [, , vbW, vbH] = parts;
    if (vbW <= 0 || vbH <= 0) return null;

    const maxDim = Math.max(vbW, vbH);
    const scale = maxDim < 1024 ? 1024 / maxDim : maxDim > 2048 ? 2048 / maxDim : 1;
    const width = Math.max(1, Math.round(vbW * scale));
    const height = Math.max(1, Math.round(vbH * scale));

    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    const serialized = new XMLSerializer().serializeToString(svg);
    const blobUrl = URL.createObjectURL(
      new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' }),
    );
    try {
      const sizedImg = await loadImageElement(blobUrl);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(sizedImg, 0, 0, width, height);
      return { source: canvas, width, height, ratio: width / height };
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  } catch {
    return null;
  }
}

export async function loadImageSource(url: string): Promise<LoadedImageSource> {
  // Dimensionless viewBox-only SVGs fail texImage2D / createImageBitmap across browsers
  // even when Chromium reports a placeholder naturalWidth/naturalHeight (e.g. 150x150).
  const isPotentialSvg =
    url.startsWith('blob:') ||
    url.startsWith('data:image/svg') ||
    /\.svg(?:$|[?#])/i.test(url);

  if (isPotentialSvg) {
    const rasterized = await tryRasterizeViewBoxSvg(url);
    if (rasterized) return rasterized;
  }

  const img = await loadImageElement(url);
  if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    const rasterized = await tryRasterizeViewBoxSvg(url);
    if (rasterized) return rasterized;
    throw new Error('Image has invalid dimensions');
  }

  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    ratio: img.naturalWidth / img.naturalHeight,
  };
}
