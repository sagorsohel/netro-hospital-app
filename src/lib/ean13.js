/**
 * Dependency-free EAN-13 barcode (the standard retail barcode — every scanner reads it).
 * Medicine SKUs are EAN-13 codes, so the SKU *is* the barcode.
 */

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
// Parity of the left 6 digits, chosen by the first digit
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

export const ean13CheckDigit = (twelve) => {
  const sum = twelve.split('').reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return String((10 - (sum % 10)) % 10);
};

export const isValidEan13 = (code) =>
  /^[0-9]{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === code[12];

/** 95-module bit pattern: start 101, 6 left digits, centre 01010, 6 right digits, end 101 */
export const ean13Bits = (code) => {
  if (!isValidEan13(code)) throw new Error(`Invalid EAN-13: ${code}`);
  const first = Number(code[0]);
  let bits = '101';
  for (let i = 1; i <= 6; i++) {
    const d = Number(code[i]);
    bits += PARITY[first][i - 1] === 'L' ? L[d] : G[d];
  }
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += R[Number(code[i])];
  bits += '101';
  return bits;
};

/** SVG string — works in React (dangerouslySetInnerHTML) and inside print HTML */
export const ean13Svg = (code, opts = {}) => {
  const { moduleWidth = 2, height = 60, showText = true, color = '#0f172a' } = opts;
  const bits = ean13Bits(code);
  const quiet = 11 * moduleWidth; // left quiet zone also holds the first digit
  const width = quiet * 2 + bits.length * moduleWidth;
  const textH = showText ? 14 : 0;
  // guard bars (start, centre, end) run a little longer, like printed barcodes
  const isGuard = (i) => i < 3 || (i >= 45 && i < 50) || i >= 92;

  let rects = '';
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] !== '1') continue;
    // merge consecutive bars into one rect
    let j = i;
    while (j + 1 < bits.length && bits[j + 1] === '1' && isGuard(j + 1) === isGuard(i)) j++;
    const h = height + (showText && isGuard(i) ? 6 : 0);
    rects += `<rect x="${(quiet + i * moduleWidth).toFixed(2)}" y="0" width="${((j - i + 1) * moduleWidth).toFixed(2)}" height="${h}" fill="${color}"/>`;
    i = j;
  }

  let text = '';
  if (showText) {
    const y = height + 12;
    const font = `font-family="ui-monospace, Consolas, monospace" font-size="${Math.round(moduleWidth * 6)}" fill="${color}"`;
    text =
      `<text x="${quiet - 3 * moduleWidth}" y="${y}" text-anchor="end" ${font}>${code[0]}</text>` +
      `<text x="${quiet + 24 * moduleWidth}" y="${y}" text-anchor="middle" letter-spacing="${moduleWidth}" ${font}>${code.slice(1, 7)}</text>` +
      `<text x="${quiet + 71 * moduleWidth}" y="${y}" text-anchor="middle" letter-spacing="${moduleWidth}" ${font}>${code.slice(7)}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height + textH}" viewBox="0 0 ${width} ${height + textH}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/>${rects}${text}</svg>`;
};
