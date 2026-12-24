const modules = {
  scanner: ["Gate attendance", "scan-line", "گیٹ حاضری"],
  cards: ["Cards", "id-card", "کارڈ"],
  devices: ["Readers", "radio", "ریڈر"],
  events: ["Calendar", "calendar-days", "تقویم"],
  campuses: ["Campuses", "building", "کیمپس"],
  archives: ["Academic years", "archive", "تعلیمی سال"],
  structures: ["Fee plans", "list", "فیس پلان"],
  credits: ["Advances", "coins", "پیشگی رقم"],
  templates: ["Templates", "file-text", "سانچے"],
  messages: ["Messages", "send", "پیغامات"],
  insights: ["Analytics", "chart-column", "تجزیہ"],
  platform: ["Platform", "settings", "پلیٹ فارم"],
  subscriptions: ["Billing", "receipt", "بلنگ"],
};
const moduleIcons = {};
for (let [k, [label, icon, urdu]] of Object.entries(modules)) {
  names[k] = label;
  moduleIcons[k] = icon;
  tr[label] = urdu;
}
Object.assign(tr, {
  "Scan card": "کارڈ اسکین کریں",
  "Card holder": "کارڈ ہولڈر",
  Block: "بند کریں",
  Position: "پوزیشن",
  "Fee head": "فیس کی مد",
  Annual: "سالانہ",
  Monthly: "ماہانہ",
  Quarterly: "سہ ماہی",
  Location: "مقام",
  Event: "تقریب",
  Holiday: "تعطیل",
  Advance: "پیشگی",
  Balance: "بقیہ",
  Remarks: "رائے",
  "Class cards": "جماعت کے کارڈ",
  Access: "اختیارات",
  "Working days": "کام کے دن",
  "Late fee": "جرمانہ",
  "Issue date": "جاری کرنے کی تاریخ",
  "Subject teacher": "مضمون کا استاد",
  "Subjects (comma separated)": "مضامین",
  "Monthly salary": "ماہانہ تنخواہ",
  "Transport fee": "ٹرانسپورٹ فیس",
  "School logo": "اسکول کا لوگو",
  "Default language": "زبان",
  "Close session": "سال ختم کریں",
  "Time in": "آمد",
  "Time out": "روانگی",
  Exam: "امتحان",
  Frequency: "مدت",
  Account: "کھاتہ",
  "Teacher workload": "تدریسی بوجھ",
  "Leave balance": "باقی چھٹیاں",
  "Overdue fees": "واجب الادا فیس",
  Send: "بھیجیں",
});
function profileHistory(p, student) {
  let uid = list("cards").find(
    (a) => a.person === p.id && a.status === "Active",
  )?.uid;
  let data = [
    {
      session: cfg().session,
      attendance: list("attendance"),
      marks: list("marks"),
    },
    ...list("archives"),
  ].filter((a) => !a.students || a.students.some((x) => x.id === p.id));
  let info = student
    ? table(
        ["Session", "Attendance", "Average"],
        data.map((a) => {
          let days = a.attendance
              .filter((x) => x.subject === "Daily" && x.entries[p.id])
              .map((x) => x.entries[p.id]),
            marks = a.marks.filter(
              (m) =>
                m.student === p.id && !["Leave", "Exempt"].includes(m.outcome),
            );
          return [
            esc(a.session),
            days.length ? N(rate(days)) + "%" : "—",
            marks.length
              ? N(sum(marks, (x) => (100 * x.score) / x.total) / marks.length) +
                "%"
              : "—",
          ];
        }),
      )
    : "<p>" + t("Leave balance") + " • " + N(p.balance || 0) + "</p>";
  let entries = list("attendance").filter(
    (a) => a.subject === (student ? "Daily" : "Staff") && a.entries[p.id],
  );
  let months = [...new Set(entries.map((a) => a.date.slice(0, 7)))].slice(
    0,
    12,
  );
  return (
    (uid ? "<p>UID • " + esc(uid) + "</p>" : "") +
    info +
    months
      .map((m) => {
        let pct = rate(
          entries
            .filter((a) => a.date.startsWith(m))
            .map((a) => a.entries[p.id]),
        );
        return (
          "<p>" +
          esc(m) +
          ' <progress max=100 value="' +
          pct +
          '"></progress> ' +
          N(pct) +
          "%</p>"
        );
      })
      .join("")
  );
}
const shiftDay = (date, n) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
const holder = (id) => nameOf(get("staff", id).id ? "staff" : "students", id);
const panel = (title, body, buttons = "") =>
  "<section class=card>" + heading(title, buttons) + body + "</section>";
