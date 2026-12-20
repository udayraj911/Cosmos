# COSMOS Legal Review Checklist

> **Important:** The Privacy Policy (`/privacy-policy`) and Terms & Conditions (`/terms-and-conditions`) implemented in COSMOS are **draft documents pending review by qualified legal counsel**. Do not mark compliance as complete until every item below is resolved.

## 1. Replace Bracketed Placeholders (`src/lib/legal.ts`)
- [ ] Replace `LEGAL_ENTITY_NAME` (`[LEGAL ENTITY NAME]`) with the legal operator/company name.
- [ ] Replace `LEGAL_CONTACT_EMAIL` (`[PRIVACY/LEGAL CONTACT EMAIL]`) with a monitored privacy/legal inbox.
- [ ] Replace `LEGAL_POSTAL_ADDRESS` (`[POSTAL ADDRESS]`) with the operator's valid postal address.
- [ ] Replace `LEGAL_EFFECTIVE_DATE` (`[EFFECTIVE DATE — PENDING LEGAL REVIEW]`) with the approved launch date.
- [ ] Replace `LEGAL_JURISDICTION` (`[GOVERNING JURISDICTION — PENDING LEGAL REVIEW]`) with approved governing law and venue.
- [ ] Increment `PRIVACY_POLICY_VERSION` and `TERMS_VERSION` when counsel approves the final wording.

## 2. Student, Child & Youth Privacy Review
COSMOS is an educational science platform and **does not currently include technical age-gating or verifiable parental consent flows**. Legal counsel must determine target audience and required controls across relevant jurisdictions:
- [ ] **United States — FTC COPPA (16 CFR Part 312):** Verify whether users under 13 are permitted or blocked. If allowed, implement Verifiable Parental Consent (or confirm strict School Official Exception conditions: educational use only, no behavioral advertising, no commercial AI model training).
- [ ] **European Union — GDPR Article 8:** Confirm the applicable digital age of consent (default 16; Member States may lower to 13) and implement parental authorization verification if minors below that threshold can register.
- [ ] **India — DPDP Act, 2023 (Section 9 & Section 2(k)):** Confirm handling of users under 18, verifiable parental/guardian consent, and restrictions on tracking/monitoring/targeted advertising (or check notified government exemptions for educational institutions).

## 3. Open Technical & Security Remediation Items
- [ ] **Legacy Demo Auth Form (`src/components/WelcomeScreen.tsx`):** The offline demo signup/signin tab still writes plaintext `{ email, password }` into browser `localStorage` (`cosmos_registered_users`, `cosmos_last_saved_credentials`). Decide whether to remove the legacy local password form completely or replace it with Firebase Email/Password authentication prior to public launch.
- [ ] **Consent Record Retention vs. Account Deletion:** Currently `DELETE /api/user/account` deletes `user_consents` alongside `users` in a single transaction. Confirm with counsel whether anonymized/hashed consent audit logs should instead be retained for a statutory period after deletion.
- [ ] **Re-authentication Before Account Deletion:** Verify graceful UX when Firebase Auth returns `auth/requires-recent-login` during `deleteCurrentFirebaseAccount()`, prompting the user to re-authenticate before retrying Firebase record deletion.
- [ ] **Automated Data Retention Schedule:** Define and implement concrete retention/deletion periods for inactive accounts, server logs, Upstash Redis logs, and Cloud SQL backups, then replace the bracketed placeholders in Privacy Policy Section 9.
- [ ] **Firebase App Check (`firebase-applet-config.json`):** `recaptchaSiteKey` is currently empty (monitoring mode). Configure a production reCAPTCHA Enterprise/v3 site key and enable enforcement when ready.
- [ ] **Rate-Limit Shared Store:** Confirm `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured in multi-instance production deployments.
- [ ] **Dependency Vulnerability Audit:** Review and resolve transitive high-severity findings previously flagged by `npm audit --omit=dev --audit-level=high`.

## 4. Legal & Regulatory Content Sign-Off
- [ ] Confirm lawful bases for processing under GDPR (Art. 6) and equivalent frameworks if operating internationally.
- [ ] Confirm Google Gemini API tier/terms (data processing addendum, zero-training / retention terms, and international data transfers).
- [ ] Confirm Google Firebase Auth & Cloud SQL regional hosting location and DPA terms.
- [ ] Review Terms & Conditions Section 8 (limitation of liability, indemnity, statutory consumer-right carve-outs).
- [ ] Verify accessibility and readability on real desktop, tablet, and mobile browsers (automated headless screenshots are unavailable in this build environment).
- [ ] Verify Scientific & Safety Disclaimer prominence and confirm compliance with NASA/NOAA/USGS/Open-Meteo attribution guidelines.
- [ ] Confirm policy update notification workflow when `PRIVACY_POLICY_VERSION` or `TERMS_VERSION` changes.
- [ ] Confirm whether unused legacy file `supabase/migrations/001_cosmos_rls.sql` should be removed from the repository to prevent confusion.
