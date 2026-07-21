# Mygr8 — Immigration Form Prefill Tool: Design

## Problem

Filling out immigration forms (I-130, I-485, I-765, I-131, I-864, I-693) involves re-entering the same biographic, contact, and immigration-history data across every form — often 50%+ of each form is data that's identical to what was just entered on the previous one. Mygr8 lets a user enter this data once per person, then generates correctly filled, official USCIS PDFs for whichever forms the case needs.

## Users

**v1: personal use**, but the data model and architecture are chosen so the product could extend to law firms managing multiple clients (multi-tenant, staff roles) without a rewrite. This mirrors the beachhead approach already validated with QwicKeys (legal vertical, same buyer profile).

## Scope boundaries (explicit, by design)

- **Pure data transcription only.** No eligibility guidance, "should I check this box" logic, or legal advice of any kind. This is a hard boundary, not a v1-only simplification — avoiding unauthorized-practice-of-law exposure matters even more once/if this reaches other clients or firms.
- **No e-filing or submission to USCIS.** Output is a filled, print/upload-ready PDF; the user still files it themselves through whatever channel USCIS requires.
- **No document upload/storage** (scanned passports, photos, etc.) in v1 — structured data fields only.
- **I-693 (medical exam)** is filled almost entirely by a civil surgeon. v1 only prefills the applicant's biographic section, not any medical content.

## v1 form set

I-130 (Petition for Alien Relative), I-485 (Adjustment of Status), I-765 (Work Authorization/EAD), I-131 (Advance Parole), I-864 (Affidavit of Support), I-693 (Medical Exam — biographic section only). This set matches a typical concurrently-filed family-based adjustment-of-status package.

## Architecture

- **Frontend:** Vite/React SPA.
- **Backend/data:** Supabase (Postgres + RLS) — same stack as QwicKeys, reusing known-working auth/RLS patterns. No custom backend server needed for v1, since PDF generation happens client-side.
- **Hosting:** static hosting (Netlify or Amplify; no strong reason to differ from QwicKeys, final choice can be made at implementation time).
- **PDF generation:** client-side, using `pdf-lib` in the browser. The blank official USCIS PDFs are stored as static assets; fields are filled directly in-browser from case data already loaded from Supabase, so no PII needs to transit a server function just to generate a PDF.
- **Auth:** Supabase auth. Personal account for v1; schema supports adding org/firm-scoped access later (see Data model).

This is a deliberate "client-side first, server-portable later" choice: field-mapping logic lives in a portable, versioned module separate from UI code, so moving PDF-fill into a Lambda handler later (e.g. for centralized audit logging or firm-managed mapping control) is a relocation, not a redesign.

## Data model

- **`cases`** — one row per immigration case (e.g. "Maria's AOS case"). Belongs to a user in v1; can later belong to a firm/org, mirroring QwicKeys' org-scoping pattern.
- **`people`** — one row per individual: name, DOB, place of birth, A-Number, passport #, addresses, immigration history, employment history, etc. A person can appear across multiple cases (e.g. a joint sponsor reused on a second case) without duplicating their data.
- **`case_people`** — join table linking a person to a case *with a role* (`petitioner`, `beneficiary`, `spouse`, `child`, `sponsor`, `joint_sponsor`). This is what lets the same person record feed different form fields depending on which form and role they're playing (e.g. the I-130 beneficiary is the I-485 applicant).
- **`generated_forms`** — log of which forms were generated for a case, when, and against which form-mapping version. Matters once USCIS updates a form edition — lets past generations stay reproducible and auditable.

Profile fields are structured columns/JSON on `people`, grouped into logical sections (biographic, contact, immigration history, employment) — these sections are the "answer once" categories that map onto what repeats across forms.

## User flow

1. Create a case.
2. Add people to the case, each with a role.
3. Fill in each person's profile sections (asked once per person, not once per form).
4. Pick which forms to generate for the case.
5. For each form, review a screen showing exactly what will populate each field (pulled from the right people/roles for that form). Per-form overrides are allowed without mutating the underlying profile.
6. Generate and download the filled PDF.

## Field-mapping maintenance

Each form gets its own versioned JSON config (e.g. `mappings/i130-2025-03.json`) mapping `profile path → PDF field name`, tied to a specific USCIS form edition. New USCIS editions get a new mapping file rather than mutating the old one; `generated_forms` records which version was used per generation.

**First implementation task for any given form is a verification spike:** open the real USCIS PDF with `pdf-lib` and confirm its fields are standard AcroForm fields (workable) rather than Adobe LiveCycle/XFA fields (which `pdf-lib` cannot fill). This must be confirmed per-form before building out that form's mapping — if a form turns out to be XFA, the fallback is drawing text at fixed coordinates instead of using named form fields.

## Security

- Supabase RLS scoped so a user (or later, a firm's staff) can only read/write their own cases/people — same pattern as QwicKeys' org-scoped RLS.
- No service-role key ever touches the client.
- Given this data is more sensitive than QwicKeys' (SSNs, A-Numbers, criminal/immigration history), column-level encryption for the most sensitive fields (SSN, A-Number) should be evaluated during implementation as a layer beyond RLS, not assumed unnecessary.

## Risks

- **XFA forms:** unverified until the per-form spike; could require a fallback rendering approach for some forms.
- **USCIS form churn:** editions change periodically; versioned mappings absorb this structurally, but each new edition is still manual mapping work.
- **I-693 scope:** must stay limited to the applicant biographic section — no attempt to model civil-surgeon content.

## Out of scope for this spec (future consideration, not v1)

- Firm/multi-tenant access (staff roles, client management across a firm) — the data model is designed to support this later, but v1 implementation does not build it.
- Server-side PDF generation / Lambda-based fill.
- Document upload/storage.
- Any eligibility or legal-logic features.
