// @ts-check
// Vite can serve the local image as a file or embed it in the bundle.
/** @param {string | null} src */
function isLodgingFallback(src) {
  if (!src) return false;
  if (src.startsWith('data:image/svg+xml;base64,')) {
    return Buffer.from(src.split(',')[1], 'base64').toString().includes('Sin imagen');
  }
  if (src.startsWith('data:image/svg+xml,')) {
    return decodeURIComponent(src).includes('Sin imagen');
  }
  return /^\/(?!\/).*\/lodging-fallback(?:-[\w-]+)?\.svg(?:[?#]|$)/.test(src);
}

module.exports = { isLodgingFallback };
