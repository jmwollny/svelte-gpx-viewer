// File-like objects for tests that read files in pieces (like a browser File).
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

// (Not `new URL(..., import.meta.url)`: jsdom replaces URL, and Node's
// fileURLToPath rejects jsdom's URL objects.)
const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

export const fixturePath = (name) => join(fixturesDir, name);

export const readFixture = (name) => new Uint8Array(readFileSync(fixturePath(name)));

/**
 * Wraps bytes as a File-like object with name, size and slice().arrayBuffer(),
 * recording every range read in `reads`.
 */
export const fileFromBytes = (name, bytes) => {
  const reads = [];
  return {
    name,
    size: bytes.length,
    reads,
    slice(start, end) {
      reads.push({ start, end });
      return { arrayBuffer: async () => bytes.slice(start, end).buffer };
    },
    text: async () => new TextDecoder().decode(bytes),
  };
};

export const fixtureFile = (name, fileName = name.split('/').pop()) =>
  fileFromBytes(fileName, readFixture(name));
