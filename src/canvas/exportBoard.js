// src/canvas/exportBoard.js
//
// PNG and PDF export. A page is repainted from its elements onto an offscreen
// canvas, using the same paint code as the live board, so an export always
// matches what is on screen — at any resolution, and including everything on
// the board rather than only the part currently in view.

import { BOARD_BACKGROUND_COLOR, drawBoardBackground } from '../boardBackgrounds';
import { getContentBounds } from './geometry';
import { drawElements, preloadImages } from './renderElements';
import { downloadBlob } from '../board/storage';

const EXPORT_PADDING = 48;
const EMPTY_BOARD_SIZE = { width: 1280, height: 720 };
// Browsers refuse to allocate canvases beyond roughly this many pixels.
const MAX_CANVAS_PIXELS = 32 * 1000 * 1000;
const MAX_CANVAS_SIDE = 12000;
const PDF_RENDER_SCALE = 2;
const PRINT_FRAME_LIFETIME_MS = 60000;

/** The region of the board an export covers: its contents plus a margin. */
const getExportRegion = (elements) => {
  const bounds = getContentBounds(elements);
  if (!bounds) return { left: 0, top: 0, ...EMPTY_BOARD_SIZE };
  return {
    left: Math.floor(bounds.left - EXPORT_PADDING),
    top: Math.floor(bounds.top - EXPORT_PADDING),
    width: Math.ceil(bounds.right - bounds.left + EXPORT_PADDING * 2),
    height: Math.ceil(bounds.bottom - bounds.top + EXPORT_PADDING * 2)
  };
};

/** Largest scale at or below the requested one that the browser can allocate. */
const fitScale = (region, requestedScale) => {
  const bySide = MAX_CANVAS_SIDE / Math.max(region.width, region.height);
  const byArea = Math.sqrt(MAX_CANVAS_PIXELS / (region.width * region.height));
  return Math.min(requestedScale, bySide, byArea);
};

const createCanvas = (region, scale) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(region.width * scale));
  canvas.height = Math.max(1, Math.round(region.height * scale));
  return canvas;
};

/** Paint one page's elements, over its paper, onto a new canvas. */
const renderPage = async ({ elements, background, scale }) => {
  await preloadImages(elements);

  const region = getExportRegion(elements);
  const safeScale = fitScale(region, scale);

  // Ink is painted on its own transparent canvas first, exactly like the live
  // board: an eraser stroke then removes ink without cutting a transparent hole
  // through the paper in the finished image.
  const inkCanvas = createCanvas(region, safeScale);
  const inkContext = inkCanvas.getContext('2d');
  inkContext.setTransform(safeScale, 0, 0, safeScale, -region.left * safeScale, -region.top * safeScale);
  drawElements(inkContext, elements);

  const canvas = createCanvas(region, safeScale);
  const context = canvas.getContext('2d');
  context.fillStyle = BOARD_BACKGROUND_COLOR;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(safeScale, 0, 0, safeScale, 0, 0);
  drawBoardBackground(context, background, {
    width: region.width,
    height: region.height,
    scale: 1,
    offsetX: -region.left,
    offsetY: -region.top
  });
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.drawImage(inkCanvas, 0, 0);
  return canvas;
};

const canvasToBlob = (canvas) =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The board is too large to export at this size. Try a lower quality.'));
    }, 'image/png');
  });

/** Download one page as a PNG. @throws {Error} with a user-facing message. */
export const exportPageAsPNG = async ({ elements, background, scale = 1, filename }) => {
  const canvas = await renderPage({ elements, background, scale });
  downloadBlob(await canvasToBlob(canvas), filename);
};

const PRINT_STYLES = `
  @page { size: A4 landscape; margin: 10mm; }
  html, body { margin: 0; padding: 0; background: #ffffff; }
  .page { display: flex; align-items: center; justify-content: center; height: 100vh; break-after: page; }
  .page:last-child { break-after: auto; }
  img { max-width: 100%; max-height: 100%; object-fit: contain; }
`;

/**
 * Open the browser's print dialog (where "Save as PDF" lives) with one sheet
 * per page. Uses a hidden iframe rather than a popup window, so popup blockers
 * cannot swallow it.
 * @throws {Error} with a user-facing message.
 */
export const exportPagesAsPDF = async ({ pages, background }) => {
  const canvases = [];
  for (const elements of pages) {
    // Sequential on purpose: rendering every page at once would hold every
    // full-size canvas in memory at the same moment.
    canvases.push(await renderPage({ elements, background, scale: PDF_RENDER_SCALE }));
  }

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  document.body.appendChild(frame);

  const frameDocument = frame.contentDocument;
  if (!frameDocument || !frame.contentWindow) {
    frame.remove();
    throw new Error('This browser could not open the print dialog.');
  }

  frameDocument.title = 'Teach Bound whiteboard';
  const style = frameDocument.createElement('style');
  style.textContent = PRINT_STYLES;
  frameDocument.head.appendChild(style);

  const images = canvases.map((canvas, index) => {
    const sheet = frameDocument.createElement('div');
    sheet.className = 'page';
    const image = frameDocument.createElement('img');
    image.alt = `Whiteboard page ${index + 1}`;
    image.src = canvas.toDataURL('image/png');
    sheet.appendChild(image);
    frameDocument.body.appendChild(sheet);
    return image;
  });

  // Printing before the images decode produces blank sheets.
  await Promise.all(images.map((image) => (image.decode ? image.decode().catch(() => {}) : Promise.resolve())));

  const removeFrame = () => frame.remove();
  frame.contentWindow.addEventListener('afterprint', removeFrame, { once: true });
  // Safety net for browsers that never fire afterprint.
  setTimeout(removeFrame, PRINT_FRAME_LIFETIME_MS);

  frame.contentWindow.focus();
  frame.contentWindow.print();
};
