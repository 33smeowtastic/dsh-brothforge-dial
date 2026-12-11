export interface WebpMetadata {
  width: number;
  height: number;
  animated: boolean;
}

// Walk RIFF chunks, including their alignment bytes. An extended WebP can
// contain metadata or alpha without containing any animation.
export function inspectWebp(bytes: Uint8Array): WebpMetadata | null {
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return null;
  const invalid = () => { throw new Error('WebP 文件损坏或不完整。'); };
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u24 = (at: number) => data.getUint16(at, true) + bytes[at + 2] * 65536;
  if (data.getUint32(4, true) !== bytes.length - 8) return invalid();
  let width = 0;
  let height = 0;
  let animated = false;
  let animationHeader = false;
  let frame = false;
  let stillImage = false;
  for (let at = 12; at < bytes.length;) {
    if (at + 8 > bytes.length) return invalid();
    const kind = tag(at);
    const length = data.getUint32(at + 4, true);
    const start = at + 8;
    const next = start + length + (length & 1);
    if (next > bytes.length) return invalid();
    if (kind === 'VP8X') {
      if (at !== 12 || length !== 10) return invalid();
      width = u24(start + 4) + 1;
      height = u24(start + 7) + 1;
      animated = (bytes[start] & 2) !== 0;
    } else if (kind === 'ANIM') {
      if (!animated || animationHeader || length !== 6) return invalid();
      animationHeader = true;
    } else if (kind === 'ANMF') {
      if (!animationHeader || length < 24 ||
          2 * u24(start) + u24(start + 6) + 1 > width ||
          2 * u24(start + 3) + u24(start + 9) + 1 > height) return invalid();
      frame = true;
    } else if (kind === 'VP8 ' || kind === 'VP8L') {
      if (stillImage || animated) return invalid();
      let imageWidth: number;
      let imageHeight: number;
      if (kind === 'VP8 ') {
        if (length < 10 || bytes[start + 3] !== 0x9d || bytes[start + 4] !== 1 || bytes[start + 5] !== 0x2a) return invalid();
        imageWidth = data.getUint16(start + 6, true) & 0x3fff;
        imageHeight = data.getUint16(start + 8, true) & 0x3fff;
      } else {
        if (length < 5 || bytes[start] !== 0x2f) return invalid();
        const bits = data.getUint32(start + 1, true);
        imageWidth = (bits & 0x3fff) + 1;
        imageHeight = ((bits >>> 14) & 0x3fff) + 1;
      }
      if (width && (width !== imageWidth || height !== imageHeight)) return invalid();
      width = imageWidth;
      height = imageHeight;
      stillImage = true;
    }
    at = next;
  }
  if (!width || !height || !(animated ? frame : stillImage)) return invalid();
  return { width, height, animated };
}
