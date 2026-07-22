# Mygr8 Foundation + I-130 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the foundational case/people data model, auth, and a generic PDF-fill engine, then prove the whole pattern end-to-end by shipping one fully working form: I-130.

**Architecture:** Vite/React SPA + Supabase (Postgres, RLS, auth). PDF generation happens entirely client-side using `pdf-lib`, driven by a versioned JSON field-mapping config per form. `cases`/`people`/`case_people` model a case as a set of people playing roles (petitioner, beneficiary, etc.); `people.profile` is a flexible JSONB column so the data model doesn't need to be redesigned per form.

**Tech Stack:** Vite, React 18, react-router-dom, Vitest + @testing-library/react, @supabase/supabase-js, pdf-lib, Supabase CLI (local dev + RLS testing).

## Global Constraints

- Node.js 18+, npm as package manager.
- `vite` ^5, `react`/`react-dom` ^18, `react-router-dom` ^6, `vitest` ^1, `@testing-library/react` ^14, `@testing-library/jest-dom` ^6, `@supabase/supabase-js` ^2, `pdf-lib` ^1.17.
- `@neslinesli93/qpdf-wasm` ^0.3 as a **devDependency only** (asset-prep step, not shipped in the runtime bundle) — added mid-plan after Task 2's spike found the real I-130 PDF is encrypted (see Task 2 for details and rationale). ISC license wrapping Apache-2.0 `qpdf`; do not substitute `mupdf` for this purpose — it was evaluated and rejected for the runtime library specifically because it's AGPL-3.0, a licensing risk for a commercial product.
- Supabase CLI must be installed and available as `supabase` on PATH for Task 4 (RLS testing requires `supabase start` running a local stack).
- Per the design spec: **pure data transcription only** — no eligibility logic, no e-filing, no document upload in this plan.
- USCIS PDFs are U.S. government works (not copyrighted), so the downloaded blank form is committed to the repo as a build asset. The committed asset is the **decrypted** version (see Task 2) — `pdf-lib` cannot read the original encrypted download at all.
- All new source files use `.jsx` for files containing JSX, `.js` for plain modules.

---

## File Structure

```
mygr8/
├── package.json, vite.config.js, index.html, .env.example
├── src/
│   ├── main.jsx, App.jsx, App.test.jsx
│   ├── lib/
│   │   ├── supabaseClient.js
│   │   └── pathUtils.js, pathUtils.test.js
│   ├── features/
│   │   ├── auth/        useAuth.js, SignIn.jsx, SignUp.jsx, ProtectedRoute.jsx, auth.test.jsx
│   │   ├── cases/       useCases.js, CaseList.jsx, CaseDetail.jsx, cases.test.jsx
│   │   ├── people/      usePeopleForCase.js, PersonList.jsx, AddPersonForm.jsx, people.test.jsx,
│   │   │                profileSchema.js, ProfileEditor.jsx, ProfileEditor.test.jsx
│   │   └── forms/
│   │       ├── engine/  resolveMapping.js, resolveMapping.test.js, fillPdf.js, fillPdf.test.js
│   │       ├── mappings/i130-<edition>.json, i130-mapping.test.js
│   │       ├── FormReview.jsx, FormReview.test.jsx
│   │       └── i130-e2e.test.js
├── assets/forms/i-130.pdf, i-130-fields-report.txt
├── scripts/inspectPdfFields.mjs
└── supabase/migrations/0001_init.sql, supabase/tests/rls.test.js
```

Each `features/<name>` directory owns one responsibility end-to-end (data hook + UI + test), so a reviewer can approve/reject one feature without needing the others in context.

---

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `vite.config.js`, `index.html`, `.env.example`
- Create: `src/main.jsx`, `src/App.jsx`
- Test: `src/App.test.jsx`

**Interfaces:**
- Produces: `src/lib/supabaseClient.js` is NOT created yet (Task 1 only scaffolds the app shell) — later tasks create it.
- Produces: `App` default export, a React Router `<Routes>` shell so later tasks can add routes.

- [ ] **Step 1: Scaffold the Vite React project**

Run:
```bash
npm create vite@latest . -- --template react
```
Expected: `package.json`, `index.html`, `src/main.jsx`, `src/App.jsx` created (accept overwriting the default template content in the next steps).

- [ ] **Step 2: Install dependencies**

Run:
```bash
npm install react-router-dom @supabase/supabase-js pdf-lib
npm install -D vitest @testing-library/react @testing-library/jest-dom jsdom
```

- [ ] **Step 3: Configure Vitest in `vite.config.js`**

```js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.js',
  },
});
```

Create `src/setupTests.js`:
```js
import '@testing-library/jest-dom/vitest';
```

Add to `package.json` `"scripts"`:
```json
"test": "vitest run"
```

- [ ] **Step 4: Write `.env.example`**

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

- [ ] **Step 5: Write the App shell with routing**

`src/App.jsx`:
```jsx
import { BrowserRouter, Routes, Route } from 'react-router-dom';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<div>Mygr8</div>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
```

- [ ] **Step 6: Write the failing smoke test**

`src/App.test.jsx`:
```jsx
import { render, screen } from '@testing-library/react';
import App from './App';

describe('App', () => {
  it('renders without crashing', () => {
    render(<App />);
    expect(screen.getByText('Mygr8')).toBeInTheDocument();
  });
});
```

- [ ] **Step 7: Run the test**

Run: `npx vitest run src/App.test.jsx`
Expected: PASS (1 test)

- [ ] **Step 8: Commit**

```bash
git add .
git commit -m "chore: scaffold Vite/React app with Vitest"
```

---

### Task 2: Verification spike — I-130 PDF field inspection

**Files:**
- Create: `scripts/decryptPdf.mjs`
- Create: `scripts/inspectPdfFields.mjs`
- Create (downloaded manually, then overwritten with the decrypted version by Step 2): `assets/forms/i-130.pdf`
- Create (script output): `assets/forms/i-130-fields-report.txt`
- Modify: `package.json` (add `@neslinesli93/qpdf-wasm` devDependency)

**Interfaces:**
- Produces: `assets/forms/i-130-fields-report.txt`, a plain-text list of every AcroForm field name + type found on the real I-130 PDF. Task 9 consumes this to author the field mapping.
- Produces: `assets/forms/i-130.pdf` as the **decrypted** PDF (the committed asset is not the raw USCIS download — see Step 2).

**Why a decrypt step exists:** an earlier run of this task found the raw USCIS download is encrypted (standard PDF encryption, empty user password — opens fine in any PDF reader/browser, but `pdf-lib` has no decryption support at all; its `ignoreEncryption` option only suppresses the load-time error, it does not decrypt anything, so every field lookup silently returns nothing). This was verified directly: loading the raw file with `pdf-lib` throws `"Input document to PDFDocument.load is encrypted"` without `ignoreEncryption`, and returns 0 fields with it. `mupdf` was evaluated as a fix (it reads the file correctly, all 450 real AcroForm fields, hybrid-XFA field names like `form1[0].#subform[0].Pt2Line4a_FamilyName[0]`) but is **AGPL-3.0 licensed** and was rejected as the runtime library for that reason. The chosen fix decrypts the PDF once, as a build-time asset-prep step, using `qpdf` (Apache-2.0) via the `@neslinesli93/qpdf-wasm` WASM wrapper (ISC license) — a devDependency only, never shipped in the app's runtime bundle. Once decrypted, `pdf-lib` reads it with zero errors and finds all 450 fields (it also automatically strips the file's residual XFA data, which is expected and fine — this plan only needs the AcroForm fields, per the design spec's pure-transcription scope).

- [ ] **Step 1: Download the current I-130 PDF**

Go to `https://www.uscis.gov/i-130` in a browser, download the current edition's fillable PDF (in the "Forms and Document Downloads" section, the `i-130.pdf` link), save it as `assets/forms/i-130.pdf` in this repo. Note the edition date printed on the form (footer, format `MM/DD/YY`) — you'll need it in later tasks. (As of this writing the edition date is `04/01/24`; confirm against your own download rather than assuming this is still current.)

- [ ] **Step 2: Add the qpdf-wasm devDependency and write the decrypt script**

Run:
```bash
npm install --save-dev @neslinesli93/qpdf-wasm
```

`scripts/decryptPdf.mjs`:
```js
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
```

- [ ] **Step 3: Run the decrypt script against the downloaded PDF**

