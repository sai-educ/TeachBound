// src/board/imageImport.js
//
// Turns a file the user picked, dropped or pasted into an inline image the
// board can store. Photos straight off a phone are routinely 4000px wide and
// several megabytes; stored as-is they make every repaint slower and exhaust
// the browser's storage after two or three images. So large images are scaled
// down and re-encoded on the way in.

const MAX_IMAGE_DIMENSION = 2000;
const REENCODE_ABOVE_BYTES = 600 * 1024;
const ENCODE_QUALITY = 0.9;
const FALLBACK_SIZE = 300;
const IMAGE_EXTENSION = /\.(jpe?g|png|gif|webp|svg|bmp|ico|tiff?|heic|heif|avif)$/i;
const HEIC_PATTERN = /\.(heic|heif)$/i;

export const IMAGE_ACCEPT = 'image/*,.heic,.heif,.webp,.avif,.svg,.bmp,.tiff,.tif,.ico';

export const isImageFile = (file) =>
  Boolean(file) && (file.type.startsWith('image/') || IMAGE_EXTENSION.test(file.name || ''));

const isHeic = (file) =>
  HEIC_PATTERN.test(file.name || '') || file.type === 'image/heic' || file.type === 'image/heif';

const isSvg = (file) => file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '');

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('That file could not be read. Please try again.'));
    reader.readAsDataURL(file);
  });

const loadImage = (src, failureMessage) =>
  new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(failureMessage));
    image.src = src;
  });

/** Draw the image at a reduced size and re-encode it. */
const reencode = (image, width, height, preferJpeg) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  if (preferJpeg) return canvas.toDataURL('image/jpeg', ENCODE_QUALITY);

  // WebP keeps transparency at a fraction of PNG's size. Browsers that cannot
  // encode it silently return a PNG instead, which is still correct.
  return canvas.toDataURL('image/webp', ENCODE_QUALITY);
};

/**
 * Read an image file into `{ dataUrl, width, height }`.
 * @throws {Error} with a message fit to show the user.
 */
export const readImageFile = async (file) => {
  if (!isImageFile(file)) {
    throw new Error('Please choose an image file (PNG, JPEG, GIF, WebP or SVG).');
  }

  const original = await readAsDataUrl(file);
  const image = await loadImage(
    original,
    isHeic(file)
      ? 'This browser cannot open HEIC photos. Convert the photo to JPEG or PNG first.'
      : 'That image could not be opened. Try saving it as PNG or JPEG first.'
  );

  const naturalWidth = image.naturalWidth || image.width || FALLBACK_SIZE;
  const naturalHeight = image.naturalHeight || image.height || FALLBACK_SIZE;

  // SVGs stay as vectors so they remain sharp at any zoom.
  if (isSvg(file)) {
    return { dataUrl: original, width: naturalWidth, height: naturalHeight };
  }

  const longestSide = Math.max(naturalWidth, naturalHeight);
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / longestSide);
  const needsReencode = scale < 1 || file.size > REENCODE_ABOVE_BYTES || isHeic(file);

  if (!needsReencode) {
    return { dataUrl: original, width: naturalWidth, height: naturalHeight };
  }

  const width = naturalWidth * scale;
  const height = naturalHeight * scale;
  const preferJpeg = file.type === 'image/jpeg' || isHeic(file);
  return { dataUrl: reencode(image, width, height, preferJpeg), width, height };
};
