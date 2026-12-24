const $ = (s) => document.querySelector(s),
  root = $("#root"),
  modal = $("dialog"),
  esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;")
      .replaceAll(">", "&gt;");
let D = {},
  page = "dashboard",
  ur = localStorage.ur === "1",
  filter = "",
  query = "",
  date = "",
  subject = "Daily",
  exam = "Mid-term",
  group = "",
  view = "",
  timer;
const names = {
  dashboard: "Dashboard",
  students: "Students",
  staff: "Teachers & Staff",
  classes: "Classes",
  attendance: "Attendance",
  fees: "Fee Management",
  marks: "Exams & Results",
  timetable: "Timetable",
  lessons: "Learning Hub",
  notices: "Notice Board",
  reports: "Reports",
  leaves: "Leave Requests",
  payroll: "Payroll",
  settings: "Settings",
  users: "Users",
  audit: "Audit Log",
  schools: "Schools",
  payments: "Payments",
  exams: "Exam Schedule",
  submissions: "Submissions",
  notes: "Notes",
};
const icons =
  "layout-dashboard graduation-cap contact-round school calendar-check wallet book-open-check calendar-days library-big megaphone chart-no-axes-combined calendar-clock banknote settings users history building".split(
    " ",
  );
const tr = Object.fromEntries(
  Object.values(names).map((x, i) => [
    x,
    "ڈیش بورڈ|طلبہ|اساتذہ اور عملہ|جماعتیں|حاضری|فیس|امتحانات اور نتائج|ٹائم ٹیبل|تعلیمی مواد|اطلاعات|رپورٹس|چھٹیاں|تنخواہیں|ترتیبات|صارفین|ریکارڈ|اسکول|ادائیگیاں|امتحانی شیڈول|جوابات|نوٹس".split(
      "|",
    )[i],
  ]),
);
Object.assign(tr, {
  Overview: "جائزہ",
  Management: "انتظام",
  Academics: "تعلیم",
  System: "نظام",
  "Total Students": "کل طلبہ",
  "Total Teachers": "کل اساتذہ",
  "Attendance Today": "آج کی حاضری",
  "Fees Collected": "وصول شدہ فیس",
  "Attendance Overview": "حاضری کا خلاصہ",
  "Fee Collection": "فیس کی تفصیل",
  "Recent Payments": "حالیہ ادائیگیاں",
  "Last 7 days": "گزشتہ ۷ دن",
  "Last 30 days": "گزشتہ ۳۰ دن",
  "View all": "سب دیکھیں",
  Paid: "ادا شدہ",
  Pending: "باقی",
  Overdue: "واجب الادا",
  Save: "محفوظ کریں",
  Cancel: "منسوخ",
  Name: "نام",
  Class: "جماعت",
  Phone: "فون",
  Guardian: "سرپرست",
  Status: "حالت",
  Student: "طالب علم",
  Date: "تاریخ",
  Amount: "رقم",
  Subject: "مضمون",
  Marks: "نمبر",
  Grade: "گریڈ",
  Result: "نتیجہ",
  Present: "حاضر",
  Absent: "غیر حاضر",
  Leave: "رخصت",
  Late: "تاخیر",
  Daily: "روزانہ",
  "All classes": "تمام جماعتیں",
  Search: "تلاش",
  "Sign out": "لاگ آؤٹ",
  "Add student": "داخلہ",
  "Collect payment": "فیس وصول کریں",
  "Save attendance": "حاضری محفوظ کریں",
  "All present": "سب حاضر",
  Admin: "منتظم",
  Principal: "پرنسپل",
  "Report card": "رزلٹ کارڈ",
  Method: "طریقہ",
  "This month": "اس مہینے",
  Active: "فعال",
  Actions: "اختیارات",
  Total: "کل",
  "No records yet": "کوئی ریکارڈ نہیں",
  Add: "شامل کریں",
  Edit: "ترمیم",
  Print: "پرنٹ",
  "Save marks": "نمبر محفوظ کریں",
  "Quick actions": "فوری اقدامات",
  "Search students, staff...": "طلبہ، عملہ تلاش کریں",
  "New voucher": "نیا چالان",
  Admission: "داخلہ",
  Teacher: "استاد",
  Session: "تعلیمی سال",
});
const t = (x) => (ur ? tr[x] || x : x),
  N = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 }),
  money = (n) => "Rs " + N(n),
  sum = (a, f = (x) => x.amount) => a.reduce((v, x) => v + (+f(x) || 0), 0),
  fmt = (s, opt = { day: "numeric", month: "short", year: "numeric" }) =>
    cfg().format === "YYYY-MM-DD" && opt.year === "numeric" && !opt.weekday
      ? s
      : cfg().format === "DD/MM/YYYY" && opt.year === "numeric" && !opt.weekday
        ? s.split("-").reverse().join("/")
        : new Date(s + "T12:00").toLocaleDateString(
            ur ? "ur-PK" : "en-GB",
            opt,
          ),
  I = (x) => (x ? '<i data-lucide="' + x + '"></i>' : ""),
  draw = () => lucide.createIcons(),
  list = (k) => D[k] || [],
  get = (k, id) => list(k).find((x) => x.id == id) || {},
  nameOf = (k, id) => esc(get(k, id).name || "—"),
  cfg = () => list("settings")[0] || {},
  admin = () => D.me.role === "Admin",
  family = () => ["Student", "Parent"].includes(D.me.role),
  classes = () => list("classes").slice().reverse(),
  pupils = () => list("students").filter((x) => x.status === "Active"),
  activeStaff = () => list("staff").filter((x) => !x.inactive),
  teachers = () => activeStaff().filter((x) => x.job === "Teacher"),
  payments = () => list("payments").filter((x) => !x.reversed),
  balance = (x) => x.outstanding ?? x.amount - (D.paidTotals?.get(x.id) || 0),
  state = (x) =>
    balance(x) <= 0 ? "Paid" : x.due < D.today ? "Overdue" : "Pending",
  att = (d = D.today, sub = "Daily") =>
    list("attendance").find((a) => a.date === d && a.subject === sub)
      ?.entries || {},
  rate = (a) =>
    Object.keys(a).length
      ? (100 *
          Object.values(a).filter((v) =>
            ["Present", "Late", "Half day"].includes(v),
          ).length) /
        Object.keys(a).length
      : 0;