Run: `node scripts/decryptPdf.mjs assets/forms/i-130.pdf`
Expected: `Decrypted assets/forms/i-130.pdf in place (NNNNNN bytes).` with exit code 0. This overwrites the file at that path with the decrypted version — the encrypted original is not kept (it's a straight re-download from USCIS if ever needed again, not meaningfully different data).

- [ ] **Step 4: Write the field-inspection script**

`scripts/inspectPdfFields.mjs`:
```js
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, PDFName } from 'pdf-lib';

const filePath = process.argv[2];
const outPath = process.argv[3];
if (!filePath || !outPath) {
  console.error('Usage: node scripts/inspectPdfFields.mjs <path-to-pdf> <output-report-path>');
  process.exit(1);
}

const bytes = readFileSync(filePath);
const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });

const acroForm = pdfDoc.catalog.lookup(PDFName.of('AcroForm'));
const hasXfaBeforeGetForm = Boolean(acroForm && acroForm.has && acroForm.has(PDFName.of('XFA')));

const form = pdfDoc.getForm();
const fields = form.getFields();

const lines = [
  `Has XFA entry on AcroForm (before getForm()): ${hasXfaBeforeGetForm}`,
  `Field count: ${fields.length}`,
  ...fields.map((field) => `${field.getName()}\t(${field.constructor.name})`),
];
const report = lines.join('\n') + '\n';

writeFileSync(outPath, report);
console.log(report);
```

(Note: `writeFileSync` must be added to the `node:fs` import alongside `readFileSync`.)

- [ ] **Step 5: Run the script against the decrypted PDF**

Run: `node scripts/inspectPdfFields.mjs assets/forms/i-130.pdf assets/forms/i-130-fields-report.txt`

The script writes the full report directly to the output file via `fs.writeFileSync` (not shell redirection/`tee`) — this avoids a real Node-on-Windows bug where piping a large burst of `console.log` output through `tee`/`Tee-Object` can truncate before the process exits. After running, open `assets/forms/i-130-fields-report.txt` and confirm the last line is a complete, well-formed field entry (not cut off mid-word) and the file has `Field count + 2` lines total (2 header lines + one per field).

**Decision point:**
- Expected result on the decrypted file: `Has XFA entry on AcroForm (before getForm()): true` (this is normal — pdf-lib only strips XFA lazily, inside `getForm()`, not at `.load()` time, so the raw catalog still shows the entry at the point this script checks it) and `Field count: 450`. If you see a materially different field count (e.g. still 0, or an error), the decrypt step did not work — re-check Step 3's output, do not proceed.
- If field count is a large number close to 450 — proceed to Task 3.
- If field count is still near zero after decryption, **stop** — this means the file has a further issue beyond encryption; escalate rather than guessing at another fallback.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json scripts/decryptPdf.mjs scripts/inspectPdfFields.mjs assets/forms/i-130.pdf assets/forms/i-130-fields-report.txt
git commit -m "spike: decrypt I-130 PDF, verify standard AcroForm fields, capture field report"
```

---

### Task 3: PDF-fill engine

**Files:**
- Create: `src/lib/pathUtils.js`, `src/lib/pathUtils.test.js`
- Create: `src/features/forms/engine/resolveMapping.js`, `resolveMapping.test.js`
- Create: `src/features/forms/engine/fillPdf.js`, `fillPdf.test.js`

**Interfaces:**
- Produces: `getPath(obj, path)` / `setPath(obj, path, value)` from `src/lib/pathUtils.js`, consumed by `resolveMapping.js` (Task 3) and `ProfileEditor.jsx` (Task 8).
- Produces: `resolveMapping(mappingConfig, caseContext) -> Record<string, unknown>` where `mappingConfig = { fields: [{ pdfField: string, source: { role: string, path: string } }] }` and `caseContext = { peopleByRole: Record<string, object> }`.
- Produces: `fillPdf(pdfBytes: Uint8Array, fieldValues: Record<string, unknown>) -> Promise<Uint8Array>`.

- [ ] **Step 1: Write the failing tests for `pathUtils`**

`src/lib/pathUtils.test.js`:
```js
import { getPath, setPath } from './pathUtils';

describe('pathUtils', () => {
  it('getPath reads a nested value by dot path', () => {
    expect(getPath({ a: { b: 'value' } }, 'a.b')).toBe('value');
  });

  it('getPath returns undefined for a missing path without throwing', () => {
    expect(getPath({ a: {} }, 'a.b.c')).toBeUndefined();
  });

  it('setPath writes a nested value, creating intermediate objects', () => {
    const target = {};
    setPath(target, 'a.b', 'value');
    expect(target).toEqual({ a: { b: 'value' } });
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/lib/pathUtils.test.js`
Expected: FAIL (`pathUtils.js` does not exist)

- [ ] **Step 3: Implement `pathUtils.js`**

```js
export function getPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

export function setPath(obj, path, value) {
  const keys = path.split('.');
  let cursor = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (typeof cursor[key] !== 'object' || cursor[key] === null) {
      cursor[key] = {};
    }
    cursor = cursor[key];
  }
  cursor[keys[keys.length - 1]] = value;
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/lib/pathUtils.test.js`
Expected: PASS (3 tests)

- [ ] **Step 5: Write the failing tests for `resolveMapping`**

`src/features/forms/engine/resolveMapping.test.js`:
```js
import { resolveMapping } from './resolveMapping';

describe('resolveMapping', () => {
  it('pulls values from the profile of the person assigned to each field\'s role', () => {
    const mappingConfig = {
      fields: [
        { pdfField: 'Pt1Line1a_FamilyName', source: { role: 'petitioner', path: 'biographic.familyName' } },
        { pdfField: 'Pt2Line1a_FamilyName', source: { role: 'beneficiary', path: 'biographic.familyName' } },
      ],
    };
    const caseContext = {
      peopleByRole: {
        petitioner: { biographic: { familyName: 'Gomez' } },
        beneficiary: { biographic: { familyName: 'Lopez' } },
      },
    };

    expect(resolveMapping(mappingConfig, caseContext)).toEqual({
      Pt1Line1a_FamilyName: 'Gomez',
      Pt2Line1a_FamilyName: 'Lopez',
    });
  });

  it('resolves missing roles or paths to an empty string rather than throwing', () => {
    const mappingConfig = {
      fields: [{ pdfField: 'Pt3Line1a_FamilyName', source: { role: 'joint_sponsor', path: 'biographic.familyName' } }],
    };

    expect(resolveMapping(mappingConfig, { peopleByRole: {} })).toEqual({
      Pt3Line1a_FamilyName: '',
    });
  });
});
```

- [ ] **Step 6: Run to verify it fails**

Run: `npx vitest run src/features/forms/engine/resolveMapping.test.js`
Expected: FAIL (`resolveMapping.js` does not exist)

- [ ] **Step 7: Implement `resolveMapping.js`**

```js
import { getPath } from '../../../lib/pathUtils';

export function resolveMapping(mappingConfig, caseContext) {
  const values = {};
  for (const entry of mappingConfig.fields) {
    const person = caseContext.peopleByRole[entry.source.role];
    const value = person ? getPath(person, entry.source.path) : undefined;
    values[entry.pdfField] = value ?? '';
  }
  return values;
}
```

- [ ] **Step 8: Run to verify it passes**

Run: `npx vitest run src/features/forms/engine/resolveMapping.test.js`
Expected: PASS (2 tests)

- [ ] **Step 9: Write the failing tests for `fillPdf`**

`src/features/forms/engine/fillPdf.test.js`:
```js
import { PDFDocument } from 'pdf-lib';
import { fillPdf } from './fillPdf';

async function buildTestPdf() {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([300, 300]);
  const form = pdfDoc.getForm();

  const nameField = form.createTextField('applicant.fullName');
  nameField.addToPage(page, { x: 10, y: 250, width: 200, height: 20 });

  const checkbox = form.createCheckBox('applicant.isMarried');
  checkbox.addToPage(page, { x: 10, y: 220, width: 20, height: 20 });

  return pdfDoc.save();
}

describe('fillPdf', () => {
  it('writes values into the correct named fields', async () => {
    const pdfBytes = await buildTestPdf();
    const filled = await fillPdf(pdfBytes, {
      'applicant.fullName': 'Maria Gomez',
      'applicant.isMarried': true,
    });

    const filledDoc = await PDFDocument.load(filled);
    const form = filledDoc.getForm();
    expect(form.getTextField('applicant.fullName').getText()).toBe('Maria Gomez');
    expect(form.getCheckBox('applicant.isMarried').isChecked()).toBe(true);
  });

  it('ignores field values that do not match any field on the PDF', async () => {
    const pdfBytes = await buildTestPdf();
    const filled = await fillPdf(pdfBytes, {
      'nonexistent.field': 'ignored',
      'applicant.fullName': 'Jose Lopez',
    });

    const filledDoc = await PDFDocument.load(filled);
    expect(filledDoc.getForm().getTextField('applicant.fullName').getText()).toBe('Jose Lopez');
  });
});
```

**Addendum (added after Task 3's review): dropdown and radio-group handling.** The task reviewer found that `pdf-lib`'s `PDFDropdown.select()` and `PDFRadioGroup.select()` behave differently for an option not in the field's fixed list — verified directly against `node_modules/pdf-lib/cjs/api/form/PDFDropdown.js` and `PDFRadioGroup.js`:
- `PDFRadioGroup.select(option)` calls `assertIsOneOf(option, 'option', validOptions)` — **throws** for an invalid option.
- `PDFDropdown.select(options)` checks `validOptions.includes(option)` and, if not found, calls `this.enableEditing()` and sets the value anyway as free text — it **never throws**.

A single try/catch around `.select()` (as originally written) is therefore only a correct "leave unset if invalid" guard for radio groups. For dropdowns it would silently accept a mismatched value as edited free text instead of leaving the field unset. Since I-130 has dropdown-style fields (e.g. state/country pickers), this needs explicit handling, not just a try/catch.

Extend `fillPdf.test.js` (before the closing `});` of the `describe` block, so it still runs together with the tests above) with dropdown and radio-group cases:

```js
  it('selects a valid dropdown option and leaves an invalid one unset', async () => {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([300, 300]);
    const form = pdfDoc.getForm();

    const validDropdown = form.createDropdown('applicant.state');
    validDropdown.addOptions(['CA', 'NY', 'TX']);
    validDropdown.addToPage(page, { x: 10, y: 190, width: 100, height: 20 });

    const invalidDropdown = form.createDropdown('applicant.otherState');
    invalidDropdown.addOptions(['CA', 'NY', 'TX']);
    invalidDropdown.addToPage(page, { x: 10, y: 160, width: 100, height: 20 });

    const pdfBytes = await pdfDoc.save();

    const filled = await fillPdf(pdfBytes, {
      'applicant.state': 'NY',
      'applicant.otherState': 'ZZ', // not a valid option
    });

    const filledDoc = await PDFDocument.load(filled);
    const filledForm = filledDoc.getForm();
    expect(filledForm.getDropdown('applicant.state').getSelected()).toEqual(['NY']);
    expect(filledForm.getDropdown('applicant.otherState').getSelected()).toEqual([]);
  });

  it('selects a valid radio option and leaves an invalid one unset', async () => {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([300, 300]);
    const form = pdfDoc.getForm();

    const validRadio = form.createRadioGroup('applicant.gender');
    validRadio.addOptionToPage('Male', page, { x: 10, y: 130, width: 20, height: 20 });
    validRadio.addOptionToPage('Female', page, { x: 40, y: 130, width: 20, height: 20 });

    const invalidRadio = form.createRadioGroup('applicant.otherGender');
    invalidRadio.addOptionToPage('Male', page, { x: 10, y: 100, width: 20, height: 20 });
    invalidRadio.addOptionToPage('Female', page, { x: 40, y: 100, width: 20, height: 20 });

    const pdfBytes = await pdfDoc.save();

    const filled = await fillPdf(pdfBytes, {
      'applicant.gender': 'Female',
      'applicant.otherGender': 'Unknown', // not a valid option
    });

    const filledDoc = await PDFDocument.load(filled);
    const filledForm = filledDoc.getForm();
    expect(filledForm.getRadioGroup('applicant.gender').getSelected()).toBe('Female');
    expect(filledForm.getRadioGroup('applicant.otherGender').getSelected()).toBeUndefined();
  });
```

- [ ] **Step 10: Run to verify it fails**

Run: `npx vitest run src/features/forms/engine/fillPdf.test.js`
Expected: FAIL (`fillPdf.js` does not exist)

- [ ] **Step 11: Implement `fillPdf.js`**

```js
import { PDFDocument } from 'pdf-lib';

export async function fillPdf(pdfBytes, fieldValues) {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const form = pdfDoc.getForm();

  for (const [fieldName, value] of Object.entries(fieldValues)) {
    const field = safeGetField(form, fieldName);
    if (!field) continue;

    if (typeof field.setText === 'function') {
      field.setText(value === '' || value == null ? '' : String(value));
    } else if (typeof field.check === 'function') {
      if (value) field.check();
      else field.uncheck();
    } else if (typeof field.select === 'function' && value) {
      selectIfValidOption(field, String(value));
    }
  }

  return pdfDoc.save();
}

// PDFDropdown.select() silently accepts an option not in the field's list
// (it enables free-text editing rather than throwing) — unlike
// PDFRadioGroup.select(), which throws for an invalid option. Both field
// types expose getOptions(), so checking membership explicitly before
// calling select() gives the same "leave unset if invalid" behavior for
// both, without depending on which one would or wouldn't throw. The
// try/catch below is a defensive fallback for any select()-capable field
// type that doesn't expose getOptions() (none of pdf-lib's current field
// types omit it, but this keeps the function safe if that ever changes).
function selectIfValidOption(field, value) {
  if (typeof field.getOptions === 'function') {
    if (!field.getOptions().includes(value)) return;
    field.select(value);
    return;
  }
  try {
    field.select(value);
  } catch {
    // option not present on this field; leave unset
  }
}

function safeGetField(form, name) {
  try {
    return form.getField(name);
  } catch {
    return null;
  }
}
```

- [ ] **Step 12: Run to verify it passes**

Run: `npx vitest run src/features/forms/engine/fillPdf.test.js`
Expected: PASS (4 tests)

- [ ] **Step 13: Commit**

```bash
git add src/lib/pathUtils.js src/lib/pathUtils.test.js src/features/forms/engine
git commit -m "feat: generic PDF-fill engine (resolveMapping + fillPdf)"
```

---

### Task 4: Supabase schema + RLS

**Files:**
- Create: `supabase/migrations/0001_init.sql`
- Create: `supabase/tests/rls.test.js`

**Interfaces:**
- Produces tables: `cases(id, owner_id, name, created_at)`, `people(id, owner_id, display_name, profile jsonb, created_at)`, `case_people(case_id, person_id, role)`, `generated_forms(id, case_id, form_type, mapping_version, generated_at)`. Consumed by `useCases`, `usePeopleForCase`, and the Task 10 generate handler.

- [ ] **Step 1: Initialize Supabase locally (if not already done)**

Run:
```bash
supabase init
supabase start
```
Expected: prints local `API URL`, `anon key`, and `service_role key`. Keep these values for Step 4.

- [ ] **Step 2: Write the migration**

`supabase/migrations/0001_init.sql`:
```sql
create table cases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table people (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  profile jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table case_people (
  case_id uuid not null references cases(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  role text not null,
  primary key (case_id, person_id, role)
);

create table generated_forms (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cases(id) on delete cascade,
  form_type text not null,
  mapping_version text not null,
  generated_at timestamptz not null default now()
);

alter table cases enable row level security;
alter table people enable row level security;
alter table case_people enable row level security;
alter table generated_forms enable row level security;

create policy "Owners manage their cases" on cases
  for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "Owners manage their people" on people
  for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "Owners manage case_people via case ownership" on case_people
  for all
  using (exists (select 1 from cases c where c.id = case_people.case_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from cases c where c.id = case_people.case_id and c.owner_id = auth.uid()));

create policy "Owners manage generated_forms via case ownership" on generated_forms
  for all
  using (exists (select 1 from cases c where c.id = generated_forms.case_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from cases c where c.id = generated_forms.case_id and c.owner_id = auth.uid()));
```

- [ ] **Step 3: Apply the migration locally**

Run: `supabase db reset`
Expected: migration applies cleanly, no errors.

- [ ] **Step 4: Write the failing RLS test**

`supabase/tests/rls.test.js`:
```js
// @vitest-environment node
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const ANON_KEY = process.env.SUPABASE_LOCAL_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

let userAId;
let userAClient;
let userBClient;
let caseIdOwnedByA;

beforeAll(async () => {
  const { data: userA } = await admin.auth.admin.createUser({
    email: 'user-a@test.local',
    password: 'password123',
    email_confirm: true,
  });
  userAId = userA.user.id;

  await admin.auth.admin.createUser({
    email: 'user-b@test.local',
    password: 'password123',
    email_confirm: true,
  });

  userAClient = createClient(SUPABASE_URL, ANON_KEY);
  await userAClient.auth.signInWithPassword({ email: 'user-a@test.local', password: 'password123' });

  userBClient = createClient(SUPABASE_URL, ANON_KEY);
  await userBClient.auth.signInWithPassword({ email: 'user-b@test.local', password: 'password123' });

  const { data: created } = await userAClient
    .from('cases')
    .insert({ owner_id: userAId, name: "User A's case" })
    .select()
    .single();
  caseIdOwnedByA = created.id;
});

afterAll(async () => {
  await admin.from('cases').delete().eq('id', caseIdOwnedByA);
});

describe('cases RLS', () => {
  it('lets the owner read their own case', async () => {
    const { data, error } = await userAClient.from('cases').select().eq('id', caseIdOwnedByA);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it('hides the case from a different user', async () => {
    const { data, error } = await userBClient.from('cases').select().eq('id', caseIdOwnedByA);
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });
});
```

- [ ] **Step 5: Run to verify it fails**

Set the env vars from Step 1's `supabase start` output, then run the test (PowerShell shown; use `export` on bash):
```powershell
$env:SUPABASE_LOCAL_ANON_KEY="<anon key from supabase start>"
$env:SUPABASE_LOCAL_SERVICE_ROLE_KEY="<service_role key from supabase start>"
npx vitest run supabase/tests/rls.test.js
```
Expected: FAIL (no migration applied yet, or tables don't exist) — if Step 3 already ran successfully, this may instead fail because policies aren't correct yet; confirm by temporarily commenting out the `alter table ... enable row level security` lines and re-running `supabase db reset` — the "hides the case" test should fail without RLS enabled, proving the test actually exercises RLS. Restore the lines before continuing.

- [ ] **Step 6: Run to verify it passes**

Run: `npx vitest run supabase/tests/rls.test.js`
Expected: PASS (2 tests)

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/0001_init.sql supabase/tests/rls.test.js
git commit -m "feat: cases/people/case_people/generated_forms schema with owner-scoped RLS"
```

---

### Task 5: Auth

**Files:**
- Create: `src/lib/supabaseClient.js`
- Create: `src/features/auth/useAuth.js`, `SignIn.jsx`, `SignUp.jsx`, `ProtectedRoute.jsx`
- Test: `src/features/auth/auth.test.jsx`
- Modify: `src/App.jsx`

**Interfaces:**
- Produces: `supabase` client, default export from `src/lib/supabaseClient.js`. Consumed by every later data hook.
- Produces: `useAuth() -> { user, loading, signIn(email, password), signUp(email, password), signOut() }`.
- Produces: `<ProtectedRoute>{children}</ProtectedRoute>` — renders children if `user` is present, otherwise redirects to `/login`.

- [ ] **Step 1: Create the Supabase client**

`src/lib/supabaseClient.js`:
```js
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);
```

- [ ] **Step 2: Write the failing test for `useAuth` and `SignIn`**

`src/features/auth/auth.test.jsx`:
```jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { supabase } from '../../lib/supabaseClient';
import SignIn from './SignIn';

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: null }),
    },
  },
}));

describe('SignIn', () => {
  it('calls supabase.auth.signInWithPassword with the entered credentials', async () => {
    render(<SignIn />);

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'a@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'a@example.com',
        password: 'secret123',
      });
    });
  });
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `npx vitest run src/features/auth/auth.test.jsx`
Expected: FAIL (`SignIn.jsx` does not exist)

- [ ] **Step 4: Implement `useAuth.js`**

```js
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  return {
    user,
    loading,
    signIn: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signUp: (email, password) => supabase.auth.signUp({ email, password }),
    signOut: () => supabase.auth.signOut(),
  };
}
```

- [ ] **Step 5: Implement `SignIn.jsx`**

```jsx
import { useState } from 'react';
import { useAuth } from './useAuth';

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    signIn(email, password);
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="email">Email</label>
      <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="password">Password</label>
      <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="submit">Sign in</button>
    </form>
  );
}
```

- [ ] **Step 6: Run to verify it passes**

Run: `npx vitest run src/features/auth/auth.test.jsx`
Expected: PASS (1 test)

- [ ] **Step 7: Implement `SignUp.jsx`** (mirrors `SignIn.jsx`)

```jsx
import { useState } from 'react';
import { useAuth } from './useAuth';

export default function SignUp() {
  const { signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    signUp(email, password);
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="signup-email">Email</label>
      <input id="signup-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="signup-password">Password</label>
      <input id="signup-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="submit">Sign up</button>
    </form>
  );
}
```

- [ ] **Step 8: Implement `ProtectedRoute.jsx`**

```jsx
import { Navigate } from 'react-router-dom';
import { useAuth } from './useAuth';

export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}
```

- [ ] **Step 9: Wire routes into `App.jsx`**

```jsx
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import SignIn from './features/auth/SignIn';
import SignUp from './features/auth/SignUp';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import CaseList from './features/cases/CaseList';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route
          path="/cases"
          element={
            <ProtectedRoute>
              <CaseList />
            </ProtectedRoute>
          }
        />
        <Route path="/" element={<div>Mygr8</div>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
```

(`CaseList` is created in Task 6 — this step's import will fail until then. Proceed directly to Task 6 rather than running the full suite here.)

- [ ] **Step 10: Commit**

```bash
git add src/lib/supabaseClient.js src/features/auth
git commit -m "feat: Supabase auth (sign in/up, protected routes)"
```

---

### Task 6: Case CRUD

**Files:**
- Create: `src/features/cases/useCases.js`, `CaseList.jsx`, `CaseDetail.jsx`
- Test: `src/features/cases/cases.test.jsx`
- Modify: `src/App.jsx` (add `/cases/:caseId` route)

**Interfaces:**
- Produces: `useCases() -> { cases, loading, createCase(name) }`. Consumes `supabase` client and `useAuth().user.id`.
- Produces: `CaseDetail` renders at `/cases/:caseId`, consumed as the container Task 7/8/10 add UI into.

- [ ] **Step 1: Write the failing test for `useCases` via `CaseList`**

`src/features/cases/cases.test.jsx`:
```jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { supabase } from '../../lib/supabaseClient';
import CaseList from './CaseList';

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }) },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ data: [{ id: 'case-1', name: 'Existing Case' }], error: null }),
      insert: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { id: 'case-2', name: 'New Case' }, error: null }),
    })),
  },
}));

