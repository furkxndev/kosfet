/**
 * Teaches Hermes' `TextDecoder` to handle UTF-16.
 *
 * Hermes (React Native 0.81) defines a global `TextDecoder` that only supports
 * UTF-8. `h3-js`'s emscripten glue runs this at module scope:
 *
 *     var UTF16Decoder = typeof TextDecoder !== "undefined"
 *       ? new TextDecoder("utf-16le")
 *       : undefined;
 *
 * The feature check passes, then the constructor throws
 * `RangeError: Unknown encoding: utf-16le`. That kills the whole h3-js module,
 * and with it `utils/h3.ts`, `TerritoryMap`, and every route that imports them —
 * which is how a missing string encoding turns into a blank app.
 *
 * The fix installs a drop-in replacement that delegates every encoding the
 * platform already understands to the native implementation, and decodes UTF-16
 * itself. It is a no-op when the runtime handles UTF-16 natively (Node, JSC,
 * browsers), so it costs nothing outside Hermes.
 *
 * MUST be imported before `h3-js`. See `utils/h3.ts`.
 */

/** Encoding labels the WHATWG spec maps to the UTF-16LE decoder. */
const UTF16LE_LABELS = new Set([
  'utf-16',
  'utf-16le',
  'utf16le',
  'ucs-2',
  'ucs2',
  'unicode',
  'unicodefeff',
  'iso-10646-ucs-2',
  'csunicode',
]);

const UTF16BE_LABELS = new Set(['utf-16be', 'utf16be', 'unicodefffe']);

const BOM = 0xfeff;

/** Emitted in slices so a large buffer cannot blow the argument stack. */
const CHUNK_SIZE = 0x2000;

function toUint8Array(input?: ArrayBuffer | ArrayBufferView | null): Uint8Array {
  if (input == null) {
    return new Uint8Array(0);
  }
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  return new Uint8Array(input);
}

function decodeUtf16(bytes: Uint8Array, littleEndian: boolean, ignoreBOM: boolean): string {
  // An odd trailing byte is malformed input; the spec replaces it rather than throwing.
  const unitCount = bytes.length >> 1;
  if (unitCount === 0) {
    return '';
  }

  const units = new Array<number>(unitCount);
  for (let i = 0; i < unitCount; i += 1) {
    const lo = bytes[i * 2];
    const hi = bytes[i * 2 + 1];
    units[i] = littleEndian ? lo | (hi << 8) : hi | (lo << 8);
  }

  let start = 0;
  if (!ignoreBOM && units[0] === BOM) {
    start = 1;
  }

  let out = '';
  for (let i = start; i < units.length; i += CHUNK_SIZE) {
    out += String.fromCharCode(...units.slice(i, i + CHUNK_SIZE));
  }

  // A lone trailing byte becomes U+FFFD, matching the WHATWG decoder.
  return bytes.length % 2 === 1 ? `${out}�` : out;
}

/** True when a global TextDecoder exists but rejects UTF-16. */
function needsShim(): boolean {
  if (typeof TextDecoder === 'undefined') {
    // h3-js falls back to its own manual reader when TextDecoder is absent,
    // so there is nothing to repair.
    return false;
  }
  try {
    new TextDecoder('utf-16le');
    return false;
  } catch {
    return true;
  }
}

if (needsShim()) {
  const NativeTextDecoder = TextDecoder;

  class Utf16CapableTextDecoder {
    readonly encoding: string;
    readonly fatal: boolean;
    readonly ignoreBOM: boolean;

    /** Set only for encodings the platform already handles. */
    private readonly native?: InstanceType<typeof NativeTextDecoder>;
    private readonly littleEndian: boolean = true;

    constructor(label: string = 'utf-8', options: TextDecoderOptions = {}) {
      const normalized = String(label).trim().toLowerCase();
      this.fatal = options.fatal ?? false;
      this.ignoreBOM = options.ignoreBOM ?? false;

      if (UTF16LE_LABELS.has(normalized) || UTF16BE_LABELS.has(normalized)) {
        this.encoding = UTF16BE_LABELS.has(normalized) ? 'utf-16be' : 'utf-16le';
        this.littleEndian = !UTF16BE_LABELS.has(normalized);
        return;
      }

      this.native = new NativeTextDecoder(label, options);
      this.encoding = this.native.encoding;
    }

    decode(input?: ArrayBuffer | ArrayBufferView | null, options?: TextDecodeOptions): string {
      if (this.native) {
        return this.native.decode(input ?? undefined, options);
      }
      return decodeUtf16(toUint8Array(input), this.littleEndian, this.ignoreBOM);
    }
  }

  (globalThis as { TextDecoder: typeof TextDecoder }).TextDecoder =
    Utf16CapableTextDecoder as unknown as typeof TextDecoder;
}

export {};
