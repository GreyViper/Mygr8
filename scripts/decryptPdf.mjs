import createModule from '@neslinesli93/qpdf-wasm';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const filePath = process.argv[2];
if (!filePath) {
  console.error('Usage: node scripts/decryptPdf.mjs <path-to-pdf>');
  process.exit(1);
}

const wasmPath = path.resolve('node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm');
const qpdf = await createModule({ locateFile: () => wasmPath });

const inputBytes = readFileSync(filePath);
qpdf.FS.writeFile('/input.pdf', new Uint8Array(inputBytes));

const exitCode = qpdf.callMain(['--decrypt', '/input.pdf', '/output.pdf']);
if (exitCode !== 0) {
  console.error(`qpdf exited with code ${exitCode}`);
  process.exit(1);
}

const outputBytes = qpdf.FS.readFile('/output.pdf');
writeFileSync(filePath, Buffer.from(outputBytes));
console.log(`Decrypted ${filePath} in place (${outputBytes.length} bytes).`);
