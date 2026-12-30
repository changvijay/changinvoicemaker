// Browser-side helpers that turn a signature / stamp (photo or drawing) into a small, clean PNG data URL.

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read that image."));
    img.src = src;
  });

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });

/** Makes near-white pixels transparent, fading the edges so the ink keeps smooth outlines. */
const removeWhite = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lightness = Math.min(d[i], d[i + 1], d[i + 2]); // paper is light in every channel
    if (lightness > 225) d[i + 3] = 0;
    else if (lightness > 170) d[i + 3] = Math.round(d[i + 3] * ((225 - lightness) / 55));
  }
  ctx.putImageData(img, 0, 0);
};

/** Crops away transparent margins, keeping a little padding. Returns the cropped canvas (or the same one if empty). */
export const trimCanvas = (canvas: HTMLCanvasElement, pad = 8) => {
  const ctx = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  const d = ctx.getImageData(0, 0, w, h).data;
  let top = h, left = w, right = -1, bottom = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 10) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < 0) return null; // nothing drawn
  left = Math.max(0, left - pad);
  top = Math.max(0, top - pad);
  right = Math.min(w - 1, right + pad);
  bottom = Math.min(h - 1, bottom + pad);
  const out = document.createElement("canvas");
  out.width = right - left + 1;
  out.height = bottom - top + 1;
  out.getContext("2d")!.drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return out;
};

/** Scales a canvas down so it fits inside maxW × maxH (never up). */
const fitCanvas = (src: HTMLCanvasElement, maxW: number, maxH: number) => {
  const scale = Math.min(1, maxW / src.width, maxH / src.height);
  if (scale === 1) return src;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(src.width * scale));
  out.height = Math.max(1, Math.round(src.height * scale));
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, out.width, out.height);
  return out;
};

/**
 * Uploaded photo/scan → PNG data URL: optional white-background removal, trimmed and scaled to at most
 * maxW × maxH pixels so it stays small enough to store with the settings.
 */
export const processUpload = async (file: File, opts: { removeBackground: boolean; maxW: number; maxH: number }) => {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error("Please choose a PNG, JPG or WebP image.");
  if (file.size > 15 * 1024 * 1024) throw new Error("That image is too large (max 15 MB).");
  const img = await loadImage(await readFile(file));
  // Work at a bounded size first so huge phone photos stay fast.
  const scale = Math.min(1, 1600 / img.naturalWidth, 1600 / img.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  if (opts.removeBackground) removeWhite(ctx, canvas.width, canvas.height);
  const trimmed = trimCanvas(canvas) || canvas;
  return fitCanvas(trimmed, opts.maxW, opts.maxH).toDataURL("image/png");
};

/** Drawn signature canvas → trimmed, scaled PNG data URL (null when nothing was drawn). */
export const exportDrawing = (canvas: HTMLCanvasElement, maxW = 600, maxH = 240) => {
  const trimmed = trimCanvas(canvas, 6);
  return trimmed ? fitCanvas(trimmed, maxW, maxH).toDataURL("image/png") : null;
};
