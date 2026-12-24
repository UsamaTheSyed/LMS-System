# EduCore

A local school management and learning MVP for Pakistani schools. Node.js 24, Express, PostgreSQL on Render, local SQLite for demos, browser JavaScript and local fonts. The local server binds to 127.0.0.1. Render uses its assigned public port.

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
- **Learning Hub** supports notes, attachments up to 2 MB each, live links, assignments and quizzes. Put questions in order in the instructions. Enter one answer per line in the same order. Grading ignores capitalization.
- **Settings → School data export** downloads a JSON snapshot of the principal's data. Keep exports private. The local SQLite server checks hourly and creates a SQLite snapshot at the first run each day. To test recovery, stop the server, copy a dated snapshot as school.db in a fresh folder and set DATA_DIR to that folder. Preserve the original. Backups contain sensitive data including sessions.

## Checks

- `npm test` runs against a temporary database on port 31985. It checks role and school boundaries, attendance corrections, fee balances and reversals, locked marks, quiz answer isolation and backup integrity.
- Set `$env:UI=1` before running tests to exercise admissions, collections and report filters using installed Chrome.
- With the demo running, `node check.js` checks navigation, Excel download, report card printing, Urdu direction, narrow layout and demo logins.

## Render

Use Node 24, npm ci and npm start. The Render service requires DATABASE_URL (the pooled Neon PostgreSQL connection with TLS), OWNER_EMAIL and OWNER_HASH. Keep them only in private service settings. OWNER_HASH is the hex salt and Node scrypt digest separated by a colon. The owner is created only when the users table is empty. Updates never re-seed existing users or schools. Do not change the database URL to a different project or branch during a normal deploy.

The app creates missing tables on startup. Hosted deployments fail closed without PostgreSQL. The liveness route /healthz reports the configured backend. The readiness route /readyz performs a database query. Render redeploys can discard local files without losing school records, accounts or attachments stored in Postgres. Local demo records are separate and never uploaded automatically.

A redeploy is different from accidental deletion or losing the Neon project. Keep independent encrypted backups using pg_dump with a direct connection and test pg_restore against a separate empty database. The local SQLite snapshot job does not run on Render.

For the Postgres integration test set TEST_DATABASE_URL to a fresh, disposable database named educore_test at 127.0.0.1. Run node test-postgres.js. It starts two app instances in succession to check persistence, plus tests for concurrent payments, rollback and tenant boundaries. The test deliberately refuses remote URLs.

## Operations

- Platform owners have subscription entries, trial extensions, renewal reminders and account counts. Configure defaults under Platform. Use Manage to enter a tenant, and Return to platform to leave.
- Principal accounts can add roles, disable logins, reset passwords and restrict actions under Users → Access. Select a role from the profile menu. Changes invalidate previous sessions. Export restrictions hide UI actions. Anyone who can view data can still copy it.
- Create campuses and link classes to them. Analytics aggregates by campus. Campuses share the school tenant and staff. Separate schools have separate data.
- Academic years archives roll over the school. Export a copy first. Rollover keeps students, classes and financial records and clears the current academic records described in the confirmation dialog. Attachments are excluded from the year snapshot. Promote classes separately with holdbacks.
- Settings controls working days (Mon Tue Wed Thu Fri Sat), late arrival, dismissal, grade cutoffs, fee penalty defaults and report styles. Fee penalties apply only to new vouchers and stop when fully settled. Set custom tuition, percentage and fixed discounts and transport per student. Use Fee plans → Generate for a month or issue individual vouchers in advance. Advances are recorded separately. Use Advance as the payment method to consume available credit.
- Set up subject and period assignments in Timetable. Substitutes have class access. Class in-charges have all subjects. For period attendance, open the timetable row. Admin corrections take precedence over gate taps.
- Exams support subject weights, percentage thresholds, absences, leave and exemptions. Grades use school cutoffs. A linear four-point GPA is provided. Rankings are per section and exam based on marked subjects. Report layouts are unofficial styles, not certified board forms.
- Calendar holidays and working days feed payroll and leave balances. The annual allowance is a calendar-year pool. Payroll snapshots basic salary and deducts recorded absences and approved unpaid days using scheduled working days. Advances and allowances are editable on individual salary records.

## Card readers and mobile

Use Cards → Add to assign a UID. A replacement blocks the previous card. Under Readers register each terminal and copy its one-time key. For a commercial reader send POST /reader/{school}/{device} with Authorization Bearer followed by the key, Content-Type application/json and a JSON body such as {"uid":"04AABB12","at":1798160400000}. Use real Unix milliseconds or omit at for current server time. Last sync indicates recent activity, not a continuous heartbeat. Duplicate scans are suppressed for the configured window. Treat UIDs as attendance identifiers only.

USB keyboard readers can type into Gate attendance and press Enter. Web NFC requires a compatible browser and tags. Offline retries use local storage on a signed-in device and require reconnecting in the same session context. Use trusted devices. Protect them against local access and clear queues before leaving.

Use the responsive school website on phones and desktops.

## Disabled-by-default integrations

The following are adapter contracts for a trusted operator. Do not place provider secrets in the browser, in Git or in service URLs.

- Set MESSAGE_URL to an HTTPS relay and MESSAGE_TOKEN to its bearer token. Messages → Compose previews recipients by class or attendance, dues and exam status. Send posts {school,channel,messages:[{to,text}]} to the relay. Log status Accepted means the relay accepted the request. A provider delivery receipt is separate. Automated sending and carrier-specific template approval are not enabled.
- For online payments set GATEWAY_SECRET on the server and a trusted hosted HTTPS checkout URL in school settings. EduCore appends school, bill and amount to the checkout link. The payment adapter must independently verify the provider transaction, tenant and actual amount. Only that trusted adapter should POST /gateway/{school} with Authorization Bearer and the server secret plus JSON {bill,amount,reference,method}. Supported methods are JazzCash, Easypaisa, 1Bill and Bank. References are idempotent per school. A checkout link alone cannot mark a fee paid. These adapters require a provider account and a verified relay before use.

## Pilot limits

Render uses external PostgreSQL. Before handling real student records, complete external backups, restore drills, retention limits, additional security review, and multi-school load tests are complete. Some Urdu forms and reports still contain English. No native app, push delivery, full loan amortization, automatic subscription collection or certified payment provider integration is included.