function extraFields() {
  return {
    cards: {
      uid: "UID",
      person: [
        "Card holder",
        [
          ...pupils().map((x) => [x.id, x.name + " • " + x.admission]),
          ...pairs("staff"),
        ],
      ],
    },
    devices: {
      name: "Name",
      location: "Location",
      status: ["Status", ["Active", "Suspended"]],
    },
    events: {
      title: "Title",
      type: ["Type", ["Event", "Holiday", "Exam", "Meeting"]],
      date: ["Date", "date"],
      message: "Details?",
    },
    campuses: { name: "Name", address: "Address", phone: "Phone" },
    structures: {
      group: ["Class", classOpts()],
      head: "Fee head",
      amount: ["Amount", "number"],
      frequency: ["Frequency", ["Monthly", "Quarterly", "Annual"]],
      start: ["First month", "month"],
    },
    credits: {
      student: [
        "Student",
        pupils().map((p) => [p.id, p.name + " • " + p.admission]),
      ],
      amount: ["Amount", "number"],
      method: ["Method", ["Cash", "Bank", "JazzCash", "Easypaisa"]],
    },
    templates: {
      title: "Title",
      message: ["Message ({name}, {school})", "textarea"],
    },
    messages: {
      date: "Date",
      channel: "Channel",
      count: "Recipients",
      status: "Status",
    },
    subscriptions: {
      schoolId: ["School", pairs("schools")],
      date: ["Date", "date"],
      amount: ["Amount", "number"],
      reference: "Reference",
      status: ["Status", ["Paid", "Pending", "Overdue"]],
    },
    platform: {
      name: "Platform name",
      email: ["Support email", "email"],
      trial: ["Trial days", "number"],
      limit: ["Default student limit", "number"],
    },
  };
}
const queueKey = () =>
  ["pending", D.me.school, D.me.acting, D.me.id, D.me.role, cfg().session].join(
    ":",
  );
