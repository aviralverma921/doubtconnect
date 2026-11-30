# Institution Directory Dataset Documentation

- **Source:** [VarthanV/Indian-Colleges-List](https://github.com/VarthanV/Indian-Colleges-List) (`colleges.json`), derived from the Government of India **All India Survey on Higher Education (AISHE)** directory (with official `U-xxxx` university IDs and `C-xxxx` college IDs).
- **Import Date:** `2026-11-30`
- **Scope & Limitations:** Contains 38,376 AISHE-indexed Indian affiliated colleges and 338 distinct universities across Indian states and districts. It does **not** claim to contain every school, standalone private university, or international institution worldwide; users whose institution is not listed can submit a suggestion (`verified = 0`), which remains separate from verified directory entries until approved by an admin.
- **Idempotency:** Run `node scripts/seed-institutions.js` to populate `colleges` without duplicating or overwriting existing records.