describe('CaseList', () => {
  it('lists existing cases and creates a new one', async () => {
    render(
      <MemoryRouter>
        <CaseList />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Existing Case')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/case name/i), { target: { value: 'New Case' } });
    fireEvent.click(screen.getByRole('button', { name: /create case/i }));

    // Asserts the create actually reaches Supabase with the right payload AND
    // that the UI reflects the new case — not just that `.from('cases')` was
    // called (which would already be true from the initial list-load alone).
    await waitFor(() => {
      const insertMock = supabase.from.mock.results.find((r) => r.value.insert)?.value.insert;
      expect(insertMock).toHaveBeenCalledWith({ owner_id: 'user-1', name: 'New Case' });
    });
    expect(await screen.findByText('New Case')).toBeInTheDocument();
  });
});
```

(Note: since the mock's `from()` returns a fresh object each call, asserting on a specific `insert` call requires finding the call that has an `insert` mock — the snippet above does this by scanning `supabase.from.mock.results`. If this proves awkward in practice, an equally valid alternative is restructuring the mock so `insert` is a single shared `vi.fn()` referenced by every `from()` call, then asserting on that shared reference directly — either approach is acceptable as long as the assertion would fail if `createCase` were gutted to a no-op.)

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/features/cases/cases.test.jsx`
Expected: FAIL (`CaseList.jsx` does not exist)

- [ ] **Step 3: Implement `useCases.js`**

```js
import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';

export function useCases() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data: userData } = await supabase.auth.getUser();
    const ownerId = userData.user.id;
    const { data } = await supabase.from('cases').select('id, name').eq('owner_id', ownerId);
    setCases(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createCase(name) {
    const { data: userData } = await supabase.auth.getUser();
    const ownerId = userData.user.id;
    const { data } = await supabase.from('cases').insert({ owner_id: ownerId, name }).select().single();
    setCases((prev) => [...prev, data]);
    return data;
  }

  return { cases, loading, createCase };
}
```

- [ ] **Step 4: Implement `CaseList.jsx`**

```jsx
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCases } from './useCases';

export default function CaseList() {
  const { cases, loading, createCase } = useCases();
  const [name, setName] = useState('');

  async function handleCreate(e) {
    e.preventDefault();
    await createCase(name);
    setName('');
  }

  if (loading) return null;

  return (
    <div>
      <form onSubmit={handleCreate}>
        <label htmlFor="case-name">Case name</label>
        <input id="case-name" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit">Create case</button>
      </form>
      <ul>
        {cases.map((c) => (
          <li key={c.id}>
            <Link to={`/cases/${c.id}`}>{c.name}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 5: Run to verify it passes**

Run: `npx vitest run src/features/cases/cases.test.jsx`
Expected: PASS (1 test)

- [ ] **Step 6: Implement `CaseDetail.jsx`** (container for Tasks 7/8/10 to build into)

```jsx
import { useParams } from 'react-router-dom';

export default function CaseDetail() {
  const { caseId } = useParams();
  return <div data-testid="case-detail" data-case-id={caseId} />;
}
```

- [ ] **Step 7: Add the `/cases/:caseId` route to `App.jsx`**

Add inside `<Routes>`, alongside the existing `/cases` route:
```jsx
<Route
  path="/cases/:caseId"
  element={
    <ProtectedRoute>
      <CaseDetail />
    </ProtectedRoute>
  }
/>
```
(Add `import CaseDetail from './features/cases/CaseDetail';` at the top.)

- [ ] **Step 8: Commit**

```bash
git add src/features/cases src/App.jsx
git commit -m "feat: case list and case detail routing"
```

---

### Task 7: People + roles CRUD

**Files:**
- Create: `src/features/people/usePeopleForCase.js`, `PersonList.jsx`, `AddPersonForm.jsx`
- Test: `src/features/people/people.test.jsx`
- Modify: `src/features/cases/CaseDetail.jsx`

**Interfaces:**
- Produces: `usePeopleForCase(caseId) -> { people, loading, addPerson({ displayName, role }) }` where each item in `people` is `{ id, display_name, role, profile }`. Consumed by Task 8's `ProfileEditor` wiring and Task 9/10's role-based lookups.

- [ ] **Step 1: Write the failing test**

**Addendum (added after Task 7's review): the original version of this test only asserted `supabase.from` was called with `'people'`, which does have real discriminating power (the initial list-load never touches the `'people'` table, only `'case_people'`), but it doesn't verify the actual insert payloads or that adding a person used the right role/display name. Following the same pattern used to fix an analogous gap in Task 6, this version asserts on shared, named insert mocks so a broken (or gutted) `addPerson` would fail the test even though the table-name check alone would not have caught it.**

`src/features/people/people.test.jsx`:
```jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import PersonList from './PersonList';

const { peopleInsertMock, casePeopleInsertMock } = vi.hoisted(() => ({
  peopleInsertMock: vi.fn().mockReturnThis(),
  casePeopleInsertMock: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }) },
    from: vi.fn((table) => {
      if (table === 'case_people') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockResolvedValue({
            data: [{ role: 'petitioner', people: { id: 'p1', display_name: 'Ana Gomez', profile: {} } }],
            error: null,
          }),
          insert: casePeopleInsertMock,
        };
      }
      return {
        insert: peopleInsertMock,
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: { id: 'p2' }, error: null }),
      };
    }),
  },
}));