function pending() {
  return JSON.parse(localStorage.getItem(queueKey()) || "[]");
}
async function submit(body, replay = false) {
  let result;
  try {
    result = await api(body);
  } catch (e) {
    if (
      !replay &&
      e instanceof TypeError &&
      (body.action === "tap" || body.k === "attendance")
    ) {
      let q = pending();
      q.push({ ...body, scope: queueKey() });
      localStorage.setItem(queueKey(), JSON.stringify(q));
      modal.close();
      render();
      msg("Saved on this device for retry");
      return;
    }
    throw e;
  }
  if (result.login) {
    if (replay) throw Error("Sign in again to sync");
    D = result;
    modal.close();
    render();
    return;
  }
  if (result.reload) return location.reload();
  D = result;
  modal.close();
  render();
  if (D.onceKey) {
    let device = D.devices.find((d) => d.id === body.data.id) || D.devices[0];
    popup(
      "Reader key",
      "<p>Copy this once. Send the key in the Authorization header using Bearer.</p><code>" +
        esc(
          location.origin +
            "/reader/" +
            (D.me.acting || D.me.school) +
            "/" +
            device.id,
        ) +
        '</code><p><input readonly value="' +
        esc(D.onceKey) +
        '" onclick="this.select()"></p>',
    );
    delete D.onceKey;
  } else msg(D.scanResult?.status || t("Saved"));
}
let syncing = false;
async function sync() {
  if (syncing || !D.me || !navigator.onLine) return;
  syncing = true;
  try {
    let key = queueKey();
    while (D.me && queueKey() === key && pending().length) {
      let body = pending()[0];
      await submit(body, true);
      if (queueKey() !== key) break;
      localStorage.setItem(key, JSON.stringify(pending().slice(1)));
    }
    render();
  } finally {
    syncing = false;
  }
}
window.addEventListener("online", sync);
function rolePicker() {
  return D.me.available?.length > 1
    ? "<div class=bar>" +
        D.me.available
          .map((role) =>
            btn(
              role,
              "user",
              () => submit({ action: "role", data: { role } }),
              role === D.me.role ? "primary" : "",
            ),
          )
          .join("") +
        "</div>"
    : "";
}
function access(x) {
  let roles = [
    "Admin",
    "Accountant",
    "Teacher",
    "Staff",
    "Parent",
    "Student",
  ].filter((r) => r !== x.role);
  let check = (v, id) =>
    '<input type=checkbox id="' + id + '" ' + (v ? "checked" : "") + ">";
  let areas = [
    "students",
    "classes",
    "attendance",
    "marks",
    "fees",
    "payments",
    "lessons",
    "notes",
    "leaves",
    "timetable",
    "notices",
    "events",
    "exams",
    "staff",
    "reports",
    "submissions",
    "credits",
    "structures",
  ];
  let ops = ["view", "add", "edit", "export"];
  popup(
    "Access",
    "<p>" +
      esc(x.name) +
      " • " +
      esc(x.role) +
      "</p><div class=bar>" +
      roles
        .map((r) => "<span>" + check(x.roles?.includes(r), r) + r + "</span>")
        .join("") +
      "</div><p>Check actions to restrict for non-admin roles.</p>" +
      table(
        ["Module", ...ops],
        areas.map((k) => [
          t(names[k]),
          ...ops.map((op) => check(x.restrictions?.[k]?.includes(op), k + op)),
        ]),
      ) +
      "<p>" +
      check(x.disabled, "disabled") +
      ' Disable account</p><input type=password id=reset placeholder="New password (optional)"> ' +
      btn(
        "Save",
        "save",
        () =>
          submit({
            action: "access",
            data: {
              id: x.id,
              password: $("#reset").value,
              disabled: $("#disabled").checked,
              roles: roles.filter((r) => $("#" + r).checked),
              restrictions: Object.fromEntries(
                areas.map((k) => [
                  k,
                  ops.filter((op) => $("#" + k + op).checked),
                ]),
              ),
            },
          }),
        "primary",
      ),
  );
}
Object.assign(tr, {
  Inactive: "غیر فعال",
  Deactivate: "غیر فعال کریں",
  Reactivate: "بحال کریں",
  Delete: "حذف کریں",
  "Permanently delete": "مستقل حذف کریں",
});
function confirmStaffChange(x, operation) {
  const deleting = operation === "delete";
  const title = t(
    deleting
      ? "Permanently delete"
      : operation === "deactivate"
        ? "Deactivate"
        : "Reactivate",
  );
  const explanation = {
    delete: ur
      ? "یہ عمل واپس نہیں ہو سکتا۔ منسلک ریکارڈ کی صورت میں حذف نہیں ہوگا۔"
      : "This cannot be undone. Only staff without linked records can be permanently deleted.",
    deactivate: ur
      ? "لاگ ان، کارڈ حاضری اور خودکار تنخواہ بند ہو جائیں گے۔ سابقہ ریکارڈ اور جماعتیں برقرار رہیں گی۔"
      : "This removes them from active lists, new attendance and automatic payroll. Linked accounts will be signed out and blocked. History and existing class assignments stay in place.",
    reactivate: ur
      ? "عملے کا رکن فعال فہرست میں واپس آ جائے گا۔ الگ سے بند اکاؤنٹ بند رہے گا۔"
      : "Return this person to active staff, attendance and payroll. Separately disabled accounts will stay disabled.",
  };
  popup(
    title + " · " + x.name,
    "<p>" +
      esc(explanation[operation]) +
      "</p><div class=actions>" +
      btn("Cancel", "", () => modal.close()) +
      btn(
        title,
        deleting ? "trash-2" : "check",
        async (button) => {
          button.disabled = true;
          try {
            await submit({
              action: "staffChange",
              data: { id: x.id, name: x.name, operation },
            });
          } catch (error) {
            button.disabled = false;
            msg(error.message);
          }
        },
        deleting ? "staff-danger" : "primary",
      ) +
      "</div>",
  );
}
function rowButtons(k, x) {
  if (k === "staff" && admin())
    return (
      btn(
        x.inactive ? "Reactivate" : "Deactivate",
        x.inactive ? "user-check" : "user-minus",
        () => confirmStaffChange(x, x.inactive ? "reactivate" : "deactivate"),
      ) +
      btn(
        "Delete",
        "trash-2",
        () => confirmStaffChange(x, "delete"),
        "staff-delete",
      )
    );
  if (k === "users" && x.id !== D.me.id)
    return btn("Access", "shield", () => access(x));
  if (k === "schools")
    return btn("+14 days", "", () =>
      save(k, {
        ...x,
        status: "Trial",
        expiry: shiftDay(x.expiry > D.today ? x.expiry : D.today, 14),
      }),
    );
  if (k === "cards" && x.status === "Active")
    return btn("Block", "ban", () => save(k, { ...x, status: "Blocked" }));
  if (k === "devices")
    return btn("Rotate key", "key", () => {
      if (confirm("Invalidate the previous reader key?"))
        save(k, { ...x, rotate: true });
    });
  if (
    k === "timetable" &&
    x.subject !== "Break" &&
    (admin() || D.me.role === "Teacher")
  )
    return (
      btn("Attendance", "calendar-check", () => {
        group = x.group;
        page = "attendance";
        subject = x.subject + (x.period ? " • " + x.period : "");
        date = D.today;
        render();
      }) + removeAction(k, x)
    );
  return removeAction(k, x);
}
function removeAction(k, x) {
  return admin() &&
    [
      "events",
      "notices",
      "structures",
      "templates",
      "notes",
      "lessons",
      "exams",
      "timetable",
    ].includes(k)
    ? btn("", "trash-2", () => {
        if (confirm("Delete this record?"))
          submit({ action: "erase", k, data: { id: x.id } });
      })
    : "";
}
function extraButtons(k) {
  if (k === "cards") return btn("Import", "upload", () => importRows("cards"));
  if (k === "structures")
    return btn("Generate", "receipt", () =>
      form("Generate", { month: ["Month", "month"] }, {}, (x) => {
        let bills = list(k)
          .flatMap((plan) => {
            let diff =
              Date.parse(x.month + "-01") - Date.parse(plan.start + "-01");
            let gap =
              (+x.month.slice(0, 4) - +plan.start.slice(0, 4)) * 12 +
              +x.month.slice(-2) -
              +plan.start.slice(-2);
            if (
              diff < 0 ||
              gap % { Annual: 12, Quarterly: 3, Monthly: 1 }[plan.frequency]
            )
              return [];
            return pupils()
              .filter((p) => p.group === plan.group)
              .flatMap((p) =>
                makeBills(p, {
                  ...plan,
                  month: x.month,
                  due:
                    x.month +
                    "-" +
                    String(Math.min(28, cfg().due)).padStart(2, "0"),
                }),
              );
          })
          .filter(
            (b) =>
              !list("fees").some(
                (f) =>
                  b.head === f.head &&
                  b.month === f.month &&
                  b.student === f.student,
              ),
          );
        if (!bills.length) throw Error("No new vouchers due");
        return save("fees", bills);
      }),
    );
  if (k === "payroll")
    return btn("Monthly salary", "calculator", () =>
      form("Monthly salary", { month: ["Month", "month"] }, {}, ({ month }) => {
        let batch = activeStaff()
          .filter(
            (p) =>
              !list("payroll").some(
                (x) => x.month === month && x.person === p.id,
              ),
          )
          .map((p) => ({
            person: p.id,
            month,
            allowance: p.allowance || 0,
            deduction: 0,
            advance: 0,
            automatic: "Yes",
          }));
        if (!batch.length) throw Error("No new salaries");
        return save(k, batch);
      }),
    );
  if (k === "messages")
    return (
      btn("Compose", "send", compose, "primary") +
      badge(D.messaging ? "Connected" : "Setup required")
    );
  if (k === "timetable")
    return (
      select([["", "All teachers"], ...pairs("staff")], filter, (v) => {
        filter = v;
        render();
      }) + classSelect()
    );
  return "";
}
function compose() {
  let options = ["All", "Absent", "Late", "Overdue", "Results"];
  form(
    "Compose",
    {
      channel: ["Channel", ["WhatsApp", "SMS"]],
      audience: ["Recipients", options],
      group: ["Class", [["", "All classes"], ...classOpts()]],
      template: [
        "Template",
        [["", "Custom"], ...list("templates").map((x) => [x.id, x.title])],
      ],
      message: ["Custom message?", "textarea"],
    },
    {},
    (x) => {
      let ids = pupils()
        .filter(
          (p) =>
            p.phone &&
            (!x.group || p.group === x.group) &&
            (x.audience === "All" ||
              att()[p.id] === x.audience ||
              (x.audience === "Overdue" &&
                list("fees").some(
                  (f) => f.student === p.id && state(f) === "Overdue",
                )) ||
              (x.audience === "Results" &&
                list("marks").some((m) => m.student === p.id))),
        )
        .map((p) => p.id);
      let message = get("templates", x.template).message || x.message;
      if (!ids.length || !message) throw Error("Check recipients and message");
      popup(
        "Preview",
        "<p>" +
          esc(message) +
          "</p><p>" +
          ids.length +
          " recipients • " +
          esc(x.channel) +
          "</p>" +
          (D.messaging
            ? btn(
                "Send",
                "send",
                () =>
                  submit({
                    action: "send",
                    data: { ids, message, channel: x.channel },
                  }),
                "primary",
              )
            : "<p>Set MESSAGE_URL and MESSAGE_TOKEN on the server to enable sending.</p>"),
      );
    },
  );
}
function makeBills(p, x) {
  let tuition = x.head.toLowerCase() === "tuition",
    base =
      tuition && p.custom ? p.custom : x.amount || get("classes", p.group).fee;
  let discount = tuition
    ? Math.round((base * (p.percent || 0)) / 100) + (p.discount || 0)
    : 0;
  if (!(base > discount) || x.repeat > 36 || x.repeat < 1)
    throw Error("Check amount, discount and months");
  let rows = [];
  for (let i = 0; i < (x.repeat || 1); i++) {
    let d = new Date(x.month + "-01T00:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + i);
    let due = new Date(x.due + "T00:00:00Z"),
      n = due.getUTCDate();
    due.setUTCDate(1);
    due.setUTCMonth(due.getUTCMonth() + i);
    due.setUTCDate(
      Math.min(
        n,
        new Date(
          Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 0),
        ).getUTCDate(),
      ),
    );
    let bill = {
      student: p.id,
      month: d.toISOString().slice(0, 7),
      due: due.toISOString().slice(0, 10),
      head: x.head,
      amount: base - discount,
      discount,
    };
    rows.push(bill);
    if (tuition && p.transport)
      rows.push({
        ...bill,
        head: "Transport " + (p.route || ""),
        amount: p.transport,
        discount: 0,
      });
  }
  return rows;
}
function billButtons(x) {
  if (!balance(x)) return "";
  let pay = "";
  if (D.gateway && /^https:\/\//.test(cfg().checkout)) {
    let url = new URL(cfg().checkout);
    url.searchParams.set("school", D.me.acting || D.me.school);
    url.searchParams.set("bill", x.id);
    url.searchParams.set("amount", balance(x));
    pay =
      '<a rel="noopener noreferrer" target=_blank href="' +
      esc(url) +
      '">Pay online</a>';
  }
  return (
    pay +
    btn("", "bell", () =>
      printDoc(
        "Fee reminder",
        "<p>" +
          nameOf("students", x.student) +
          " • " +
          esc(x.month) +
          " • " +
          esc(x.head) +
          "</p><h2>" +
          money(balance(x)) +
          "</h2><p>" +
          t("Due") +
          " " +
          esc(x.due) +
          "</p>",
      ),
    )
  );
}
function grade(v, pass = cfg().pass) {
  let cut = (cfg().scale || "90,80,70,60").split(",").map(Number);
  return v < pass
    ? "F"
    : ["A+", "A", "B", "C"][cut.findIndex((n) => v >= n)] || "D";
}
function results(rows) {
  return [...new Set(rows.map((x) => x.exam))]
    .map((e) => {
      let a = rows.filter((x) => x.exam === e),
        first = a[0],
        pct = first.percentage,
        v = a.filter((x) => !["Exempt", "Leave"].includes(x.outcome));
      return (
        "<h3>" +
        esc(e) +
        " • " +
        t("Position") +
        " " +
        (first.rank || "—") +
        " / " +
        first.strength +
        "</h3>" +
        table(
          ["Subject", "Marks", "Weight", "Grade", "Result", "Remarks"],
          a.map((x) => [
            esc(x.subject),
            x.outcome && x.outcome !== "Scored"
              ? esc(x.outcome)
              : N(x.score) + " / " + N(x.total),
            N(x.weight),
            ["Leave", "Exempt"].includes(x.outcome)
              ? "—"
              : grade((100 * x.score) / x.total, x.pass),
            badge(
              x.outcome && x.outcome !== "Scored"
                ? x.outcome
                : (x.score * 100) / x.total >= x.pass
                  ? "Pass"
                  : "Fail",
            ),
            esc(x.remarks),
          ]),
        ) +
        (pct == null
          ? ""
          : "<p>" +
            t("Total") +
            " " +
            sum(v, (x) => x.score) +
            " / " +
            sum(v, (x) => x.total) +
            " • " +
            N(pct) +
            "% • " +
            grade(pct) +
            " • GPA " +
            (pct * 0.04).toFixed(2) +
            " / 4 • " +
            badge(first.failed ? "Fail" : "Pass") +
            "</p>")
      );
    })
    .join("");
}
function summary(p) {
  return results(list("marks").filter((m) => m.student === p.id));
}
function cardHTML(p) {
  let board = cfg().board || "School";
  return (
    '<div class="resultcard ' +
    esc(board) +
    '"><h2>' +
    esc(board) +
    " • " +
    esc(cfg().session) +
    "</h2><h3>" +
    esc(p.name) +
    " • " +
    nameOf("classes", p.group) +
    " • " +
    esc(p.admission) +
    "</h3>" +
    t("Attendance") +
    " " +
    N(individual(p.id)) +
    "%" +
    summary(p) +
    "<p>" +
    esc(p.principal || "") +
    "</p><p>" +
    t("Teacher") +
    " ___________________ " +
    t("Principal") +
    " ___________________</p></div>"
  );
}
function reportCard(p) {
  printDoc(t("Report card"), cardHTML(p));
}
function scan(uid) {
  if (!uid?.trim()) return;
  return submit({ action: "tap", data: { uid, at: Date.now() } });
}
let nfc;
async function startNFC() {
  if (!window.NDEFReader) throw Error("Use a Web NFC browser or a USB reader");
  if (nfc) return;
  let reader = new NDEFReader();
  await reader.scan();
  reader.onreading = (e) => {
    if (page === "scanner" && admin()) scan(e.serialNumber);
  };
  nfc = reader;
  msg("NFC ready");
}
function extraPage() {
  if (page === "scanner") {
    let rows = list("gate").filter((x) => x.date === date);
    return (
      panel(
        "Scan card",
        '<form class=bar onsubmit="event.preventDefault();scan(this.elements.uid.value);this.reset()"><input id=uid name=uid autofocus autocomplete=off placeholder="Card UID"><button class=primary>Tap</button>' +
          btn("NFC", "radio", startNFC) +
          btn("Sync (" + pending().length + ")", "refresh-cw", sync) +
          "</form>",
      ) +
      panel(
        "Gate attendance",
        table(
          ["Name", "Time in", "Time out", "Status", "Exceptions"],
          rows.map((x) => [
            holder(x.person),
            esc(x.arrival),
            esc(x.exit),
            badge(x.status),
            esc(
              [
                x.early ? "Early leave" : "",
                ...list("attendance")
                  .filter(
                    (a) =>
                      a.date === date &&
                      !["Daily", "Staff"].includes(a.subject) &&
                      a.entries[x.person] === "Absent",
                  )
                  .map((a) => a.subject + " absent"),
              ]
                .filter(Boolean)
                .join(", "),
            ),
          ]),
        ),
        '<input type=date value="' +
          esc(date) +
          '" onchange="date=this.value;render()">',
      ) +
      panel(
        "Tap history",
        table(
          ["UID", "Time", "Reader", "Status"],
          list("taps")
            .filter((x) => x.date === date)
            .map((x) => [
              esc(x.uid),
              esc(x.clock),
              esc(x.device),
              badge(x.status),
            ]),
        ),
      )
    );
  }
  if (page === "archives")
    return panel(
      "Academic years",
      "<p>" +
        esc(cfg().session) +
        " • " +
        esc(cfg().start) +
        " – " +
        esc(cfg().end) +
        "</p>" +
        table(
          ["Session", "Closed", "Students", "Result", "Actions"],
          list("archives").map((a) => [
            esc(a.session),
            esc(a.closed),
            a.students.length,
            N(
              sum(a.marks, (m) => (100 * m.score) / m.total) /
                (a.marks.length || 1),
            ) + "%",
            btn("Download", "download", () =>
              downloadBlob(JSON.stringify(a), "archive.json"),
            ) +
              btn("Review", "eye", () =>
                popup(
                  a.session,
                  table(
                    ["Name", "Attendance", "Marks"],
                    a.students.map((p) => [
                      esc(p.name),
                      N(
                        rate(
                          a.attendance
                            .filter(
                              (x) => x.subject === "Daily" && x.entries[p.id],
                            )
                            .map((x) => x.entries[p.id]),
                        ),
                      ) + "%",
                      a.marks
                        .filter((m) => m.student === p.id)
                        .map(
                          (m) => esc(m.subject) + " " + m.score + "/" + m.total,
                        )
                        .join(", "),
                    ]),
                  ),
                ),
              ),
          ]),
        ),
      btn("Close session", "archive", () =>
        form(
          "Close session",
          {
            session: "New academic year",
            start: ["Start", "date"],
            end: ["End", "date"],
          },
          {},
          (x) => {
            if (x.end <= x.start) throw Error("Check dates");
            if (
              confirm(
                "Archive the current year and clear current attendance, exams, marks, lessons, timetable, calendar, notes and leaves? Classes, students and financial records will carry over. Files are excluded.",
              )
            )
              return submit({ action: "rollover", data: x });
          },
        ),
      ),
    );
  if (page === "insights") return insights();
  if (page === "schools") {
    let schools = list("schools"),
      toRenew = schools.filter((a) => a.expiry <= shiftDay(D.today, 14));
    return (
      panel(
        D.platform[0]?.name || "Platform",
        "<div class=bar>" +
          badge(schools.length + " schools") +
          badge(sum(schools, (a) => a.count) + " students") +
          badge(sum(schools, (a) => a.users) + " accounts") +
          badge(
            money(
              sum(list("subscriptions").filter((p) => p.status === "Paid")),
            ) + " collected",
          ) +
          "</div>" +
          (toRenew.length
            ? "<p>Renewals due • " +
              toRenew
                .map((a) => esc(a.name) + " " + esc(a.expiry))
                .join(" / ") +
              "</p>"
            : ""),
      ) + manage()
    );
  }
  if (page === "platform" && D.platform.length)
    return panel(
      D.platform[0].name,
      "<p>" +
        esc(D.platform[0].email) +
        "</p><p>" +
        N(D.platform[0].trial) +
        " days • " +
        N(D.platform[0].limit) +
        " students</p>",
      btn("Edit", "pencil", () => edit(page, D.platform[0])),
    );
  if (page === "fees")
    return (
      "<div class=bar>" +
      (family()
        ? ""
        : btn("Import", "upload", () => importRows("fees")) +
          btn("Advance", "coins", () => edit("credits"))) +
      btn("Ledger", "book-open", () => ledgerView()) +
      "</div>" +
      fees()
    );
  if (page === "attendance" && pending().length)
    return (
      btn("Retry (" + pending().length + ")", "refresh-cw", sync) + attendance()
    );
  if (page === "credits")
    return (
      panel(
        "Balance",
        table(
          ["Student", "Balance"],
          pupils()
            .filter((p) => credit(p.id))
            .map((p) => [esc(p.name), money(credit(p.id))]),
        ),
      ) + manage()
    );
  if (page === "leaves")
    return (
      panel(
        "Leave balance",
        table(
          ["Name", "Leave balance"],
          list("staff").map((p) => [esc(p.name), N(p.balance)]),
        ),
      ) + manage()
    );
  if (page === "dashboard" && D.me.role === "Teacher")
    return (
      panel(
        "Today",
        table(
          ["Class", "Time", "Subject", "Attendance", "Marks"],
          list("timetable")
            .filter(
              (a) =>
                a.day ===
                  new Date(D.today).toLocaleDateString("en-US", {
                    weekday: "long",
                  }) && [a.teacher, a.substitute].includes(D.me.person),
            )
            .map((a) => [
              nameOf("classes", a.group),
              esc(a.time),
              esc(a.subject),
              badge(
                pupils().some(
                  (p) =>
                    p.group === a.group &&
                    !att(
                      D.today,
                      a.subject + (a.period ? " • " + a.period : ""),
                    )[p.id],
                )
                  ? "Pending"
                  : "Complete",
              ),
              N(
                pupils().filter(
                  (p) =>
                    p.group === a.group &&
                    !list("marks").some(
                      (m) => m.student === p.id && m.subject === a.subject,
                    ),
                ).length,
              ) + " pending",
            ]),
        ),
      ) + dashboard()
    );
  if (page === "dashboard" && admin())
    return (
      dashboard() +
      panel(
        "Today",
        "<div class=bar>" +
          badge(
            money(sum(payments().filter((x) => x.date === D.today))) +
              " received",
          ) +
          badge(N(rate(att(D.today, "Staff"))) + "% staff") +
          badge(
            pupils().filter((p) => individual(p.id) < 75).length + " below 75%",
          ) +
          "</div>" +
          table(
            ["Absent", "Class", "Guardian", "Phone"],
            pupils()
              .filter((p) => att()[p.id] === "Absent")
              .map((p) => [
                esc(p.name),
                nameOf("classes", p.group),
                esc(p.guardian),
                esc(p.phone),
              ]),
          ),
        btn("Analytics", "chart-column", () => go("insights")),
      )
    );
  return null;
}
const credit = (id) =>
  sum(list("credits").filter((c) => c.student === id)) -
  sum(payments().filter((p) => p.student === id && p.method === "Advance"));
