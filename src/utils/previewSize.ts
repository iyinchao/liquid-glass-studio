type Size = { width: number; height: number };

// Three full-size color and depth pass targets multiply the cost of each pixel.
const MAX_PREVIEW_PIXELS = 4096 * 2160;

export function getPreviewRenderSize(cssSize: Size, dpr: number, limits: Size): Size {
  const width = Math.max(1, cssSize.width);
  const height = Math.max(1, cssSize.height);
  const scale = Math.min(
    dpr,
    limits.width / width,
    limits.height / height,
    Math.sqrt(MAX_PREVIEW_PIXELS / (width * height)),
  );

  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
}
