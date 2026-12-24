# EduCore

A local school management and learning MVP for Pakistani schools. Node.js 24, Express, SQLite, plain browser JavaScript and local fonts. The server binds to 127.0.0.1. No hosted service is included.

## Start

From this folder with Node.js 24 installed, run `npm ci` once on a fresh copy, then `npm start`. Open http://127.0.0.1:3000. In PowerShell you can also run `node server.js`. Stop with Ctrl+C in the server terminal.

On first visit the demo opens as the principal of Greenfield School. Use **Sign out** to choose another demo role. All demo passwords are `EduDemo26`. Sample records persist in `data/demo`. Keep personal information out of this shared demo.

| Account | Try |
|---|---|
| admin@demo.pk | Admit a student, set up classes, approve leave, manage users and export reports |
| owner@demo.pk | Add a school and principal, edit subscription or open a support session |
| teacher@demo.pk | Take Class 1-A attendance, enter marks, post a lesson or check work |
| student@demo.pk | Open Learning Hub, submit an answer and see feedback |
| parent@demo.pk | View the linked child, fees, results and notices |
| accountant@demo.pk | Issue vouchers and record or reverse payments |
| staff@demo.pk | Check attendance and request leave |

## Separate private pilot

For an empty database, stop the demo first. Use the following in PowerShell with a unique owner email and password of 12 or more characters. These settings select `data/private`. Keep the same configuration on subsequent launches. The owner password initializes the empty database once.

```powershell
$env:OWNER_EMAIL = Read-Host "Owner email"
$env:OWNER_PASSWORD = Read-Host "Owner password" -MaskInput
node server.js
```

Use PowerShell 7 for MaskInput. Sign out of any previous session and sign in as owner. Add a school with a future expiry date and principal credentials. As principal, create teachers before classes, then students. In Users, link teachers to staff and students or parents to enrolled children. Class in-charge and timetable assignments determine teacher access. A student account links to one student. A parent can select multiple children.

## Workflows

- Select **Students → Import** for the Excel template. Supply an existing class name and unique admission number. Review the preview before confirming. Teacher imports need unique emails. Exam imports stage marks for review before saving.
- Select **Attendance** and a class. Use Daily for gate attendance or a subject for lesson attendance. Changes to saved statuses require a reason. Admin can edit beyond the configured lock interval.
- **Fee Management → New voucher** uses the class fee less the fixed student discount. Select a student or a class for a smaller batch. Payment methods are descriptive entries only. Use Payments to reverse a receipt. The dashboard collection metric counts payments received this month. The ring summarizes all vouchers.
- **Exams & Results** uses the selected class, exam and subject. Save marks before printing. The principal can lock a marks sheet. Report cards aggregate recorded marks by exam. Positions use visible exam records and appear in staff views. Use the browser print dialog to save PDF files.
- **Learning Hub** supports notes, attachments up to 2 MB each, live links, assignments and single-question quizzes with a case-insensitive answer. Use a separate lesson for each question.
- **Settings → School data export** downloads a JSON snapshot of the principal's data. Keep exports private. The server checks hourly and creates a SQLite snapshot at the first run each day. To test recovery, stop the server, copy a dated snapshot as school.db in a fresh folder and set DATA_DIR to that folder. Preserve the original. Backups contain sensitive data including sessions.

## Checks

- `npm test` runs against a temporary database on port 31985. It checks role and school boundaries, attendance corrections, fee balances and reversals, locked marks, quiz answer isolation and backup integrity.
- Set `$env:UI=1` before running tests to exercise admissions, collections and report filters using installed Chrome.
- With the demo running, `node check.js` checks navigation, Excel download, report card printing, Urdu direction, narrow layout and demo logins.

## Scope and remaining work

This is a local MVP. English and Urdu RTL are available, with some forms, reports and messages still in English. The manifest and service worker cache interface assets. Data operations require the running server.

- Platform and academics still need configurable permissions and multiple roles per account, account lifecycle and password reset, automated billing and renewal alerts, session archives and full year rollover.
- Attendance still needs device integration, offline synchronization, automatic late checks and period identifiers. The cutoff field is stored for future use. Teacher access operates at class level. Subject permissions need further refinement.
- Fees support manual collection. Advanced concessions, automatic penalties, advance credit, recurring billing, gateway payments and SMS or WhatsApp delivery remain open. The late fee field is stored only.
- Results still need GPA, configurable scales, weighting, special absence states, board templates and batch report cards. Payroll uses manual allowances, deductions and advances. Timetable conflicts are checked for identical start times. Leave balances and automatic deductions remain open.
- Excel imports cover student, staff and marks templates. Column mapping and other import types, native mobile apps, multi-campus operations and advanced analytics remain open.
- Before using live records, arrange HTTPS, review authorization and audit coverage, harden file handling, add data retention, off-site backup and restore procedures, and load-test with real school sizes. The current client loads role-visible records together. Large attachments and long histories increase transfer size. Demo credentials must never be exposed publicly.


## Render

Use Node 24, build with npm ci, start with npm start, and use /healthz for readiness. On Render the app requires OWNER_EMAIL and OWNER_HASH. The latter is a random 20-byte salt and a 64-byte Node scrypt password digest, both hex encoded and joined with a colon. Keep these in Render environment settings. The initial database contains only the owner account. Create the first school and its principal under Schools. Free hosting uses temporary local storage, including for snapshots. Use test records only.