function ledgerView(id = pupils()[0]?.id) {
  let p = get("students", id);
  popup(
    "Ledger",
    select(
      pupils().map((x) => [x.id, x.name + " • " + x.admission]),
      id,
      (v) => ledgerView(+v),
    ) +
      "<p>" +
      t("Advance") +
      " " +
      money(credit(id)) +
      "</p>" +
      table(
        ["Month", "Fee head", "Discount", "Late", "Total", "Pending"],
        list("fees")
          .filter((b) => b.student === id)
          .map((x) => [
            esc(x.month),
            esc(x.head),
            money(x.discount || 0),
            money(x.fine),
            money(x.amount),
            money(balance(x)),
          ]),
      ) +
      table(
        ["Date", "Amount", "Method", "Cashier"],
        payments()
          .filter((a) => a.student === id)
          .map((x) => [esc(x.date), money(x.amount), esc(x.method), esc(x.by)]),
      ),
  );
}
function insights() {
  let bills = list("fees"),
    people = pupils(),
    timetable = list("timetable");
  return (
    panel(
      "Campuses",
      table(
        ["Campus", "Classes", "Students", "Attendance", "Pending"],
        [{ id: 0, name: "Main" }, ...list("campuses")].map((c) => {
          let ids = classes()
              .filter((g) => (g.campus || 0) === c.id)
              .map((g) => g.id),
            ps = people.filter((p) => ids.includes(p.group));
          return [
            esc(c.name),
            ids.length,
            ps.length,
            N(sum(ps, (p) => individual(p.id)) / (ps.length || 1)) + "%",
            money(
              sum(
                bills.filter((b) => ps.some((p) => p.id === b.student)),
                balance,
              ),
            ),
          ];
        }),
      ),
    ) +
    panel(
      "Teacher workload",
      table(
        ["Teacher", "Classes", "Periods", "Average", "Pass %", "Attendance"],
        teachers().map((p) => {
          let lessons = timetable.filter((t) =>
              [t.teacher, t.substitute].includes(p.id),
            ),
            groups = [
              ...new Set([
                ...classes()
                  .filter((a) => a.teacher === p.id)
                  .map((a) => a.id),
                ...lessons.map((t) => t.group),
              ]),
            ],
            marks = list("marks").filter(
              (m) =>
                groups.includes(m.group) &&
                !["Leave", "Exempt"].includes(m.outcome),
            ),
            ps = people.filter((s) => groups.includes(s.group));
          return [
            esc(p.name),
            groups.length,
            lessons.length,
            N(
              sum(marks, (m) => (m.score / m.total) * 100) /
                (marks.length || 1),
            ) + "%",
            N(
              (marks.filter((m) => (m.score * 100) / m.total >= m.pass).length *
                100) /
                (marks.length || 1),
            ) + "%",
            N(sum(ps, (s) => individual(s.id)) / (ps.length || 1)) + "%",
          ];
        }),
      ),
    ) +
    panel(
      "Fee collection",
      table(
        ["Fee head", "Billed", "Collected", "Discount", "Late", "Pending"],
        [...new Set(bills.map((x) => x.head))].map((head) => {
          let a = bills.filter((x) => x.head === head);
          return [
            esc(head),
            money(sum(a)),
            money(sum(a) - sum(a, balance)),
            money(sum(a, (x) => x.discount)),
            money(sum(a, (x) => x.fine)),
            money(sum(a, balance)),
          ];
        }),
      ),
    ) +
    panel(
      "At risk",
      table(
        [
          "Student",
          "Class",
          "Attendance",
          "Failed subjects",
          "Months overdue",
          "Overdue",
        ],
        people
          .map((p) => {
            let a = bills.filter(
                (x) => p.id === x.student && state(x) === "Overdue",
              ),
              pct = individual(p.id),
              fails = list("marks").filter(
                (m) =>
                  p.id === m.student &&
                  (m.score * 100) / m.total < m.pass &&
                  !["Leave", "Exempt"].includes(m.outcome),
              );
            return pct < 75 || a.length || fails.length
              ? [
                  esc(p.name),
                  nameOf("classes", p.group),
                  N(pct) + "%",
                  fails.length,
                  new Set(a.map((x) => x.month)).size,
                  money(sum(a, balance)),
                ]
              : null;
          })
          .filter(Boolean),
      ),
      searchBox(),
    )
  );
}
async function importRows(k) {
  let fields = {
    students: ["name", "class", "guardian", "phone", "admission"],
    staff: ["name", "job", "phone", "email"],
    fees: ["admission", "head", "amount", "month", "due"],
    cards: ["admissionOrStaffEmail", "uid"],
  }[k];
  popup(
    "Import",
    btn("Excel template", "download", () => excel(fields)) +
      '<input type=file accept=".xlsx"><div id=map></div><div id=preview></div>',
  );
  $("dialog input").onchange = async (e) => {
    let book = await workbook();
    await book.xlsx.load(await e.target.files[0].arrayBuffer());
    let [cols, ...rows] = book.worksheets[0].getSheetValues().slice(1);
    if (!cols || !rows.length) throw Error("Select a populated worksheet");
    let items = Array.from(cols, (v, i) => [i, String(v || "")]).slice(1);
    $("#map").innerHTML =
      fields
        .map(
          (f) =>
            "<label>" +
            esc(f) +
            select(items, cols.indexOf(f), () => {
              $("#preview").innerHTML = "";
            }) +
            "</label>",
        )
        .join("") +
      btn("Preview", "eye", () => {
        let indexes = [...document.querySelectorAll("#map select")].map(
          (x) => +x.value,
        );
        let seen = new Set(),
          errors = [],
          data = rows.map((r, i) => {
            let x = Object.fromEntries(
              fields.map((f, j) => {
                let v = r?.[indexes[j]];
                return [
                  f,
                  v instanceof Date
                    ? v.toISOString().slice(0, f === "month" ? 7 : 10)
                    : String(v ?? "").trim(),
                ];
              }),
            );
            let err = fields.filter((f) => !x[f]).join(", ");
            let id = x.admission || x.email;
            if (k === "students") {
              x.group = classes().find((c) => c.name === x.class)?.id;
              x.status = "Active";
              if (!x.group) err = "Unknown class";
            }
            if (k === "fees") {
              x.student = list("students").find(
                (p) => p.admission === x.admission,
              )?.id;
              x.amount = +x.amount;
              id = [x.student, x.head, x.month].join("/");
              if (
                !x.student ||
                !(x.amount > 0) ||
                !/^\d{4}-\d\d$/.test(x.month) ||
                !/^\d{4}-\d\d-\d\d$/.test(x.due)
              )
                err = "Check student, amount or ISO dates";
            }
            if (k === "cards") {
              x.person = [...pupils(), ...activeStaff()].find(
                (p) => (p.admission || p.email) === x.admissionOrStaffEmail,
              )?.id;
              id = x.uid.toUpperCase();
              if (!x.person) err = "Holder unavailable";
            }
            if (
              seen.has(id) ||
              list(k).some(
                (v) =>
                  (k === "fees"
                    ? [v.student, v.head, v.month].join("/")
                    : v.uid || v.admission || v.email) === id,
              )
            )
              err = "Duplicate";
            if (err) errors.push("Row " + (i + 2) + " • " + err);
            seen.add(id);
            return x;
          });
        $("#preview").innerHTML =
          (errors.length
            ? esc(errors.join(" / "))
            : btn(
                "Confirm " + data.length,
                "check",
                () => save(k, data),
                "primary",
              )) +
          table(
            fields,
            data.map((x) => fields.map((f) => esc(x[f]))),
          );
        draw();
      });
    draw();
  };
}
init().then(() => {
  if (D.me && pending().length) sync();
});