function msg(x) {
  if (modal.open) {
    let out = modal.querySelector("output") || document.createElement("output");
    out.textContent = x;
    modal.append(out);
    out.scrollIntoView();
    return;
  }
  $("#toast").textContent = x;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 3300);
}
async function api(body = {}) {
  let r = await fetch("/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    a = await r.json();
  if (a.error) throw Error(a.error);
  return a;
}
window.onunhandledrejection = (e) => msg(e.reason.message);
async function save(k, data) {
  return submit({ action: "save", k, data });
}
async function init() {
  try {
    D = await api();
  } catch {
    root.innerHTML =
      "<div class=login><h2>Connect to the school server and reload.</h2></div>";
    return;
  }
  if (D.login && D.demo && !localStorage.out) {
    try {
      D = await api({
        action: "login",
        email: "admin@demo.pk",
        password: "EduDemo26",
      });
    } catch {}
  }
  render();
}
function login() {
  document.documentElement.dir = ur ? "rtl" : "ltr";
  root.innerHTML = `<div class="login"><form class="card">${brand()}<div class=welcome><img alt="" src="/school.svg"></div><h2>${ur ? "خوش آمدید" : "Welcome back"}</h2><p>${ur ? "اپنے اسکول کے اکاؤنٹ میں لاگ ان کریں" : "Sign in to your school account"}</p><label>${t("Email")}<input type=email autocomplete=username required name=email></label><label>${t("Password")}<input name=password autocomplete=current-password required type=password></label><button class=primary>${ur ? "لاگ ان" : "Sign in"} ${I("arrow-right")}</button><div class=langswitch>${btn(
    ur ? "English" : "اردو",
    "globe",
    () => {
      ur = !ur;
      localStorage.ur = ur ? "1" : "0";
      login();
    },
    "plain",
  )}</div>${
    D.demo
      ? "<p>Demo accounts • EduDemo26</p>" +
        [
          "admin",
          "owner",
          "teacher",
          "student",
          "parent",
          "accountant",
          "staff",
        ]
          .map((x) =>
            btn(x, "", () => {
              let f = $(".login form");
              f.email.value = x + "@demo.pk";
              f.password.value = "EduDemo26";
              f.requestSubmit();
            }),
          )
          .join("")
      : ""
  }</form></div>`;
  $(".login form").onsubmit = async (e) => {
    e.preventDefault();
    D = await api({
      action: "login",
      ...Object.fromEntries(new FormData(e.target)),
    });
    localStorage.out = 1;
    go("dashboard");
  };
  draw();
}
let handlers = new Map(),
  serial = 0;
function on(fn) {
  handlers.set(++serial, fn);
  return serial;
}
document.addEventListener("click", (e) => {
  let el = e.target.closest("[data-f]");
  if (el) handlers.get(+el.dataset.f)?.(el);
});
function btn(label, icon, fn, style = "") {
  return `<button type=button class="${style}" data-f="${on(fn)}" aria-label="${esc(t(label || icon))}">${I(icon)}${esc(t(label))}</button>`;
}
const badge = (x) =>
    `<span class="badge ${["Absent", "Overdue", "Rejected", "Suspended", "Fail", "Reversed"].includes(x) ? "red" : ["Pending", "Late", "Trial"].includes(x) ? "gold" : ""}">${esc(t(x))}</span>`,
  avatar = (n) =>
    `<b class="avatar c${(n || "A").charCodeAt(0) % 4}">${esc(
      (n || "")
        .split(" ")
        .map((a) => a[0])
        .join("")
        .slice(0, 2),
    )}</b>`,
  person = (n) => "<span class=person>" + avatar(n) + esc(n) + "</span>",
  brand = () =>
    "<div class=brand><b>" + I("graduation-cap") + "</b>EduCore</div>";
function popup(title, body) {
  modal.innerHTML = `<div class="row"><h2>${esc(t(title))}</h2>${btn("", "x", () => modal.close(), "plain")}</div>${body}`;
  if (!modal.open) modal.showModal();
  draw();
}
function go(k, v = "") {
  page = k;
  view = v;
  filter = query = group = "";
  date = D.today;
  subject = "Daily";
  render();
  scrollTo(0, 0);
}
function table(cols, rows) {
  return `<div class=scroll><table><thead><tr>${cols.map((c) => "<th>" + esc(t(c)) + "</th>").join("")}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((c) => "<td>" + c + "</td>").join("") + "</tr>").join("") || "<tr><td colspan=12>" + t("No records yet") + "</td></tr>"}</tbody></table></div>`;
}
function select(items, value, fn) {
  return `<select onchange="handlers.get(${on(fn)})(this.value)">${items
    .map((a) => {
      let [v, l] = Array.isArray(a) ? a : [a, a];
      return `<option value="${esc(v)}" ${v == value ? "selected" : ""}>${esc(t(l))}</option>`;
    })
    .join("")}</select>`;
}
function render() {
  handlers.clear();
  D.paidTotals = new Map();
  for (let p of payments())
    D.paidTotals.set(p.bill, (D.paidTotals.get(p.bill) || 0) + p.amount);
  if (D.login) return login();
  if (localStorage.ur == null) ur = cfg().language === "Urdu";
  document.documentElement.dir = ur ? "rtl" : "ltr";
  document.documentElement.lang = ur ? "ur" : "en";
  date ||= D.today;
  let owner = D.me.role === "Owner",
    sections = owner
      ? { System: ["schools", "subscriptions", "platform", "audit"] }
      : {
          Overview: ["dashboard"],
          Management: ["students", "staff", "classes", "attendance", "fees"],
          Academics: ["marks", "timetable", "lessons", "notices"],
          System: [
            "reports",
            "insights",
            "leaves",
            "payroll",
            "users",
            "audit",
          ],
          Operations: [
            "scanner",
            "cards",
            "devices",
            "events",
            "campuses",
            "archives",
            "structures",
            "credits",
            "templates",
            "messages",
          ],
        };
  if (owner && !["audit", "platform", "subscriptions"].includes(page))
    page = "schools";
  let nav = Object.entries(sections)
    .map(([label, keys]) => {
      let links = keys
        .filter(
          (k) =>
            D[k] ||
            (k === "scanner" && admin()) ||
            (k === "insights" && admin()) ||
            k === "dashboard" ||
            (k === "reports" &&
              (admin() || !D.me.restrictions?.reports?.includes("view"))),
        )
        .map((k) =>
          btn(
            names[k],
            moduleIcons[k] || icons[Object.keys(names).indexOf(k)],
            () => go(k),
            page === k ? "active" : "",
          ),
        )
        .join("");
      return links ? "<small>" + t(label) + "</small>" + links : "";
    })
    .join("");
  root.innerHTML = `<aside>${brand()}<nav>${nav}</nav><footer>${admin() ? btn("Settings", "settings", () => go("settings"), page === "settings" ? "active" : "") : ""}${btn(
    "Sign out",
    "log-out",
    async () => {
      await api({ action: "logout" });
      localStorage.out = 1;
      location.reload();
    },
  )}</footer></aside>
<main><header>${btn("", "menu", () => $("aside").classList.toggle("open"), "mobile plain")}<div class=school><span>${I("school")}</span><div>${esc(cfg().name || "Platform")}<small>${t("Session")} ${esc(cfg().session || "• EduCore")}</small></div></div>
<div class=tools>${btn("", "search", search, "plain")}${btn(
    ur ? "EN" : "اردو",
    "globe",
    () => {
      localStorage.ur = ur ? "0" : "1";
      ur = !ur;
      render();
    },
    "plain language",
  )}${owner ? "" : btn("", "bell", () => go("notices"), "plain bell")}<button class="plain profile" data-f="${on(account)}">${avatar(D.me.name)}<span>${esc(D.me.name)}<small>${t(admin() ? "Principal" : D.me.role)}</small></span>${I("chevron-down")}</button></div></header>
<article>${D.me.acting ? btn("Return to platform", "arrow-left", () => switchSchool(0)) : ""}<div class=row><h1>${t(names[page])}</h1><div class=tools>${page === "dashboard" ? "<span class=today>" + I("calendar-days") + fmt(D.today, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + "</span>" : exportsUI()}${admin() && page === "dashboard" ? btn("Quick actions", "plus", quick, "primary") : ""}</div></div>
${extraPage() ?? (page === "dashboard" ? dashboard() : page === "attendance" ? attendance() : page === "fees" ? fees() : page === "marks" ? marks() : page === "reports" ? reports() : manage())}</article></main>`;
  draw();
  if (page === "scanner") $("#uid")?.focus();
  $("nav .active")?.scrollIntoView({ block: "nearest" });
}
function account() {
  popup(
    D.me.name,
    "<p>" +
      esc(D.me.email) +
      rolePicker() +
      "</p>" +
      btn("Sign out", "log-out", () => $("footer button:last-child").click()),
  );
}
function quick() {
  popup(
    "Quick actions",
    [
      ["Add student", "user-plus", () => edit("students")],
      [
        "Attendance",
        "calendar-check",
        () => {
          modal.close();
          go("attendance");
        },
      ],
      ["New voucher", "wallet", voucher],
      ["Notice Board", "megaphone", () => edit("notices")],
    ]
      .map((a) => btn(...a, "wide"))
      .join(""),
  );
}
function search() {
  popup(
    "Search",
    '<input placeholder="' +
      t("Search students, staff...") +
      '"><div id=matches></div>',
  );
  let el = $("dialog input");
  el.focus();
  el.oninput = () => {
    $("#matches").innerHTML =
      ["students", "staff", "classes", "notices", "lessons"]
        .flatMap((k) =>
          list(k)
            .filter((x) =>
              (x.name || x.title || "")
                .toLowerCase()
                .includes(el.value.toLowerCase()),
            )
            .slice(0, 5)
            .map((x) =>
              btn(
                (x.name || x.title) + " · " + t(names[k]),
                "arrow-right",
                () => {
                  modal.close();
                  if (k === "students" || k === "staff") profile(k, x);
                  else go(k);
                },
                "wide",
              ),
            ),
        )
        .join("") || t("No records yet");
    draw();
  };
  el.oninput();
}
const heading = (label, action = "") =>
    "<div class=row><h2>" + esc(t(label)) + "</h2>" + action + "</div>",
  more = (k) =>
    btn(
      "View all",
      "arrow-right",
      () => go(k, k === "fees" ? "payments" : ""),
      "link",
    );
let range = 7;
function dashboard() {
  let paid = sum(
      payments().filter((x) => x.date.startsWith(D.today.slice(0, 7))),
    ),
    a = att(),
    stats = [
      [
        "Total Students",
        pupils().length,
        "graduation-cap",
        "students",
        "green",
        classes().length + " " + t("Classes"),
      ],
      [
        "Total Teachers",
        teachers().length,
        "users",
        "staff",
        "blue",
        activeStaff().length + " " + t("Teachers & Staff"),
      ],
      [
        "Attendance Today",
        N(rate(a)) + "%",
        "user-check",
        "attendance",
        "purple",
        Object.values(a).filter((x) => x === "Absent").length +
          " " +
          t("Absent"),
      ],
      [
        "Fees Collected",
        money(paid),
        "wallet",
        "fees",
        "orange",
        t("This month"),
      ],
    ];
  if (D.me.role === "Teacher" || D.me.role === "Staff")
    stats = [
      ...(D.students ? [stats[0], stats[2]] : []),
      [
        "Attendance",
        N(individual(D.me.person, "Staff")) + "%",
        "calendar-days",
        "attendance",
        "blue",
        "Staff",
      ],
      [
        "Leave Requests",
        list("leaves").length,
        "calendar-clock",
        "leaves",
        "orange",
        "",
      ],
    ];
  if (family())
    stats = [
      [
        "Student",
        list("students").length,
        "graduation-cap",
        "students",
        "green",
        "",
      ],
      stats[2],
      [
        "Pending",
        money(sum(list("fees"), balance)),
        "wallet",
        "fees",
        "orange",
        "",
      ],
      ["Learning Hub", list("lessons").length, "book", "lessons", "blue", ""],
    ];
  let cards = stats
    .filter((x) => D[x[3]])
    .map(
      ([l, v, i, k, c, n]) =>
        `<button class="card stat ${c}" data-f="${on(() => go(k))}"><span class="ico">${I(i)}</span><div>${t(l)}<strong>${v}</strong><small>${esc(n)}</small></div></button>`,
    )
    .join("");
  return `<section class=hero><div><h2>${ur ? "خوش آمدید، " : "Welcome back, "}${esc(D.me.name.split(" ")[0])}!</h2><p>${ur ? "آج کے دن کا خلاصہ" : "Here's what's happening at your school today."}</p></div></section>
<div class=stats>${cards}</div><div class=grid>
${
  D.attendance
    ? "<section class=card>" +
      heading(
        "Attendance Overview",
        select(
          ["Last 7 days", "Last 30 days"],
          "Last " + range + " days",
          (v) => {
            range = parseInt(v.split(" ")[1]);
            render();
          },
        ),
      ) +
      chart() +
      "</section>"
    : ""
}
${
  D.fees
    ? "<section class=card>" +
      heading(
        "Fee Collection",
        btn("", "arrow-up-right", () => go("fees"), "plain"),
      ) +
      donut() +
      "</section>"
    : ""
}
${
  D.payments
    ? '<section class="card recent">' +
      heading("Recent Payments", more("fees")) +
      table(
        ["Student", "Class", "Amount", "Method"],
        payments()
          .slice(0, 5)
          .map((x) => {
            let p = get("students", x.student);
            return [
              person(p.name),
              nameOf("classes", p.group),
              money(x.amount),
              esc(x.method),
            ];
          }),
      ) +
      "</section>"
    : ""
}
<section class=card>${heading("Notice Board", more("notices"))}${
    list("notices")
      .slice(0, 4)
      .map(
        (x, i) =>
          `<button class="notice ${["orange", "blue", "green", "purple"][i]}" data-f="${on(() => popup(x.title, "<p>" + esc(x.message) + "</p>"))}"><span class=ico>${I(["megaphone", "calendar-days", "bell", "info"][i])}</span><div>${esc(x.title)}<small>${fmt(x.date)}</small></div></button>`,
      )
      .join("") || t("No records yet")
  }</section>
${
  D.lessons
    ? "<section class=card>" +
      heading("Learning Hub", more("lessons")) +
      list("lessons")
        .slice(0, 4)
        .map((x) => btn(x.title, "book-open", () => lesson(x), "wide"))
        .join("") +
      "</section>"
    : ""
}
${D.timetable ? "<section class=card>" + heading("Timetable", more("timetable")) + schedule() + "</section>" : ""}</div>`;
}
function chart() {
  let points = Array.from({ length: range }, (_, i) => {
    let d = new Date(D.today + "T12:00");
    d.setDate(d.getDate() + i - range + 1);
    let date = d.toLocaleDateString("sv-SE"),
      v = rate(att(date, D.me.role === "Staff" ? "Staff" : "Daily"));
    return [42 + (i * 510) / (range - 1), 178 - v * 1.6, v, date];
  });
  let path = points
    .map(([x, y], i) => {
      if (!i) return "M" + x + " " + y;
      let [u, v] = points[i - 1],
        mid = (x + u) / 2;
      return "C" + mid + " " + v + " " + mid + " " + y + " " + x + " " + y;
    })
    .join(" ");
  return `<svg class=chart viewBox="0 0 570 214"><defs><linearGradient id=shade x2="0" y2="1"><stop stop-color="#16af8c" stop-opacity=".24"/><stop offset="1" stop-color="#16af8c" stop-opacity=".015"/></linearGradient></defs>
${[0, 25, 50, 75, 100].map((v) => '<path stroke="#dfe6e9" stroke-dasharray="4 4" d="M42 ' + (178 - v * 1.6) + 'h510"/><text y="' + (182 - v * 1.6) + '">' + v + "%</text>").join("")}
<path fill="url(#shade)" d="${path} L552 178H42Z"/><path d="${path}" fill="none" stroke="#0a9c7c" stroke-width="3"/>
${points.map(([x, y, v, d], i) => `<circle cx="${x}" cy="${y}" r="${range == 7 ? 4.5 : 3}" fill="white" stroke="#0a9c7c" stroke-width="2.6"><title>${fmt(d)} • ${N(v)}%</title></circle>${range === 7 || i % 5 === 0 ? '<text x="' + x + '" y="205" text-anchor="middle">' + (range === 7 ? fmt(d, { weekday: "short" }) : d.slice(-2)) + "</text>" : ""}`).join("")}</svg>`;
}
function donut() {
  let bills = list("fees"),
    total = sum(bills),
    paid = total - sum(bills, balance),
    due = sum(
      bills.filter((x) => state(x) === "Pending"),
      balance,
    ),
    p = (paid / (total || 1)) * 100,
    q = p + (due / (total || 1)) * 100;
  return `<div class=donutbox><div class=ring style="background:${total ? "conic-gradient(#0ba784 0 " + p + "%,#ffb649 " + p + "% " + q + "%,#f57575 " + q + "% 100%)" : "#eee"}"><div><strong>${Math.round(p)}%</strong>${t("Paid")}</div></div><div class=legend>${[paid, due, total - paid - due].map((v, i) => '<div><span><b style="background:' + ["#0ba784", "#ffb649", "#f57575"][i] + '"></b>' + t(["Paid", "Pending", "Overdue"][i]) + "</span><strong>" + money(v) + "</strong></div>").join("")}</div></div>`;
}

const pairs = (k) =>
    (k === "staff" ? activeStaff() : list(k)).map((x) => [x.id, x.name]),
  classOpts = () => classes().map((x) => [x.id, x.name]),
  statuses = ["Present", "Absent", "Late", "Leave", "Half day", "Early leave"];
function schema(k) {
  let c = classOpts(),
    p = pairs("staff"),
    s = pairs("students");
  return {
    ...extraFields(),
    students: {
      principal: "Principal remarks?",
      custom: ["Custom tuition?", "number"],
      percent: ["Discount %?", "number"],
      route: "Transport route?",
      transport: ["Transport fee?", "number"],
      bform: ["B-Form?", "file"],
      certificate: ["Birth certificate?", "file"],
      name: "Name",
      group: ["Class", c],
      guardian: "Guardian",
      phone: "Phone",
      admission: "Admission?",
      dob: ["Birth date?", "date"],
      previous: "Previous school?",
      discount: ["Discount (Rs)?", "number"],
      status: ["Status", ["Active", "Left", "Passed out", "Suspended"]],
      photo: ["Photo?", "file"],
      file: ["Document?", "file"],
    },
    classes: {
      name: "Class",
      campus: ["Campus?", [["", "Main"], ...pairs("campuses")]],
      optional: "Optional subjects?",
      teacher: ["Teacher", p],
      subjects: "Subjects (comma separated)",
      fee: ["Monthly fee", "number"],
    },
    staff: {
      name: "Name",
      job: ["Role", ["Teacher", "Clerk", "Guard", "Other"]],
      phone: "Phone?",
      email: ["Email?", "email"],
      qualification: "Qualification?",
      joined: ["Joining date", "date"],
      salary: ["Basic salary?", "number"],
      quota: ["Annual leave quota?", "number"],
      allowance: ["Monthly allowance?", "number"],
      file: ["Document?", "file"],
    },
    settings: {
      name: "Name",
      address: "Address",
      phone: "Phone",
      session: "Session",
      start: ["Session start?", "date"],
      end: ["Session end?", "date"],
      week: "Working days (Mon Tue Wed Thu Fri Sat)?",
      dismissal: ["Dismissal?", "time"],
      window: ["Duplicate seconds?", "number"],
      rule: ["Late fee", ["Fixed", "Daily"]],
      scale: "Grade cutoffs A+, A, B, C?",
      board: [
        "Report layout",
        ["School", "Punjab", "Sindh", "FBISE", "Cambridge"],
      ],
      header: "Header?",
      language: ["Default language", ["English", "Urdu"]],
      format: ["Date format", ["DD MMM YYYY", "DD/MM/YYYY", "YYYY-MM-DD"]],
      checkout: ["Hosted payment URL?", "url"],
      pass: ["Pass percentage", "number"],
      due: ["Due day", "number"],
      late: ["Late fee (Rs)", "number"],
      cutoff: ["Late cutoff", "time"],
      lock: ["Lock after days", "number"],
      bank: "Bank details?",
      footer: "Footer?",
      photo: ["School logo?", "file"],
    },
    leaves: {
      ...(admin() ? { person: ["Staff member", p] } : {}),
      type: ["Leave type", ["Casual", "Sick", "Annual", "Unpaid"]],
      start: ["Start", "date"],
      end: ["End", "date"],
      reason: "Reason",
      ...(admin()
        ? { status: ["Status", ["Pending", "Approved", "Rejected"]] }
        : {}),
    },
    notes: { student: ["Student", s], message: "Note" },
    notices: {
      title: "Title",
      date: ["Date", "date"],
      message: ["Message", "textarea"],
    },
    timetable: {
      group: ["Class", c],
      day: [
        "Day",
        [
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
          "Sunday",
        ],
      ],
      time: ["Time", "time"],
      end: ["End time?", "time"],
      substitute: ["Substitute?", [["", "—"], ...p]],
      period: "Period?",
      subject: "Subject",
      teacher: ["Teacher", p],
    },
    lessons: {
      title: "Title",
      group: ["Class", c],
      subject: "Subject",
      type: ["Type", ["Assignment", "Notes", "Live class", "Quiz"]],
      date: ["Date", "date"],
      message: ["Instructions", "textarea"],
      solution: ["Quiz answers (one per line)?", "textarea"],
      link: ["Meeting link?", "url"],
      file: ["Attachment?", "file"],
    },
    exams: {
      exam: "Exam",
      group: ["Class", c],
      subject: "Subject",
      date: ["Date", "date"],
      total: ["Total", "number"],
      passing: ["Passing %?", "number"],
      weight: ["Weight?", "number"],
    },
    users: {
      name: "Name",
      email: ["Email", "email"],
      password: ["Password", "password"],
      role: [
        "Role",
        ["Admin", "Teacher", "Staff", "Accountant", "Parent", "Student"],
      ],
      person: ["Staff member?", [["", "—"], ...p]],
      children: ["Children? ", s, "multiple"],
    },
    schools: {
      name: "Name",
      city: "City",
      phone: "Phone",
      plan: ["Plan", ["Starter", "Standard", "Premium"]],
      limit: ["Student limit", "number"],
      expiry: ["Expiry", "date"],
      status: ["Status", ["Trial", "Active", "Expired", "Suspended"]],
    },
    payroll: {
      person: ["Staff member", p],
      month: ["Month", "month"],
      allowance: ["Allowances", "number"],
      deduction: ["Deductions", "number"],
      advance: ["Advance", "number"],
      automatic: ["Attendance deductions", ["Yes", "No"]],
    },
  }[k];
}
function form(title, fields, x, done) {
  popup(
    title,
    "<form class=fields>" +
      Object.entries(fields)
        .map(([key, f]) => {
          let [label, type = "text", multi] = Array.isArray(f) ? f : [f],
            v =
              x[key] ??
              (type === "date" && !label.includes("?")
                ? D.today
                : type === "month"
                  ? D.today.slice(0, 7)
                  : ""),
            attr =
              ' name="' + key + '" ' + (label.includes("?") ? "" : "required");
          return (
            "<label>" +
            esc(t(label.replace("?", "").trim())) +
            (Array.isArray(type)
              ? "<select " +
                attr +
                " " +
                (multi || "") +
                ">" +
                type
                  .map((a) => {
                    let [id, n] = Array.isArray(a) ? a : [a, a];
                    return (
                      '<option value="' +
                      esc(id) +
                      '" ' +
                      ((multi ? v.includes(id) : v == id) ? "selected" : "") +
                      ">" +
                      esc(t(n)) +
                      "</option>"
                    );
                  })
                  .join("") +
                "</select>"
              : type === "textarea"
                ? "<textarea " + attr + ">" + esc(v) + "</textarea>"
                : "<input " +
                  attr +
                  ' type="' +
                  type +
                  '" ' +
                  (type === "number" ? "min=0 step=any" : "") +
                  ' value="' +
                  (type === "file" ? "" : esc(v)) +
                  '">') +
            "</label>"
          );
        })
        .join("") +
      "<div class=actions>" +
      btn("Cancel", "", () => modal.close()) +
      "<button class=primary>" +
      t("Save") +
      "</button></div></form>",
  );
  $("dialog form").onsubmit = async (e) => {
    e.preventDefault();
    let obj = { ...x };
    for (let el of e.target.elements) {
      if (!el.name) continue;
      let v = el.value;
      if (el.type === "file") {
        if (!el.files.length) continue;
        let f = el.files[0];
        if (f.size > 2000000) throw Error("Maximum 2 MB per file");
        v = await new Promise((resolve) => {
          let r = new FileReader();
          r.onload = () => resolve({ name: f.name, url: r.result });
          r.readAsDataURL(f);
        });
      } else if (el.multiple) v = [...el.selectedOptions].map((o) => +o.value);
      else if (
        el.type === "number" ||
        [
          "group",
          "person",
          "teacher",
          "student",
          "bill",
          "campus",
          "substitute",
          "schoolId",
        ].includes(el.name)
      )
        v = +v;
      obj[el.name] = v;
    }
    let b = e.target.querySelector("button.primary");
    b.disabled = true;
    try {
      await done(obj);
    } finally {
      b.disabled = false;
    }
  };
}
function edit(k, x = {}) {
  let fields = schema(k);
  // Keep historical assignments visible without making inactive people selectable on new records.
  for (const field of ["person", "teacher", "substitute"]) {
    const assigned = get("staff", x[field]);
    if (fields[field] && assigned.inactive)
      fields[field][1].push([
        assigned.id,
        assigned.name + " · " + t("Inactive"),
      ]);
  }
  if (k === "staff" && !x.id) x.quota = 18;
  if (k === "schools" && !x.id)
    Object.assign(x, {
      expiry: shiftDay(D.today, D.platform[0]?.trial || 30),
      limit: D.platform[0]?.limit || 350,
    });
  if (k === "timetable" && x.id && x.period === "Break") x.subject = "Break";
  if (k === "schools" && !x.id)
    Object.assign(fields, {
      admin: "Principal name",
      email: ["Email", "email"],
      password: ["Password", "password"],
    });
  form(names[k], fields, x, (a) => {
    if (k === "settings" && a.language !== cfg().language) {
      ur = a.language === "Urdu";
      localStorage.ur = ur ? "1" : "0";
    }
    if (
      k === "settings" &&
      a.scale &&
      !/^\d{1,3}(,\s*\d{1,3}){3}$/.test(a.scale)
    )
      throw Error("Enter four cutoffs, e.g. 90,80,70,60");
    if (k === "timetable" && a.end && a.time >= a.end)
      throw Error("Check lesson time");
    if (k === "lessons" && a.type === "Quiz" && !a.solution)
      throw Error("Add the quiz answer");
    return save(k, a);
  });
}
const can = (k) =>
  admin() ||
  D.me.role === "Owner" ||
  (D.me.role === "Accountant" && ["structures", "credits"].includes(k)) ||
  (k === "lessons" && D.me.role === "Teacher") ||
  (k === "leaves" && !family());
function manage() {
  let k = page,
    rows = list(k).filter(
      (a) =>
        k !== "timetable" ||
        ((!group || a.group == group) &&
          (!filter || a.teacher == filter || a.substitute == filter)),
    ),
    fields = schema(k) || {
      date: "Date",
      by: "User",
      action: "Action",
      detail: "Details",
    };
  if (k === "settings")
    return (
      "<section class=card>" +
      heading(
        cfg().name,
        btn("Edit", "pencil", () => edit(k, cfg())),
      ) +
      table(
        ["Settings", ""],
        Object.entries(fields).map(([key, f]) => [
          t((Array.isArray(f) ? f[0] : f).replace("?", "")),
          key === "photo" ? download(cfg().photo) : esc(cfg()[key]),
        ]),
      ) +
      btn("School data export", "download", () =>
        downloadBlob(
          JSON.stringify({ ...D, paidTotals: undefined }),
          "school.json",
        ),
      ) +
      "</section>"
    );
  let keys =
    {
      students: ["admission", "name", "group", "guardian", "phone", "status"],
      classes: ["name", "teacher", "subjects", "fee"],
      staff: ["name", "job", "phone", "joined", "balance"],
      cards: ["uid", "person", "status", "issued", "blocked"],
      devices: ["name", "location", "status", "lastSync", "count"],
      messages: ["date", "channel", "message", "count", "status"],
      users: ["name", "email", "role"],
      lessons: ["title", "group", "subject", "type", "date"],
      notices: ["title", "date", "message"],
      schools: ["name", "city", "plan", "status", "expiry", "count", "users"],
      leaves: ["person", "type", "start", "end", "status"],
    }[k] || Object.keys(fields);
  let cols = keys.map((key) => {
    let f = fields[key] || key;
    return (Array.isArray(f) ? f[0] : f).replace("?", "");
  });
  if (k === "classes") {
    keys.push("strength");
    cols.push("Students");
  }
  if (k === "payroll") {
    keys.push("net");
    cols.push("Net salary");
  }
  if (k === "schools")
    rows = rows.map((x) =>
      x.expiry < D.today ? { ...x, status: "Expired" } : x,
    );
  let filters =
    k === "students"
      ? classSelect() +
        select(
          [
            "Status",
            "Active",
            "Left",
            "Suspended",
            "Passed out",
            "Overdue",
            "Low attendance",
          ],
          filter,
          (v) => {
            filter = v;
            render();
          },
        )
      : "";
  if (k === "staff" && admin()) {
    filters = select(["Active", "Inactive", "All"], filter || "Active", (v) => {
      filter = v;
      render();
    });
    if (filter !== "All")
      rows = rows.filter((x) => !!x.inactive === (filter === "Inactive"));
  }
  if (k === "students")
    rows = rows.filter(
      (x) =>
        (!group || x.group == group) &&
        (!filter ||
          filter === "Status" ||
          x.status === filter ||
          (filter === "Overdue" &&
            list("fees").some(
              (b) => b.student === x.id && state(b) === "Overdue",
            )) ||
          (filter === "Low attendance" && individual(x.id) < 75)),
    );
  let data = rows.map((x) => [
    ...keys.map((key) => {
      let v = x[key];
      if (key === "schoolId") return nameOf("schools", v);
      if (key === "campus") return nameOf("campuses", v);
      if (k === "cards" && key === "person") return holder(v);
      if (key === "substitute") return v ? nameOf("staff", v) : "—";
      if (key === "lastSync")
        return v
          ? esc(new Date(v).toLocaleString()) +
              " " +
              badge(Date.now() - v < 300000 ? "Online" : "Offline")
          : "—";
      if (key === "name")
        return (
          person(v) +
          (k === "staff" && x.inactive
            ? ' <span class="badge gold">' + t("Inactive") + "</span>"
            : "")
        );
      if (key === "status") return badge(v);
      if (key === "strength")
        return pupils().filter((a) => a.group === x.id).length;
      if (key === "net") return money(net(x));
      if (key === "group") return nameOf("classes", v);
      if (["teacher", "person"].includes(key))
        return x.teacherName ? esc(x.teacherName) : nameOf("staff", v);
      return esc(v ?? "—");
    }),
    "<div class=tools>" +
      rowButtons(k, x) +
      (["students", "staff"].includes(k)
        ? btn("", "eye", () => profile(k, x))
        : "") +
      (k === "lessons" ? btn("Open", "", () => lesson(x)) : "") +
      (k === "schools"
        ? btn("Manage", "", () => switchSchool(x.id)) +
          btn(x.status === "Suspended" ? "Activate" : "Suspend", "", () =>
            save(k, {
              ...x,
              status: x.status === "Suspended" ? "Active" : "Suspended",
            }),
          )
        : "") +
      (k === "payroll"
        ? btn("Payslip", "printer", () =>
            printDoc(
              "Payslip",
              nameOf("staff", x.person) +
                " • " +
                esc(x.month) +
                "<h2>" +
                money(net(x)) +
                "<p>Basic " +
                money(x.basic) +
                " • Allowances " +
                money(x.allowance) +
                " • Advance " +
                money(x.advance) +
                " • Deductions " +
                money(x.deduction) +
                " • Unpaid days " +
                N(x.unpaid || 0) +
                " (" +
                money(x.loss || 0) +
                ")</p>" +
                "</h2>",
            ),
          )
        : "") +
      (can(k) &&
      !(k === "staff" && x.inactive) &&
      !["users", "audit", "messages", "cards", "credits"].includes(k) &&
      (k !== "leaves" || admin())
        ? btn("", "pencil", () => edit(k, x))
        : "") +
      "</div>",
  ]);
  return (
    "<section class=card><div class=bar>" +
    searchBox() +
    extraButtons(k) +
    filters +
    (admin() && ["staff", "students"].includes(k)
      ? btn("Import", "upload", () => importRows(k))
      : "") +
    (admin() && k === "classes" ? btn("Promote", "arrow-up", promote) : "") +
    (can(k) && !["audit", "messages"].includes(k)
      ? btn(
          k === "students" ? "Add student" : "Add",
          "plus",
          () => edit(k),
          "primary",
        )
      : "") +
    "</div>" +
    table([...cols, "Actions"], data) +
    "</section>"
  );
}
function net(x) {
  return (
    x.net ??
    +get("staff", x.person).salary + x.allowance - x.deduction - x.advance
  );
}
function promote() {
  form(
    "Promote",
    {
      from: ["From", classOpts()],
      group: ["To", classOpts()],
      held: ["Hold back? ", pairs("students"), "multiple"],
    },
    {},
    (x) =>
      save(
        "students",
        pupils()
          .filter((p) => p.group == x.from && !x.held.includes(p.id))
          .map((p) => ({ ...p, group: x.group })),
      ),
  );
}
async function switchSchool(id) {
  await api({ action: "switch", data: { id } });
  location.reload();
}
function searchBox() {
  return (
    '<input class=search placeholder="' +
    t("Search") +
    '" oninput="searchRows(this.value)">'
  );
}
function searchRows(q) {
  document
    .querySelectorAll("article tbody tr")
    .forEach(
      (r) =>
        (r.hidden = !r.textContent.toLowerCase().includes(q.toLowerCase())),
    );
}
function download(f) {
  return f?.url?.startsWith("data:")
    ? '<a download="' +
        esc(f.name) +
        '" href="' +
        esc(f.url) +
        '">' +
        esc(f.name) +
        "</a>"
    : "";
}
function individual(id, sub = "Daily") {
  return rate(
    list("attendance")
      .filter((x) => x.subject === sub && x.entries[id])
      .map((x) => x.entries[id]),
  );
}
function subjectsTable(id) {
  let subs = [
    ...new Set(
      list("attendance")
        .filter(
          (a) =>
            a.entries[id] && a.subject !== "Daily" && a.subject !== "Staff",
        )
        .map((a) => a.subject),
    ),
  ];
  return subs.length
    ? table(
        ["Subject", "Attendance"],
        subs.map((s) => [esc(s), N(individual(id, s)) + "%"]),
      )
    : "";
}
function profile(k, x) {
  let student = k === "students",
    marks = list("marks").filter((m) => m.student === x.id),
    bills = list("fees").filter((m) => m.student === x.id);
  popup(
    x.name,
    (x.photo?.url?.startsWith("data:image/")
      ? '<img width=80 src="' + esc(x.photo.url) + '">'
      : "") +
      "<p>" +
      [
        student ? nameOf("classes", x.group) : esc(x.job),
        esc(x.admission || x.qualification),
        esc(x.guardian),
        esc(x.phone),
        download(x.file),
        download(x.bform),
        download(x.certificate),
      ]
        .filter(Boolean)
        .join(" · ") +
      "</p><h3>" +
      t("Attendance") +
      " • " +
      N(individual(x.id, student ? "Daily" : "Staff")) +
      "%</h3>" +
      subjectsTable(x.id) +
      profileHistory(x, student) +
      table(
        ["Date", "Subject", "Status"],
        list("attendance")
          .filter((a) => a.entries[x.id])
          .slice(0, 6)
          .map((a) => [esc(a.date), esc(a.subject), badge(a.entries[x.id])]),
      ) +
      (student
        ? summary(x) +
          "<h3>" +
          t("Pending") +
          " • " +
          money(sum(bills, balance)) +
          "</h3>" +
          table(
            ["Month", "Total", "Pending"],
            bills.map((b) => [
              esc(b.month),
              money(b.amount),
              money(balance(b)),
            ]),
          ) +
          btn("Report card", "printer", () => reportCard(x)) +
          btn("ID card", "contact", () =>
            printDoc(
              "Student ID",
              (x.photo?.url?.startsWith("data:image/")
                ? '<img width=70 src="' + esc(x.photo.url) + '"> '
                : "") +
                esc(x.name) +
                " • " +
                esc(x.admission) +
                " • " +
                nameOf("classes", x.group) +
                '<br><img src="/qr/' +
                x.id +
                '">',
            ),
          ) +
          (admin()
            ? btn("Leaving certificate", "printer", () =>
                printDoc(
                  "School Leaving Certificate",
                  "This certifies that " +
                    esc(x.name) +
                    " attended " +
                    esc(cfg().name) +
                    " in " +
                    nameOf("classes", x.group) +
                    ".<p>Principal signature __________________</p>",
                ),
              )
            : "") +
          (D.notes
            ? btn("Notes", "plus", () => edit("notes", { student: x.id })) +
              list("notes")
                .filter((n) => n.student === x.id)
                .map((n) => "<p>" + esc(n.message) + "</p>")
                .join("")
            : "")
        : schedule(x.id) +
          table(
            ["Leave", "Status"],
            list("leaves")
              .filter((a) => a.person === x.id)
              .map((a) => [esc(a.type), badge(a.status)]),
          )),
  );
}
function lesson(x) {
  let subs = list("submissions").filter((a) => a.lesson === x.id);
  popup(
    x.title,
    "<p>" +
      esc(x.message).replaceAll("\n", "<br>") +
      "</p>" +
      download(x.file) +
      (x.link && /^https?:\/\//.test(x.link)
        ? '<a target=_blank rel=noopener href="' +
          esc(x.link) +
          '"> Join class</a>'
        : "") +
      (["Assignment", "Quiz"].includes(x.type)
        ? table(
            ["Student", "Answer", "Feedback"],
            subs.map((a) => [
              nameOf("students", a.student),
              esc(a.answer) + download(a.file),
              esc(a.feedback) +
                (can("lessons")
                  ? btn("Review", "", () =>
                      form("Review", { feedback: "Feedback" }, a, (y) =>
                        save("submissions", y),
                      ),
                    )
                  : ""),
            ]),
          ) +
          (D.me.role === "Student" && !subs.length
            ? btn(
                "Submit assignment",
                "upload",
                () =>
                  form(
                    "Assignment",
                    {
                      answer: [
                        x.type === "Quiz" ? "One answer per line" : "Answer",
                        "textarea",
                      ],
                      file: ["Attachment?", "file"],
                    },
                    { student: list("students")[0].id, lesson: x.id },
                    (y) => save("submissions", y),
                  ),
                "primary",
              )
            : "")
        : ""),
  );
}
function schedule(id) {
  return table(
    ["Day", "Time", "Class", "Subject"],
    list("timetable")
      .filter((x) => !id || x.teacher === id)
      .map((x) => [
        esc(x.day),
        esc(x.time),
        nameOf("classes", x.group),
        esc(x.subject),
      ]),
  );
}
function classSelect(all = true) {
  return select(
    [...(all ? [["", "All classes"]] : []), ...classOpts()],
    group,
    (v) => {
      group = v;
      subject = "Daily";
      render();
    },
  );
}
function attendance() {
  let staff = view === "staff" || D.me.role === "Staff",
    write = admin() || (D.me.role === "Teacher" && !staff);
  if (!staff && !group && write) group = classes()[0]?.id;
  let subs = [
      ...new Set([
        "Daily",
        ...subjects(),
        ...list("timetable")
          .filter((t) => t.group == group && t.period)
          .map((t) => t.subject + " • " + t.period),
      ]),
    ],
    sub = staff ? "Staff" : subject,
    a = att(date, sub),
    rows = staff
      ? activeStaff()
      : pupils().filter((p) => !group || p.group == group);
  return (
    "<section class=card><div class=bar>" +
    (admin()
      ? select(
          ["Students", "Teachers & Staff"],
          staff ? "Teachers & Staff" : "Students",
          (v) => go(page, v === "Students" ? "" : "staff"),
        )
      : "") +
    (!staff
      ? classSelect(!write) +
        select(subs, subject, (v) => {
          subject = v;
          render();
        })
      : "") +
    '<input type=date value="' +
    esc(date) +
    '" onchange="date=this.value;render()">' +
    (write
      ? btn("All present", "check-check", () =>
          document
            .querySelectorAll(".entry select")
            .forEach((s) => (s.value = "Present")),
        ) +
        btn(
          "Save attendance",
          "save",
          () => {
            let entries = Object.fromEntries(
              [...document.querySelectorAll(".entry")].map((e) => [
                e.dataset.id,
                e.firstChild.value,
              ]),
            );
            if (Object.values(entries).includes(""))
              throw Error("Select a status for everyone");
            let x = { date, subject: sub, entries };
            if (rows.some((p) => a[p.id] && a[p.id] !== entries[p.id]))
              form("Correction", { reason: "Reason" }, x, (y) => save(page, y));
            else save(page, x);
          },
          "primary",
        )
      : "") +
    "</div>" +
    table(
      ["Name", "Status", "Overall"],
      rows.map((p) => [
        person(p.name),
        write
          ? '<span class=entry data-id="' +
            p.id +
            '">' +
            select([["", "—"], ...statuses], a[p.id], () => {}) +
            "</span>"
          : badge(a[p.id] || "—"),
        N(individual(p.id, sub)) + "%",
      ]),
    ) +
    "</section>"
  );
}
function subjects() {
  return [
    ...new Set(
      classes()
        .filter((x) => !group || x.id == group)
        .flatMap((x) =>
          [
            ...(x.subjects || "").split(","),
            ...(x.optional || "").split(","),
            ...list("timetable")
              .filter((a) => a.group === x.id)
              .map((a) => a.subject),
          ]
            .map((s) => s.trim())
            .filter(
              (s) =>
                s &&
                s !== "Break" &&
                (D.me.role !== "Teacher" ||
                  x.teacher === D.me.person ||
                  list("timetable").some(
                    (a) =>
                      a.group === x.id &&
                      a.subject === s &&
                      [a.teacher, a.substitute].includes(D.me.person),
                  )),
            ),
        ),
    ),
  ];
}

function voucher() {
  form(
    "New voucher",
    {
      scope: ["Class", [["", "All classes"], ...classOpts()]],
      student: [
        "Student",
        [
          ["", "All selected students"],
          ...pupils().map((x) => [x.id, x.name + " • " + x.admission]),
        ],
      ],
      month: ["Month", "month"],
      head: "Fee head",
      repeat: ["Number of months", "number"],
      amount: ["Amount (blank for class fee)?", "number"],
      due: ["Due date", "date"],
    },
    {
      head: "Tuition",
      repeat: 1,
      due:
        D.today.slice(0, 8) + String(Math.min(28, cfg().due)).padStart(2, "0"),
    },
    (x) => {
      let rows = pupils()
        .filter(
          (p) =>
            (!x.scope || p.group == x.scope) &&
            (!x.student || p.id === x.student),
        )
        .flatMap((p) => makeBills(p, x));
      if (!rows.length) throw Error("Check class and student");
      return save("fees", rows);
    },
  );
}
function fees() {
  let history = view === "payments",
    rows = list(history ? "payments" : "fees").filter(
      (x) =>
        (!group || get("students", x.student).group == group) &&
        (!filter || filter === "All" || state(x) === filter),
    );
  return (
    "<section class=card><div class=bar>" +
    select(["Vouchers", "Payments"], history ? "Payments" : "Vouchers", (v) =>
      go("fees", v === "Payments" ? "payments" : ""),
    ) +
    classSelect() +
    searchBox() +
    (!history
      ? select(["All", "Pending", "Paid", "Overdue"], filter, (v) => {
          filter = v;
          render();
        }) + (family() ? "" : btn("New voucher", "plus", voucher, "primary"))
      : "") +
    "</div><p>" +
    money(sum(rows.filter((x) => !x.reversed))) +
    " " +
    t("Total") +
    (history
      ? " • " +
        money(sum(rows.filter((x) => !x.reversed && x.date === D.today))) +
        " today"
      : " • " + money(sum(rows, balance)) + " " + t("Pending")) +
    "</p>" +
    table(
      history
        ? ["Student", "Date", "Method", "Amount", "Cashier", "Actions"]
        : [
            "Student",
            "Class",
            "Month",
            "Due",
            "Amount",
            "Pending",
            "Status",
            "Actions",
          ],
      rows.map((x) => {
        let p = get("students", x.student),
          print = btn("", "printer", () => slip(x, history));
        return history
          ? [
              person(p.name),
              esc(x.date),
              esc(x.method),
              money(x.amount),
              esc(x.by),
              x.reversed
                ? badge("Reversed")
                : print +
                  (family()
                    ? ""
                    : btn("Reverse", "", () =>
                        form("Reverse payment", { reason: "Reason" }, x, (y) =>
                          save("payments", y),
                        ),
                      )),
            ]
          : [
              person(p.name),
              nameOf("classes", p.group),
              esc(x.month),
              esc(x.due),
              money(x.amount),
              money(balance(x)),
              badge(state(x)),
              print +
                billButtons(x) +
                (!family() && balance(x) > 0
                  ? btn(
                      "Collect",
                      "",
                      () =>
                        form(
                          "Collect payment",
                          {
                            amount: ["Amount", "number"],
                            method: [
                              "Method",
                              [
                                "Cash",
                                "Bank",
                                "JazzCash",
                                "Easypaisa",
                                "Advance",
                              ],
                            ],
                          },
                          { bill: x.id, amount: balance(x) },
                          (y) => save("payments", y),
                        ),
                      "primary",
                    )
                  : ""),
            ];
      }),
    ) +
    "</section>"
  );
}
function slip(x, history) {
  let p = get("students", x.student),
    b = history ? get("fees", x.bill) : x;
  printDoc(
    history ? "Receipt" : "Fee voucher",
    (history ? ["Receipt"] : ["Student", "Bank", "School"])
      .map(
        (label) =>
          '<div class=copy><img style="float:right" src="/qr/' +
          b.id +
          '"><b>' +
          label +
          " #" +
          x.id +
          "</b><p>" +
          esc(p.name) +
          " • " +
          esc(p.admission) +
          " • " +
          nameOf("classes", p.group) +
          "</p>" +
          esc(b.head) +
          " • Discount " +
          money(b.discount || 0) +
          " • Late " +
          money(b.fine || 0) +
          " • " +
          esc(b.month) +
          " • " +
          money(x.amount) +
          "<p>" +
          (history
            ? esc(x.date) + " • " + esc(x.method)
            : "Due " +
              esc(x.due) +
              " • " +
              money(balance(b)) +
              " outstanding • " +
              esc(cfg().bank)) +
          "</p></div>",
      )
      .join(""),
  );
}
async function uploadMarks(rows, total) {
  let w = await workbook(),
    sheet = w.addWorksheet("Marks");
  sheet.addRow(["Admission", "Student", "Marks"]);
  rows.forEach((p) => sheet.addRow([p.admission, p.name, ""]));
  sheet.columns.forEach((c) => (c.width = 22));
  popup(
    "Import",
    btn("Excel template", "download", async () =>
      downloadBlob(await w.xlsx.writeBuffer(), "marks.xlsx"),
    ) + '<input type=file accept=".xlsx"><div id=preview></div>',
  );
  $("dialog input").onchange = async (e) => {
    let book = await workbook();
    await book.xlsx.load(await e.target.files[0].arrayBuffer());
    let values = book.worksheets[0].getSheetValues().slice(2),
      seen = new Set(),
      invalid = [],
      entries = [];
    values.forEach((r, i) => {
      if (r[3] == null || r[3] === "") return;
      let p = rows.find((x) => x.admission === String(r[1])),
        score = Number(r[3]);
      if (
        !p ||
        seen.has(p.id) ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > total
      )
        invalid.push(i + 2);
      else {
        seen.add(p.id);
        entries.push([p, score]);
      }
    });
    $("#preview").innerHTML =
      (invalid.length
        ? "Check rows " + invalid.join(", ")
        : btn(
            "Use " + entries.length + " scores",
            "check",
            () => {
              entries.forEach(([p, v]) => ($("#score" + p.id).value = v));
              modal.close();
              msg("Review and save marks");
            },
            "primary",
          )) +
      table(
        ["Student", "Marks"],
        entries.map(([p, v]) => [esc(p.name), v]),
      );
    draw();
  };
}
function marks() {
  if (!group) group = classes()[0]?.id;
  if (subject === "Daily") subject = subjects()[0] || "English";
  let rows = pupils().filter((p) => p.group == group),
    scheduled = list("exams").filter((x) => x.group == group),
    old = list("marks").filter(
      (x) => x.exam === exam && x.subject === subject && x.group == group,
    ),
    total =
      scheduled.find((x) => x.exam === exam && x.subject === subject)?.total ||
      old[0]?.total ||
      100;
  if (family())
    return (
      list("students")
        .map(
          (p) =>
            "<section class=card>" +
            heading(
              p.name,
              btn("Report card", "printer", () => reportCard(p)),
            ) +
            results(list("marks").filter((x) => x.student === p.id)) +
            "</section>",
        )
        .join("") + dateSheet(list("exams"))
    );
  let saveMarks = () => {
    let data = rows
      .map((p) => ({
        student: p.id,
        group: p.group,
        exam,
        subject,
        total: +$("#total").value,
        outcome: $("#outcome" + p.id).value,
        remarks: $("#remark" + p.id).value,
        score:
          $("#outcome" + p.id).value === "Scored"
            ? $("#score" + p.id).value
            : "0",
        locked: $("#lock")?.checked || false,
        date: D.today,
      }))
      .filter((x) => x.score !== "")
      .map((x) => ({ ...x, score: +x.score }));
    if (!data.length) throw Error("Enter marks");
    return save("marks", data);
  };
  return (
    "<section class=card><div class=bar>" +
    classSelect(false) +
    select(
      [
        ...new Set([
          "Mid-term",
          "Final",
          "Monthly",
          ...scheduled.map((x) => x.exam),
        ]),
      ],
      exam,
      (v) => {
        exam = v;
        render();
      },
    ) +
    select(subjects(), subject, (v) => {
      subject = v;
      render();
    }) +
    ' Total <input id=total type=number value="' +
    esc(total) +
    '">' +
    (admin()
      ? "<span><input type=checkbox id=lock " +
        (old.some((x) => x.locked) ? "checked" : "") +
        "> Lock marks</span>" +
        btn("Schedule", "plus", () =>
          edit("exams", { group, subject, exam, total }),
        )
      : "") +
    btn("Class cards", "printer", () =>
      printDoc(t("Report card"), rows.map(cardHTML).join("")),
    ) +
    btn("Import", "upload", () => uploadMarks(rows, +$("#total").value)) +
    btn("Save marks", "save", saveMarks, "primary") +
    "</div>" +
    table(
      ["Student", "Marks", "Grade", "Status", "Remarks", "Result"],
      rows.map((p) => {
        let x = old.find((m) => m.student === p.id);
        return [
          person(p.name),
          "<input type=number min=0 id=score" +
            p.id +
            ' value="' +
            esc(x?.score) +
            '">',
          x ? esc(grade((x.score * 100) / x.total, x.pass)) : "—",
          select(
            ["Scored", "Absent", "Leave", "Exempt"],
            x?.outcome,
            () => {},
          ).replace("<select", "<select id=outcome" + p.id),
          "<input id=remark" + p.id + ' value="' + esc(x?.remarks) + '">',
          btn("Report card", "printer", () => reportCard(p)),
        ];
      }),
    ) +
    "</section>" +
    dateSheet(scheduled)
  );
}
function dateSheet(a) {
  return (
    "<section class=card>" +
    heading("Exam Schedule") +
    table(
      ["Exam", "Subject", "Date"],
      a.map((x) => [esc(x.exam), esc(x.subject), esc(x.date)]),
    ) +
    "</section>"
  );
}
let fromDate = "",
  toDate = "";
function reports() {
  const inRange = (d) =>
    (!fromDate || d >= fromDate) && (!toDate || d <= toDate);
  let period = ["attendance", "payments", "marks"].includes(view);
  let dates = period
    ? '<label>From<input type="date" value="' +
      esc(fromDate) +
      '" onchange="fromDate=this.value;render()"></label><label>To<input type="date" value="' +
      esc(toDate) +
      '" onchange="toDate=this.value;render()"></label>'
    : "";
  let choices = [
    "students",
    "classes",
    "staff",
    "attendance",
    "fees",
    "payments",
    "marks",
    "payroll",
  ].filter(
    (k) => D[k] && (admin() || !D.me.restrictions?.[k]?.includes("export")),
  );
  if (!choices.includes(view)) view = choices[0];
  let sub = view === "attendance" ? subject : "Daily",
    rows = list(view).filter(
      (x) =>
        (!period || inRange(x.date)) &&
        (view === "attendance" ||
          !group ||
          x.group == group ||
          get("students", x.student).group == group),
    );
  let content =
    view === "attendance"
      ? table(
          [
            "Name",
            "Present",
            "Absent",
            "Late",
            "Leave",
            "Half day",
            "Early leave",
            "Attendance",
          ],
          (sub === "Staff"
            ? list("staff")
            : pupils().filter((x) => !group || x.group == group)
          ).map((p) => {
            let a = rows
              .filter((x) => x.subject === sub)
              .map((x) => x.entries[p.id])
              .filter(Boolean);
            return [
              esc(p.name),
              a.filter((v) => v === "Present").length,
              a.filter((v) => v === "Absent").length,
              ...["Late", "Leave", "Half day", "Early leave"].map(
                (s) => a.filter((v) => v === s).length,
              ),
              N(rate(a)) + "%",
            ];
          }),
        )
      : view === "classes"
        ? table(
            ["Class", "Teacher", "Total Students"],
            classes().map((c) => [
              esc(c.name),
              nameOf("staff", c.teacher),
              pupils().filter((p) => p.group === c.id).length,
            ]),
          )
        : view === "marks"
          ? table(
              ["Student", "Class", "Exam", "Subject", "Marks", "Grade"],
              rows.map((m) => [
                nameOf("students", m.student),
                nameOf("classes", m.group),
                esc(m.exam),
                esc(m.subject),
                m.outcome && m.outcome !== "Scored"
                  ? esc(m.outcome)
                  : N(m.score) + " / " + N(m.total),
                ["Leave", "Exempt"].includes(m.outcome)
                  ? "—"
                  : grade((m.score * 100) / m.total, m.pass),
              ]),
            )
          : null;
  if (view === "marks") {
    rows = rows.filter((x) => !["Exempt", "Leave"].includes(x.outcome));
    let subjects = [...new Set(rows.map((x) => x.subject))];
    content =
      table(
        ["Subject", "Highest", "Average", "Pass %"],
        subjects.map((s) => {
          let a = rows
            .filter((x) => x.subject === s)
            .map((x) => (100 * x.score) / x.total);
          return [
            esc(s),
            N(Math.max(...a)) + "%",
            N(sum(a, (x) => x) / a.length) + "%",
            N(
              (100 *
                rows.filter(
                  (x) => x.subject === s && (100 * x.score) / x.total >= x.pass,
                ).length) /
                a.length,
            ) + "%",
          ];
        }),
      ) +
      "<br>" +
      content;
  }
  if (!content) {
    let keys = Object.keys(rows[0] || {}).filter(
      (k) => !["photo", "bform", "certificate", "file", "id"].includes(k),
    );
    if (view === "fees") keys.push("balance");
    content = table(
      keys,
      rows.map((x) =>
        keys.map((k) =>
          k === "balance"
            ? money(balance(x))
            : ["student", "person", "group"].includes(k)
              ? nameOf(
                  { student: "students", person: "staff", group: "classes" }[k],
                  x[k],
                )
              : esc(x[k]),
        ),
      ),
    );
  }
  if (view === "payments")
    content =
      table(
        ["Cashier", "Total"],
        [...new Set(rows.map((a) => a.by))].map((by) => [
          esc(by),
          money(sum(rows.filter((p) => !p.reversed && p.by === by))),
        ]),
      ) + content;
  if (view === "payments")
    content =
      "<p>" +
      t("Total") +
      " " +
      money(sum(rows.filter((x) => !x.reversed))) +
      "</p>" +
      content;
  return (
    "<section class=card><div class=bar>" +
    select(
      choices.map((k) => [k, names[k]]),
      view,
      (v) => go("reports", v),
    ) +
    searchBox() +
    dates +
    (D.classes && !["staff", "payroll", "classes"].includes(view)
      ? classSelect()
      : "") +
    (view === "attendance"
      ? select(
          [
            ...new Set([
              "Daily",
              ...subjects(),
              ...list("attendance")
                .map((a) => a.subject)
                .filter((a) => a !== "Staff"),
              ...(D.staff ? ["Staff"] : []),
            ]),
          ],
          subject,
          (v) => {
            subject = v;
            render();
          },
        )
      : "") +
    "</div>" +
    content +
    "</section>"
  );
}
function exportsUI() {
  if (D.me.restrictions?.[page]?.includes("export") && !admin()) return "";
  return (
    btn("Excel", "download", excel) +
    btn("Print", "printer", () =>
      printDoc(
        t(names[page]),
        [...document.querySelectorAll("article table")]
          .map((x) => x.outerHTML)
          .join(""),
      ),
    )
  );
}
function printDoc(title, body) {
  if (modal.open) {
    modal.close();
    window.addEventListener("afterprint", () => modal.showModal(), {
      once: true,
    });
  }
  let c = cfg();
  $("#paper").innerHTML =
    (c.photo?.url?.startsWith("data:image/")
      ? '<img width=60 src="' + esc(c.photo.url) + '">'
      : "") +
    "<h2>" +
    esc(c.name) +
    "</h2>" +
    esc(c.header) +
    " " +
    esc(c.address) +
    " " +
    esc(c.phone) +
    "<h1>" +
    esc(title) +
    "</h1>" +
    body +
    "<p>" +
    esc(c.footer) +
    "</p>";
  Promise.all(
    [...document.querySelectorAll("#paper img")].map((x) =>
      x.decode().catch(() => {}),
    ),
  ).then(() => window.print());
}
function downloadBlob(data, name) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
async function workbook() {
  if (!window.ExcelJS)
    await new Promise((resolve) => {
      let s = document.createElement("script");
      s.src = "/excel.js";
      s.onload = resolve;
      document.head.append(s);
    });
  return new ExcelJS.Workbook();
}
async function excel(template) {
  let w = await workbook(),
    sheet = w.addWorksheet("EduCore");
  if (Array.isArray(template)) sheet.addRow(template);
  else
    document
      .querySelectorAll("article tr:not([hidden])")
      .forEach((r) =>
        sheet.addRow(
          [...r.cells].map(
            (c) => c.querySelector("select,input")?.value ?? c.innerText,
          ),
        ),
      );
  sheet.columns.forEach((c) => (c.width = 22));
  sheet.getRow(1).font = { bold: true };
  downloadBlob(await w.xlsx.writeBuffer(), page + ".xlsx");
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("aside,.mobile"))
    document.querySelector("aside.open")?.classList.remove("open");
});
Object.assign(tr, {
  Saved: "محفوظ ہو گیا",
  "Birth date": "تاریخ پیدائش",
  "Previous school": "سابقہ اسکول",
  Photo: "تصویر",
  Document: "دستاویز",
  Role: "کردار",
  "Joining date": "تاریخ تقرری",
  Title: "عنوان",
  Message: "پیغام",
  Type: "قسم",
  Day: "دن",
  Time: "وقت",
  Exam: "امتحان",
  All: "سب",
  Vouchers: "چالان",
  Month: "مہینہ",
  Due: "آخری تاریخ",
  Pass: "کامیاب",
  Fail: "ناکام",
  Cashier: "کیشئر",
  "New voucher": "نیا چالان",
  Collect: "وصول کریں",
  Reason: "وجہ",
  Overall: "مجموعی",
  "Half day": "نصف دن",
  "Early leave": "جلد روانگی",
  Schedule: "شیڈول",
  "ID card": "شناختی کارڈ",
  Import: "درآمد",
  Open: "کھولیں",
  "Submit assignment": "اسائنمنٹ جمع کریں",
  Answer: "جواب",
  Feedback: "رائے",
  Left: "اسکول چھوڑ دیا",
  Suspended: "معطل",
  "Low attendance": "کم حاضری",
  From: "سے",
  To: "تک",
  Email: "ای میل",
  Password: "پاس ورڈ",
  Address: "پتہ",
  Promote: "ترقی",
  Review: "جائزہ",
  Qualification: "تعلیم",
  Teacher: "استاد",
  "Monthly fee": "ماہانہ فیس",
  "Student ID": "طالب علم کارڈ",
  Instructions: "ہدایات",
  "Due date": "آخری تاریخ",
  "Staff member": "عملہ",
  "Leave type": "چھٹی کی قسم",
  Start: "آغاز",
  End: "اختتام",
  Approved: "منظور",
  Rejected: "مسترد",
  Children: "بچے",
});