describe('PersonList', () => {
  it('lists people already on the case and adds a new one with a role', async () => {
    render(<PersonList caseId="case-1" />);

    await waitFor(() => expect(screen.getByText(/ana gomez/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Carlos Lopez' } });
    fireEvent.change(screen.getByLabelText(/role/i), { target: { value: 'beneficiary' } });
    fireEvent.click(screen.getByRole('button', { name: /add person/i }));

    await waitFor(() => {
      expect(peopleInsertMock).toHaveBeenCalledWith({
        owner_id: 'user-1',
        display_name: 'Carlos Lopez',
        profile: {},
      });
    });
    expect(casePeopleInsertMock).toHaveBeenCalledWith({
      case_id: 'case-1',
      person_id: 'p2',
      role: 'beneficiary',
    });
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/features/people/people.test.jsx`
Expected: FAIL (`PersonList.jsx` does not exist)

- [ ] **Step 3: Implement `usePeopleForCase.js`**

```js
import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';

const ROLES = ['petitioner', 'beneficiary', 'spouse', 'child', 'sponsor', 'joint_sponsor'];

export function usePeopleForCase(caseId) {
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('case_people')
      .select('role, people (id, display_name, profile)')
      .eq('case_id', caseId);
    setPeople((data ?? []).map((row) => ({ ...row.people, role: row.role })));
    setLoading(false);
  }, [caseId]);

  useEffect(() => {
    load();
  }, [load]);

  async function addPerson({ displayName, role }) {
    const { data: userData } = await supabase.auth.getUser();
    const { data: person } = await supabase
      .from('people')
      .insert({ owner_id: userData.user.id, display_name: displayName, profile: {} })
      .select()
      .single();
    await supabase.from('case_people').insert({ case_id: caseId, person_id: person.id, role });
    await load();
  }

  return { people, loading, addPerson, ROLES };
}
```

- [ ] **Step 4: Implement `AddPersonForm.jsx`**

```jsx
import { useState } from 'react';

const ROLES = ['petitioner', 'beneficiary', 'spouse', 'child', 'sponsor', 'joint_sponsor'];

export default function AddPersonForm({ onAdd }) {
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState(ROLES[0]);

  function handleSubmit(e) {
    e.preventDefault();
    onAdd({ displayName, role });
    setDisplayName('');
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="display-name">Display name</label>
      <input id="display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
      <label htmlFor="role">Role</label>
      <select id="role" value={role} onChange={(e) => setRole(e.target.value)}>
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      <button type="submit">Add person</button>
    </form>
  );
}
```

- [ ] **Step 5: Implement `PersonList.jsx`**

```jsx
import { usePeopleForCase } from './usePeopleForCase';
import AddPersonForm from './AddPersonForm';

export default function PersonList({ caseId }) {
  const { people, loading, addPerson } = usePeopleForCase(caseId);

  if (loading) return null;

  return (
    <div>
      <AddPersonForm onAdd={addPerson} />
      <ul>
        {people.map((p) => (
          <li key={`${p.id}-${p.role}`}>
            {p.display_name} — {p.role}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 6: Run to verify it passes**

Run: `npx vitest run src/features/people/people.test.jsx`
Expected: PASS (1 test)

- [ ] **Step 7: Wire `PersonList` into `CaseDetail.jsx`**

```jsx
import { useParams } from 'react-router-dom';
import PersonList from '../people/PersonList';

export default function CaseDetail() {
  const { caseId } = useParams();
  return (
    <div data-testid="case-detail" data-case-id={caseId}>
      <PersonList caseId={caseId} />
    </div>
  );
}
```

- [ ] **Step 8: Commit**

```bash
git add src/features/people src/features/cases/CaseDetail.jsx
git commit -m "feat: people + role assignment within a case"
```

---

### Task 8: Profile editor UI

**Files:**
- Create: `src/features/people/profileSchema.js`
- Create: `src/features/people/ProfileEditor.jsx`
- Test: `src/features/people/ProfileEditor.test.jsx`
- Modify: `src/features/people/PersonList.jsx` (add an edit-profile link/toggle per person)

**Interfaces:**
- Produces: `PROFILE_SCHEMA` (array of `{ section, label, fields: [{ key, label, type, required, options? }] }`), consumed by `ProfileEditor` and later by Task 9's mapping authoring as the canonical list of our own internal profile keys.
- Produces: `<ProfileEditor profile={person.profile} onSave={(updatedProfile) => void} />`.

- [ ] **Step 1: Define `profileSchema.js`**

```js
export const PROFILE_SCHEMA = [
  {
    section: 'biographic',
    label: 'Biographic Information',
    fields: [
      { key: 'biographic.familyName', label: 'Family Name (Last Name)', type: 'text', required: true },
      { key: 'biographic.givenName', label: 'Given Name (First Name)', type: 'text', required: true },
      { key: 'biographic.middleName', label: 'Middle Name', type: 'text', required: false },
      { key: 'biographic.dateOfBirth', label: 'Date of Birth', type: 'date', required: true },
      { key: 'biographic.gender', label: 'Gender', type: 'select', options: ['Male', 'Female'], required: true },
      { key: 'biographic.cityOfBirth', label: 'City/Town/Village of Birth', type: 'text', required: true },
      { key: 'biographic.countryOfBirth', label: 'Country of Birth', type: 'text', required: true },
    ],
  },
  {
    section: 'contact',
    label: 'Mailing Address',
    fields: [
      { key: 'mailingAddress.street', label: 'Street Address', type: 'text', required: true },
      { key: 'mailingAddress.unit', label: 'Apt/Ste/Flr', type: 'text', required: false },
      { key: 'mailingAddress.city', label: 'City or Town', type: 'text', required: true },
      { key: 'mailingAddress.state', label: 'State', type: 'text', required: false },
      { key: 'mailingAddress.zip', label: 'ZIP Code', type: 'text', required: false },
      { key: 'mailingAddress.country', label: 'Country', type: 'text', required: true },
    ],
  },
  {
    section: 'identifiers',
    label: 'Identifiers',
    fields: [
      { key: 'identifiers.alienNumber', label: 'A-Number', type: 'text', required: false },
      { key: 'identifiers.passportNumber', label: 'Passport Number', type: 'text', required: false },
      { key: 'identifiers.ssn', label: 'Social Security Number', type: 'text', required: false },
    ],
  },
];
```

- [ ] **Step 2: Write the failing test**

**Correction (added after Task 8's implementation): the schema has 9 required fields across the biographic and mailing-address sections** (`familyName`, `givenName`, `dateOfBirth`, `gender`, `cityOfBirth`, `countryOfBirth`, `street`, `city`, `country`). A version of this test that only fills 2 of them would trip the required-field validation and never reach `onSave` at all — the "saves nested field values" test must fill every required field to actually exercise the save path, not the validation-block path. The implementer caught this while writing the test and fixed it; the corrected version is below.

`src/features/people/ProfileEditor.test.jsx`:
```jsx
import { render, screen, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';
import ProfileEditor from './ProfileEditor';

describe('ProfileEditor', () => {
  it('saves nested field values under the correct profile path', () => {
    const onSave = vi.fn();
    render(<ProfileEditor profile={{}} onSave={onSave} />);

    fireEvent.change(screen.getByLabelText('Family Name (Last Name)'), { target: { value: 'Gomez' } });
    fireEvent.change(screen.getByLabelText('Given Name (First Name)'), { target: { value: 'Ana' } });
    fireEvent.change(screen.getByLabelText('Date of Birth'), { target: { value: '1990-01-15' } });
    fireEvent.change(screen.getByLabelText('Gender'), { target: { value: 'Female' } });
    fireEvent.change(screen.getByLabelText('City/Town/Village of Birth'), { target: { value: 'Madrid' } });
    fireEvent.change(screen.getByLabelText('Country of Birth'), { target: { value: 'Spain' } });
    fireEvent.change(screen.getByLabelText('Street Address'), { target: { value: '123 Main St' } });
    fireEvent.change(screen.getByLabelText('City or Town'), { target: { value: 'New York' } });
    fireEvent.change(screen.getByLabelText('Country'), { target: { value: 'United States' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        biographic: expect.objectContaining({ familyName: 'Gomez' }),
        mailingAddress: expect.objectContaining({ street: '123 Main St' }),
      })
    );
  });

  it('blocks save when a required field is empty', () => {
    const onSave = vi.fn();
    render(<ProfileEditor profile={{}} onSave={onSave} />);

    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/required/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `npx vitest run src/features/people/ProfileEditor.test.jsx`
Expected: FAIL (`ProfileEditor.jsx` does not exist)

- [ ] **Step 4: Implement `ProfileEditor.jsx`**

```jsx
import { useState } from 'react';
import { getPath, setPath } from '../../lib/pathUtils';
import { PROFILE_SCHEMA } from './profileSchema';

export default function ProfileEditor({ profile, onSave }) {
  // Guards against a null/undefined profile (e.g. an unset JSONB column) --
  // without this, the first handleChange call throws inside setPath.
  const [draft, setDraft] = useState(profile ?? {});
  const [error, setError] = useState('');

  function handleChange(key, value) {
    const next = structuredClone(draft);
    setPath(next, key, value);
    setDraft(next);
  }

  function handleSubmit(e) {
    e.preventDefault();
    for (const section of PROFILE_SCHEMA) {
      for (const field of section.fields) {
        if (field.required && !getPath(draft, field.key)) {
          setError(`${field.label} is required`);
          return;
        }
      }
    }
    setError('');
    onSave(draft);
  }

  return (
    <form onSubmit={handleSubmit}>
      {PROFILE_SCHEMA.map((section) => (
        <fieldset key={section.section}>
          <legend>{section.label}</legend>
          {section.fields.map((field) => (
            <div key={field.key}>
              <label htmlFor={field.key}>{field.label}</label>
              {field.type === 'select' ? (
                <select
                  id={field.key}
                  value={getPath(draft, field.key) ?? ''}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                >
                  <option value="" />
                  {field.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={field.key}
                  type={field.type}
                  value={getPath(draft, field.key) ?? ''}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                />
              )}
            </div>
          ))}
        </fieldset>
      ))}
      {error && <p role="alert">{error}</p>}
      <button type="submit">Save profile</button>
    </form>
  );
}
```

- [ ] **Step 5: Run to verify it passes**

Run: `npx vitest run src/features/people/ProfileEditor.test.jsx`
Expected: PASS (2 tests)

- [ ] **Step 6: Wire an edit-profile toggle into `PersonList.jsx`**

```jsx
import { useState } from 'react';
import { usePeopleForCase } from './usePeopleForCase';
import AddPersonForm from './AddPersonForm';
import ProfileEditor from './ProfileEditor';
import { supabase } from '../../lib/supabaseClient';

export default function PersonList({ caseId }) {
  const { people, loading, addPerson } = usePeopleForCase(caseId);
  const [editingId, setEditingId] = useState(null);

  if (loading) return null;

  async function handleSaveProfile(personId, updatedProfile) {
    await supabase.from('people').update({ profile: updatedProfile }).eq('id', personId);
    setEditingId(null);
  }

  return (
    <div>
      <AddPersonForm onAdd={addPerson} />
      <ul>
        {people.map((p) => (
          <li key={`${p.id}-${p.role}`}>
            {p.display_name} — {p.role}
            <button type="button" onClick={() => setEditingId(p.id)}>
              Edit profile
            </button>
            {editingId === p.id && (
              <ProfileEditor profile={p.profile} onSave={(updated) => handleSaveProfile(p.id, updated)} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 7: Commit**

```bash
git add src/features/people
git commit -m "feat: schema-driven profile editor for people"
```

---

### Task 9: I-130 field mapping

**Files:**
- Modify: `src/features/forms/engine/resolveMapping.js`, `resolveMapping.test.js` (engine extension, see Step 1)
- Create: `src/features/forms/mappings/i130-<edition>.json` (replace `<edition>` with the real edition, e.g. `i130-2025-03.json`, using the date noted in Task 2 Step 1)
- Test: `src/features/forms/mappings/i130-mapping.test.js`

**Interfaces:**
- Produces: the mapping config file, `{ formType: 'I-130', edition: string, pdfAsset: string, fields: [{ pdfField: string, source: { role: string, path: string }, matchValue?: string }] }`. Consumed by Task 10 (`FormReview`) and Task 11 (E2E test).
- Modifies: `resolveMapping(mappingConfig, caseContext)` — when a field entry has a `matchValue` property, the resolved value is now `boolean` (`profileValue === matchValue`) instead of the raw profile value. Entries without `matchValue` behave exactly as before (backward compatible with Task 3's existing tests).

**Why the engine needs a small extension first:** `PROFILE_SCHEMA`'s `gender` field is a single `select` (`'Male'` / `'Female'`), but the real I-130 PDF represents gender as **two independent checkboxes** (`...Pt2Line9_Male[0]`, `...Pt2Line9_Female[0]`) — there is no single field to write a string into. This is a general pattern (radio-button-like choices implemented as parallel checkboxes) that will recur on every USCIS form, not just I-130, so it's worth fixing in the shared engine now rather than special-casing it in mapping JSON.

- [ ] **Step 1: Extend `resolveMapping` with `matchValue`, TDD**

Add this test to `src/features/forms/engine/resolveMapping.test.js` (inside the existing `describe` block, alongside the two from Task 3):
```js
  it('resolves a matchValue entry to a boolean comparing against the profile value', () => {
    const mappingConfig = {
      fields: [
        { pdfField: 'Pt2Line9_Male', source: { role: 'petitioner', path: 'biographic.gender' }, matchValue: 'Male' },
        { pdfField: 'Pt2Line9_Female', source: { role: 'petitioner', path: 'biographic.gender' }, matchValue: 'Female' },
      ],
    };
    const caseContext = { peopleByRole: { petitioner: { biographic: { gender: 'Female' } } } };

    expect(resolveMapping(mappingConfig, caseContext)).toEqual({
      Pt2Line9_Male: false,
      Pt2Line9_Female: true,
    });
  });
```

Run: `npx vitest run src/features/forms/engine/resolveMapping.test.js` — expect FAIL (new test doesn't match current behavior: currently resolves to `''`/the raw value, not a boolean).

Update `resolveMapping.js`:
```js
import { getPath } from '../../../lib/pathUtils';

export function resolveMapping(mappingConfig, caseContext) {
  const values = {};
  for (const entry of mappingConfig.fields) {
    const person = caseContext.peopleByRole[entry.source.role];
    const rawValue = person ? getPath(person, entry.source.path) : undefined;

    if ('matchValue' in entry) {
      values[entry.pdfField] = rawValue === entry.matchValue;
    } else {
      values[entry.pdfField] = rawValue ?? '';
    }
  }
  return values;
}
```

Run: `npx vitest run src/features/forms/engine/resolveMapping.test.js` — expect PASS (3 tests, the 2 original plus this one). Then run the full suite once to confirm no regression in `fillPdf.test.js` or anywhere else that consumes `resolveMapping`.

Commit this engine change on its own before moving to Step 2:
```bash
git add src/features/forms/engine/resolveMapping.js src/features/forms/engine/resolveMapping.test.js
git commit -m "feat: resolveMapping supports matchValue for checkbox-group fields"
```

- [ ] **Step 2: Author the mapping using the Task 2 field report**

Open `assets/forms/i-130-fields-report.txt` next to the actual I-130 PDF. The field names are self-descriptive (`PtXLineY_Description`) and confirmed against the real report: **Part 2 (`Pt2Line*`) is "Information About You" — the petitioner** — and **Part 4 (`Pt4Line*`) is "Information About Beneficiary."** Petitioner's current legal name is `Pt2Line4a_FamilyName[0]`/`Pt2Line4b_GivenName[0]`/`Pt2Line4c_MiddleName[0]`; beneficiary's is `Pt4Line4a_FamilyName[0]`/`Pt4Line4b_GivenName[0]` (note: the report has a typo in the PDF itself, `P4Line5a_FamilyName` instead of `Pt4Line5a_FamilyName`, for beneficiary's "other names used" — not needed for this mapping, just don't be alarmed by it when scanning the report). The report contains many repeated/secondary occurrences of name and address fields (other names used, interpreter, preparer, additional-information continuation sheets) — **only map the primary "current legal name"/"current address" occurrence for each role**; mapping every repeated occurrence is out of scope (YAGNI) for this plan.

For every field in `PROFILE_SCHEMA` (Task 8) that has a corresponding box for the **petitioner** role and for the **beneficiary** role, add one entry using the exact field name string from the report (case-sensitive, copy exactly — do not retype from memory). Use the new `matchValue` capability for `biographic.gender` (two entries per role, one per checkbox — search the report for `Pt2Line9_Male`/`Pt2Line9_Female` for petitioner and the equivalent `Pt4Line*` gender checkboxes for beneficiary, confirming the exact field names from the report rather than assuming the line number). Skip fields that don't have a corresponding entry in `PROFILE_SCHEMA` (e.g. the mailing address's Apt/Ste/Flr *type* checkboxes have no equivalent in our schema, which only has a single free-text `unit` field — map `unit` to the `...AptSteFlrNumber...` text field only, and leave the type-selector checkboxes unmapped).

Create `src/features/forms/mappings/i130-<edition>.json` (replace `<edition>` throughout, including the filename):
```json
{
  "formType": "I-130",
  "edition": "<edition>",
  "pdfAsset": "assets/forms/i-130.pdf",
  "fields": [
    { "pdfField": "<field name from report for petitioner family name>", "source": { "role": "petitioner", "path": "biographic.familyName" } },
    { "pdfField": "<field name from report for petitioner given name>", "source": { "role": "petitioner", "path": "biographic.givenName" } },
    { "pdfField": "<field name from report for petitioner gender-male checkbox>", "source": { "role": "petitioner", "path": "biographic.gender" }, "matchValue": "Male" },
    { "pdfField": "<field name from report for petitioner gender-female checkbox>", "source": { "role": "petitioner", "path": "biographic.gender" }, "matchValue": "Female" },
    { "pdfField": "<field name from report for beneficiary family name>", "source": { "role": "beneficiary", "path": "biographic.familyName" } },
    { "pdfField": "<field name from report for beneficiary given name>", "source": { "role": "beneficiary", "path": "biographic.givenName" } }
  ]
}
```

Continue adding entries for every matching field discovered in the report (date of birth, place of birth, mailing address, etc.) for both roles — the six above are the minimum to make Task 11's test meaningful; add as many as the report supports.

- [ ] **Step 3: Write the sanity test**

`src/features/forms/mappings/i130-mapping.test.js`:
```js
import mappingConfig from './i130-<edition>.json';

describe('I-130 mapping config', () => {
  it('has at least one field mapped for both petitioner and beneficiary roles', () => {
    const roles = new Set(mappingConfig.fields.map((f) => f.source.role));
    expect(roles.has('petitioner')).toBe(true);
    expect(roles.has('beneficiary')).toBe(true);
  });

  it('has no duplicate pdfField entries', () => {
    const pdfFields = mappingConfig.fields.map((f) => f.pdfField);
    expect(new Set(pdfFields).size).toBe(pdfFields.length);
  });
});
```

(Replace `<edition>` in the import path to match the actual filename from Step 2.)

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/features/forms/mappings/i130-mapping.test.js`
Expected: PASS (2 tests). If it fails, the mapping file is missing required roles or has a copy-paste duplicate — fix the JSON, not the test.

- [ ] **Step 5: Commit**

```bash
git add src/features/forms/mappings
git commit -m "feat: I-130 field mapping config"
```

---

### Task 10: FormReview + Generate UI

**Files:**
- Create: `src/features/forms/FormReview.jsx`
- Test: `src/features/forms/FormReview.test.jsx`
- Modify: `src/features/cases/CaseDetail.jsx`

**Interfaces:**
- Consumes: `resolveMapping`, `fillPdf` (Task 3), the I-130 mapping config (Task 9), `usePeopleForCase` shape (Task 7).
- Produces: `<FormReview caseId={caseId} people={people} mappingConfig={mappingConfig} />` — resolves values, lets the user override per-generation, and on "Generate" fetches the blank PDF asset, fills it, triggers a browser download, and inserts a row into `generated_forms`.

- [ ] **Step 1: Write the failing test**

`src/features/forms/FormReview.test.jsx`:
```jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { supabase } from '../../lib/supabaseClient';
import FormReview from './FormReview';

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    from: vi.fn(() => ({ insert: vi.fn().mockResolvedValue({ error: null }) })),
  },
}));

vi.mock('./engine/fillPdf', () => ({
  fillPdf: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
}));

global.fetch = vi.fn().mockResolvedValue({
  arrayBuffer: () => Promise.resolve(new Uint8Array([9, 9, 9]).buffer),
});
global.URL.createObjectURL = vi.fn().mockReturnValue('blob:mock');
global.URL.revokeObjectURL = vi.fn();

const mappingConfig = {
  formType: 'I-130',
  edition: '2025-03',
  pdfAsset: '/assets/forms/i-130.pdf',
  fields: [{ pdfField: 'PetitionerFamilyName', source: { role: 'petitioner', path: 'biographic.familyName' } }],
};

const people = [{ id: 'p1', role: 'petitioner', display_name: 'Ana Gomez', profile: { biographic: { familyName: 'Gomez' } } }];

describe('FormReview', () => {
  it('shows resolved field values and generates on click', async () => {
    render(<FormReview caseId="case-1" people={people} mappingConfig={mappingConfig} />);

    expect(screen.getByText('Gomez')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => expect(supabase.from).toHaveBeenCalledWith('generated_forms'));
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/features/forms/FormReview.test.jsx`
Expected: FAIL (`FormReview.jsx` does not exist)

- [ ] **Step 3: Implement `FormReview.jsx`**

```jsx
import { useMemo, useState } from 'react';
import { resolveMapping } from './engine/resolveMapping';
import { fillPdf } from './engine/fillPdf';
import { supabase } from '../../lib/supabaseClient';

export default function FormReview({ caseId, people, mappingConfig }) {
  const peopleByRole = useMemo(() => {
    const map = {};
    for (const person of people) {
      map[person.role] = person.profile;
    }
    return map;
  }, [people]);

  const resolvedValues = useMemo(
    () => resolveMapping(mappingConfig, { peopleByRole }),
    [mappingConfig, peopleByRole]
  );

  const [overrides, setOverrides] = useState({});
  const mergedValues = { ...resolvedValues, ...overrides };

  async function handleGenerate() {
    const response = await fetch(mappingConfig.pdfAsset);
    const blankBytes = new Uint8Array(await response.arrayBuffer());
    const filledBytes = await fillPdf(blankBytes, mergedValues);

    const blob = new Blob([filledBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${mappingConfig.formType}.pdf`;
    link.click();
    URL.revokeObjectURL(url);

    await supabase.from('generated_forms').insert({
      case_id: caseId,
      form_type: mappingConfig.formType,
      mapping_version: mappingConfig.edition,
    });
  }

  return (
    <div>
      <table>
        <tbody>
          {mappingConfig.fields.map((field) => (
            <tr key={field.pdfField}>
              <td>{field.pdfField}</td>
              <td>
                <input
                  value={mergedValues[field.pdfField] ?? ''}
                  onChange={(e) => setOverrides((prev) => ({ ...prev, [field.pdfField]: e.target.value }))}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={handleGenerate}>
        Generate {mappingConfig.formType}
      </button>
    </div>
  );
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/features/forms/FormReview.test.jsx`
Expected: PASS (1 test)

**Correction (added after Task 10's review): `matchValue` fields must render as real checkboxes, not text inputs.** `resolveMapping` returns a real `boolean` for any field with `matchValue` (Task 9's gender fields, and any future checkbox-pair field). The reference code above renders every field — booleans included — through a plain `<input value={...}>`, which the DOM coerces to the literal text `"true"`/`"false"`. If a user edits that text (e.g. types `"false"` intending to un-check it), `onChange` stores the **string** `"false"` as the override. `fillPdf.js`'s checkbox branch (`if (value) field.check(); else field.uncheck();`) treats any non-empty string as truthy — so typing `"false"` actually **checks** the box, the opposite of the user's intent, with no error. This is a silent data-correctness defect on a real federal immigration form and must be closed before this component is considered done, not deferred.

**Fix: render `matchValue` fields as an actual `<input type="checkbox">`,** so the override can only ever be a real boolean (`e.target.checked`), never a string. Add a test proving the override path actually reaches `fillPdf` correctly for both a plain text field and a checkbox field (the original test never exercised the override path at all, which is why this bug shipped unnoticed).

Add to `FormReview.test.jsx` (extend the existing `mappingConfig`/`people` fixtures and add a new test, keeping the original test intact):
```jsx
const mappingConfigWithCheckbox = {
  formType: 'I-130',
  edition: '2025-03',
  pdfAsset: '/assets/forms/i-130.pdf',
  fields: [
    { pdfField: 'PetitionerFamilyName', source: { role: 'petitioner', path: 'biographic.familyName' } },
    { pdfField: 'PetitionerIsMale', source: { role: 'petitioner', path: 'biographic.gender' }, matchValue: 'Male' },
  ],
};

const peopleWithGender = [
  { id: 'p1', role: 'petitioner', display_name: 'Ana Gomez', profile: { biographic: { familyName: 'Gomez', gender: 'Female' } } },
];

// (add inside the existing describe('FormReview', ...) block)
it('renders a matchValue field as a checkbox and passes the overridden boolean to fillPdf', async () => {
  const { fillPdf } = await import('./engine/fillPdf');
  fillPdf.mockClear();

  render(<FormReview caseId="case-1" people={peopleWithGender} mappingConfig={mappingConfigWithCheckbox} />);

  const checkbox = screen.getByRole('checkbox');
  expect(checkbox.checked).toBe(false); // resolved: gender is 'Female', matchValue is 'Male'

  fireEvent.click(checkbox); // user overrides to checked/true
  expect(checkbox.checked).toBe(true);

  fireEvent.click(screen.getByRole('button', { name: /generate/i }));

  await waitFor(() => expect(fillPdf).toHaveBeenCalled());
  const [, valuesPassedToFillPdf] = fillPdf.mock.calls[0];
  expect(valuesPassedToFillPdf.PetitionerIsMale).toBe(true); // real boolean, not the string "true"
});
```

Update `FormReview.jsx`'s render to branch on whether the field has `matchValue`:
```jsx
      <table>
        <tbody>
          {mappingConfig.fields.map((field) => (
            <tr key={field.pdfField}>
              <td>{field.pdfField}</td>
              <td>
                {'matchValue' in field ? (
                  <input
                    type="checkbox"
                    checked={Boolean(mergedValues[field.pdfField])}
                    onChange={(e) => setOverrides((prev) => ({ ...prev, [field.pdfField]: e.target.checked }))}
                  />
                ) : (
                  <input
                    value={mergedValues[field.pdfField] ?? ''}
                    onChange={(e) => setOverrides((prev) => ({ ...prev, [field.pdfField]: e.target.value }))}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
```
(Only the `<table>`/`<tbody>` block changes — the rest of `FormReview.jsx`, including `handleGenerate`, stays as originally written.)

Run: `npx vitest run src/features/forms/FormReview.test.jsx` — expect PASS (2 tests). Run the full suite once to confirm no regressions, then commit this fix as part of Task 10 (fold into the same commit if not yet committed, or as a `fix:` commit if Task 10 was already committed before this correction was written).

- [ ] **Step 5: Wire `FormReview` into `CaseDetail.jsx`**

```jsx
import { useParams } from 'react-router-dom';
import PersonList from '../people/PersonList';
import FormReview from '../forms/FormReview';
import { usePeopleForCase } from '../people/usePeopleForCase';
import mappingConfig from '../forms/mappings/i130-<edition>.json';

export default function CaseDetail() {
  const { caseId } = useParams();
  const { people } = usePeopleForCase(caseId);

  return (
    <div data-testid="case-detail" data-case-id={caseId}>
      <PersonList caseId={caseId} />
      <FormReview caseId={caseId} people={people} mappingConfig={mappingConfig} />
    </div>
  );
}
```

(Replace `<edition>` with the actual filename from Task 9.)

- [ ] **Step 6: Commit**

```bash
git add src/features/forms/FormReview.jsx src/features/forms/FormReview.test.jsx src/features/cases/CaseDetail.jsx
git commit -m "feat: form review + generate UI wired into case detail"
```

---

### Task 11: End-to-end integration test

**Files:**
- Create: `src/features/forms/i130-e2e.test.js`

**Interfaces:**
- Consumes: `resolveMapping`, `fillPdf` (Task 3), the real `assets/forms/i-130.pdf` (Task 2), the I-130 mapping config (Task 9). No new exports — this is a proof test that the full chain works against the real government PDF, not just synthetic fixtures.

- [ ] **Step 1: Write the test**

**Correction (added before dispatch): the original loop below called `field.getText()` on every mapped field, but the real I-130 mapping includes `matchValue` (checkbox) fields as well as text fields — `PDFCheckBox` has no `getText()` method, so this would throw. The version below branches on whether the mapping entry has `matchValue` and asserts checkbox state via `isChecked()` instead, and no longer skips falsy-but-meaningful values (a resolved `false` for an unchecked box is a real, assertable value, not "nothing to check").**

`src/features/forms/i130-e2e.test.js`:
```js
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import mappingConfig from './mappings/i130-2024-04.json';
import { resolveMapping } from './engine/resolveMapping';
import { fillPdf } from './engine/fillPdf';

describe('I-130 end-to-end generation', () => {
  it('produces a filled PDF whose field values match the resolved case data', async () => {
    const caseContext = {
      peopleByRole: {
        petitioner: {
          biographic: {
            familyName: 'Gomez',
            givenName: 'Ana',
            dateOfBirth: '1985-04-02',
            cityOfBirth: 'Bogota',
            countryOfBirth: 'Colombia',
            gender: 'Female',
          },
          mailingAddress: { street: '123 Main St', city: 'Miami', state: 'FL', zip: '33101', country: 'United States' },
        },
        beneficiary: {
          biographic: {
            familyName: 'Lopez',
            givenName: 'Carlos',
            dateOfBirth: '1990-11-15',
            cityOfBirth: 'Medellin',
            countryOfBirth: 'Colombia',
            gender: 'Male',
          },
          mailingAddress: { street: '456 Oak Ave', city: 'Miami', state: 'FL', zip: '33102', country: 'United States' },
        },
      },
    };

    const values = resolveMapping(mappingConfig, caseContext);
    const blankPdfBytes = readFileSync(new URL('../../../assets/forms/i-130.pdf', import.meta.url));
    const filledBytes = await fillPdf(blankPdfBytes, values);

    const filledDoc = await PDFDocument.load(filledBytes);
    const form = filledDoc.getForm();

    for (const entry of mappingConfig.fields) {
      const expected = values[entry.pdfField];
      const field = form.getField(entry.pdfField);

      if ('matchValue' in entry) {
        expect(field.isChecked()).toBe(expected);
      } else if (expected) {
        // Empty strings are legitimately unassertable (no value to compare against
        // a rendered field), but a real resolved value must round-trip exactly.
        expect(field.getText()).toBe(expected);
      }
    }
  });
});
```

- [ ] **Step 2: Run to verify it passes**

Run: `npx vitest run src/features/forms/i130-e2e.test.js`
Expected: PASS. If a field assertion fails, the mapping JSON has the wrong field name for that entry — re-check it against `assets/forms/i-130-fields-report.txt`, not the test.

- [ ] **Step 3: Run the full test suite**

Run: `npx vitest run`
Expected: all tests pass (Tasks 1, 3, 4*, 5-11 — *Task 4's RLS test requires `supabase start` running and its env vars set, see Task 4 Step 5).

- [ ] **Step 4: Commit**

```bash
git add src/features/forms/i130-e2e.test.js
git commit -m "test: end-to-end I-130 generation against the real USCIS PDF"
```

---

## Self-Review Notes

**Spec coverage:** architecture (Task 1, 5), case/people/roles data model (Task 4, 6, 7), profile sections (Task 8), PDF-fill engine + versioned mapping (Task 3, 9), review-before-generate + per-form overrides (Task 10), generated_forms logging (Task 10), AcroForm/XFA verification spike (Task 2), RLS security (Task 4), I-693/eligibility/e-filing/document-upload exclusions — correctly out of scope for this plan (no task builds them). All spec sections have a corresponding task.

**Placeholder scan:** the only bracketed placeholders remaining are `<edition>` in filenames/imports (Tasks 9, 10, 11) and field-name placeholders inside the Task 9 mapping JSON template — both are intentional, since the real values are discovered by executing Task 2's spike and Task 9's manual field-matching, not knowable in advance. Every other step has complete, runnable code.

**Type consistency:** `resolveMapping(mappingConfig, caseContext)` and `fillPdf(pdfBytes, fieldValues)` signatures match across Tasks 3, 10, and 11. `usePeopleForCase` return shape (`{ id, display_name, role, profile }`) matches how Tasks 8 and 10 consume `people`. `PROFILE_SCHEMA` field `key` format (`section.fieldName`) matches the `path` values used in Task 9's mapping `source.path`.

---

### Task 12: Final-review fixes (asset serving, date formatting, generate error handling)

**Context:** the final whole-branch review (after all 11 tasks passed their own task-scoped reviews) found that every task-level test either mocked `fetch` or bypassed it via `readFileSync`, so nothing had actually exercised the real browser `fetch` path — and it's broken. Two Critical/Important findings from that review are fixed here.

**Files:**
- Move: `assets/forms/i-130.pdf` → `public/forms/i-130.pdf`, `assets/forms/i-130-fields-report.txt` → `public/forms/i-130-fields-report.txt` (git mv, preserve history)
- Modify: `src/features/forms/mappings/i130-2024-04.json`, `src/features/forms/mappings/i130-mapping.test.js` (path only, if needed), `src/features/forms/i130-e2e.test.js` (path only), `src/features/forms/engine/resolveMapping.js`, `resolveMapping.test.js`, `src/features/forms/FormReview.jsx`, `FormReview.test.jsx`

**Interfaces:**
- Modifies mapping config shape: adds `pdfUrl` (the browser-fetchable absolute path, e.g. `/forms/i-130.pdf`) alongside the existing `pdfAsset` (stays a repo-root-relative filesystem path for scripts/tests, now pointing at `public/forms/i-130.pdf`). `FormReview.jsx` fetches `mappingConfig.pdfUrl`, not `pdfAsset`.
- Modifies `resolveMapping`: a mapping entry may now also carry `format: "date"`, which converts an ISO `YYYY-MM-DD` profile value to `MM/DD/YYYY` before it's written to the PDF (USCIS forms print dates in `mm/dd/yyyy`, and the profile's HTML `<input type="date">` always yields ISO).

#### Fix 1: Serve the PDF asset correctly (Critical)

**Problem:** `FormReview.jsx` does `fetch(mappingConfig.pdfAsset)` where `pdfAsset` is the repo-root-relative fs path `"assets/forms/i-130.pdf"`. There is no `public/` directory in this project, and Vite only serves `public/` (at dev and build time) or files pulled into the module graph via `import` — a bare `assets/` folder at the repo root is served by neither. The path also has no leading slash, so even if it were served, it would resolve relative to the current route (e.g. `/cases/assets/forms/i-130.pdf` from `/cases/:caseId`), not the site root. In the real running app, clicking "Generate" fetches an HTML 404 page and `fillPdf` fails trying to parse it as a PDF — this was never caught because every test either mocks `fetch` entirely or reads the file from disk directly, bypassing HTTP altogether.

- [ ] **Step 1: Move the asset into `public/`**

```bash
mkdir -p public/forms
git mv assets/forms/i-130.pdf public/forms/i-130.pdf
git mv assets/forms/i-130-fields-report.txt public/forms/i-130-fields-report.txt
```

(Leave `assets/forms/i-485.pdf`, `i-765.pdf`, `i-864.pdf` where they are — those are for future fast-follow form plans and untouched by this fix. If `assets/forms/` ends up empty of tracked files, that's fine; it still holds those three untracked personal-archive PDFs.)

- [ ] **Step 2: Update the mapping config**

In `src/features/forms/mappings/i130-2024-04.json`, change:
```json
  "pdfAsset": "assets/forms/i-130.pdf",
```
to:
```json
  "pdfAsset": "public/forms/i-130.pdf",
  "pdfUrl": "/forms/i-130.pdf",
```

- [ ] **Step 3: Update `FormReview.jsx` to fetch `pdfUrl`**

Change the one line in `handleGenerate`:
```js
    const response = await fetch(mappingConfig.pdfUrl);
```
(was `fetch(mappingConfig.pdfAsset)`).

- [ ] **Step 4: Update `FormReview.test.jsx`'s fixture**

Add `pdfUrl: '/forms/i-130.pdf'` alongside the existing `pdfAsset` field in both `mappingConfig` fixtures in the test file (the mock `global.fetch` doesn't care about the exact value, but the fixture should reflect the real shape so the test doesn't silently drift from reality).

- [ ] **Step 5: Update `i130-e2e.test.js`'s file read**

Change:
```js
    const blankPdfBytes = readFileSync(new URL('../../../assets/forms/i-130.pdf', import.meta.url));
```
to:
```js
    const blankPdfBytes = readFileSync(new URL('../../../public/forms/i-130.pdf', import.meta.url));
```

- [ ] **Step 6: Check `i130-mapping.test.js` needs no change**

Its `pdfPath = path.join(repoRoot, mappingConfig.pdfAsset)` logic works unchanged since `pdfAsset` is still a repo-root-relative fs path — it now just resolves to `public/forms/i-130.pdf` instead of `assets/forms/i-130.pdf`. Run it to confirm: `npx vitest run src/features/forms/mappings/i130-mapping.test.js` — expect PASS (3 tests), no code change needed here.

- [ ] **Step 7: Verify the real fetch path works — not just that tests pass**

This is the step the original tasks skipped. Start the dev server (`npm run dev`) and, in an actual browser (or the project's browser-preview tooling), navigate to a case, click "Generate I-130", and confirm a real filled PDF downloads — not an HTML error. This closes the gap the final review found: passing tests alone didn't prove this path worked.

#### Fix 2: Format dates as `MM/DD/YYYY` before writing them to the PDF (Important)

**Problem:** `ProfileEditor`'s `dateOfBirth` field is an HTML `<input type="date">`, which always yields ISO `YYYY-MM-DD`. That raw string is currently transcribed verbatim into the PDF's date fields, which print as `mm/dd/yyyy` on the real I-130. `1985-04-02` would print into a box formatted for `mm/dd/yyyy`, which is non-conforming on a real federal filing. The e2e test only asserted the value round-trips unchanged, so it passed without validating the *format* was actually correct for the destination field.

- [ ] **Step 1: Write the failing test**

Add to `src/features/forms/engine/resolveMapping.test.js` (inside the existing `describe` block):
```js
  it('formats an ISO date (YYYY-MM-DD) to MM/DD/YYYY when the entry has format: "date"', () => {
    const mappingConfig = {
      fields: [{ pdfField: 'Pt2Line8_DateofBirth', source: { role: 'petitioner', path: 'biographic.dateOfBirth' }, format: 'date' }],
    };
    const caseContext = { peopleByRole: { petitioner: { biographic: { dateOfBirth: '1985-04-02' } } } };

    expect(resolveMapping(mappingConfig, caseContext)).toEqual({
      Pt2Line8_DateofBirth: '04/02/1985',
    });
  });
```

Run: `npx vitest run src/features/forms/engine/resolveMapping.test.js` — expect FAIL (no `format` handling exists yet).

- [ ] **Step 2: Implement the format handling in `resolveMapping.js`**

```js
import { getPath } from '../../../lib/pathUtils';

export function resolveMapping(mappingConfig, caseContext) {
  const values = {};
  for (const entry of mappingConfig.fields) {
    const person = caseContext.peopleByRole[entry.source.role];
    const rawValue = person ? getPath(person, entry.source.path) : undefined;

    if ('matchValue' in entry) {
      values[entry.pdfField] = rawValue === entry.matchValue;
    } else {
      values[entry.pdfField] = applyFormat(rawValue, entry.format) ?? '';
    }
  }
  return values;
}

function applyFormat(rawValue, format) {
  if (format === 'date' && typeof rawValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawValue)) {
    const [year, month, day] = rawValue.split('-');
    return `${month}/${day}/${year}`;
  }
  return rawValue;
}
```

Run again — expect PASS (all `resolveMapping.test.js` tests, including the two pre-existing ones and this new one). Run the full suite once to confirm no regressions.

- [ ] **Step 3: Add `"format": "date"` to every `dateOfBirth` entry in the real mapping**

In `src/features/forms/mappings/i130-2024-04.json`, both the petitioner and beneficiary `biographic.dateOfBirth` entries need `"format": "date"` added:
```json
    { "pdfField": "form1[0].#subform[1].Pt2Line8_DateofBirth[0]", "source": { "role": "petitioner", "path": "biographic.dateOfBirth" }, "format": "date" },
```
```json
    { "pdfField": "form1[0].#subform[4].Pt4Line9_DateOfBirth[0]", "source": { "role": "beneficiary", "path": "biographic.dateOfBirth" }, "format": "date" },
```

- [ ] **Step 4: Update `i130-e2e.test.js`'s expected assertion**

The e2e test's assertion loop already does `expect(field.getText()).toBe(expected)` where `expected = values[entry.pdfField]` — since `values` now reflects the formatted date automatically (no hardcoded date string in the assertion itself), **no change to the assertion loop is needed**. Just re-run it: `npx vitest run src/features/forms/i130-e2e.test.js` — expect PASS, now actually asserting `04/02/1985`/`11/15/1990` (not the ISO strings) landed in the PDF's date fields. If you want extra confidence, log the resolved `values` for the two date fields once during a manual run and eyeball the format.

- [ ] **Step 5: Run the full suite and commit**

```bash
npx vitest run
git add public/forms src/features/forms/mappings/i130-2024-04.json src/features/forms/mappings/i130-mapping.test.js src/features/forms/i130-e2e.test.js src/features/forms/engine/resolveMapping.js src/features/forms/engine/resolveMapping.test.js src/features/forms/FormReview.jsx src/features/forms/FormReview.test.jsx
git commit -m "fix: serve PDF asset correctly and format dates as MM/DD/YYYY

Final whole-branch review found the real browser fetch path was broken
(no public/ dir, relative path) -- every test either mocked fetch or read
the file from disk directly, so nothing caught it. Moves the asset to
public/forms/, adds a pdfUrl field to the mapping config for the browser
fetch path (pdfAsset stays the fs path for scripts/tests). Also found ISO
dates (YYYY-MM-DD, from the HTML date input) were being written verbatim
into MM/DD/YYYY-formatted PDF date fields -- adds a format: \"date\" option
to resolveMapping and applies it to both dateOfBirth mapping entries."
```

#### Fix 3: Error handling and in-flight guard on Generate (Important)

**Problem:** `handleGenerate` has no try/catch and no loading/disabled state. Combined with Fix 1's bug, a failed fetch previously produced a silent, undebuggable failure — clicking Generate did nothing with no feedback. Even after Fix 1, a real network hiccup, a `fillPdf` error, or a Supabase insert failure should surface to the user rather than vanish as an unhandled promise rejection, and the button should not be clickable again mid-generation.

- [ ] **Step 1: Add loading/error state and guard the fetch response**

In `FormReview.jsx`, add state and wrap `handleGenerate`'s body:
```jsx
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');

  async function handleGenerate() {
    setGenerating(true);
    setGenerateError('');
    try {
      const response = await fetch(mappingConfig.pdfUrl);
      if (!response.ok) {
        throw new Error(`Could not load the blank PDF (status ${response.status})`);
      }
      const blankBytes = new Uint8Array(await response.arrayBuffer());
      const filledBytes = await fillPdf(blankBytes, mergedValues);

      const blob = new Blob([filledBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${mappingConfig.formType}.pdf`;
      link.click();
      URL.revokeObjectURL(url);

      await supabase.from('generated_forms').insert({
        case_id: caseId,
        form_type: mappingConfig.formType,
        mapping_version: mappingConfig.edition,
      });
    } catch (err) {
      setGenerateError(err.message);
    } finally {
      setGenerating(false);
    }
  }
```

- [ ] **Step 2: Disable the button while generating and show the error**

```jsx
      <button type="button" onClick={handleGenerate} disabled={generating}>
        {generating ? 'Generating…' : `Generate ${mappingConfig.formType}`}
      </button>
      {generateError && <p role="alert">{generateError}</p>}
```

- [ ] **Step 3: Add a test for the failure path**

Add to `FormReview.test.jsx`:
```jsx
  it('shows an error and re-enables the button if the PDF fetch fails', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404 });

    render(<FormReview caseId="case-1" people={people} mappingConfig={mappingConfig} />);
    fireEvent.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /generate/i })).not.toBeDisabled();
  });
```
(Reset `global.fetch` back to the success mock in a `beforeEach`/`afterEach` if this test runs alongside the existing ones and ordering matters — check the existing file's structure and adapt.)

- [ ] **Step 4: Run and commit**

```bash
npx vitest run src/features/forms/FormReview.test.jsx
npx vitest run
git add src/features/forms/FormReview.jsx src/features/forms/FormReview.test.jsx
git commit -m "fix: surface errors and prevent double-submit on Generate"
```

---
