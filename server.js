import express from "express";
import { DatabaseSync, backup } from "node:sqlite";
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import QR from "qrcode";
process.env.TZ = "Asia/Karachi";
const hosted = process.env.RENDER === "true";
if (hosted && (!process.env.OWNER_EMAIL || !process.env.OWNER_HASH?.match(/^[a-f0-9]{40}:[a-f0-9]{128}$/))) {
  throw Error("Set OWNER_EMAIL and OWNER_HASH before deploying");
}
const app = express(),
  dir =
    process.env.DATA_DIR ||
    (process.env.OWNER_EMAIL ? "data/private" : "data/demo"),
  day = (offset = 0) => {
    let d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toLocaleDateString("sv-SE");
  },
  token = () => randomBytes(20).toString("hex");
fs.mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(dir + "/school.db"),
  run = (s, ...v) => db.prepare(s).run(...v),
  all = (s, ...v) => db.prepare(s).all(...v),
  one = (...args) => all(...args)[0];
db.exec(`CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY,school INTEGER,kind TEXT,json TEXT);
CREATE INDEX IF NOT EXISTS scope ON records(school,kind);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,school INTEGER,email TEXT UNIQUE,hash TEXT,json TEXT);
CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY,uid INTEGER,expires INTEGER,acting INTEGER)`);
const records = (s, k) =>
  all(
    "select id,json from records where school=? and kind=? order by id desc",
    s,
    k,
  ).map(unpack);
function unpack({ json, id, ...rest }) {
  return { ...JSON.parse(json), ...rest, id };
}
function save(s, k, { id, ...obj }) {
  if (id) {
    if (
      !run(
        "update records set json=? where school=? and kind=? and id=?",
        JSON.stringify(obj),
        s,
        k,
        id,
      ).changes
    )
      throw Error("Record unavailable");
    return id;
  }
  return run(
    "insert into records(school,kind,json) values(?,?,?)",
    s,
    k,
    JSON.stringify(obj),
  ).lastInsertRowid;
}
function user(s, email, password, profile) {
  if (!email || password?.length < 8 || !password)
    throw Error("Enter an email and at least 8 password characters");
  const salt = token();
  run(
    "insert into users(school,email,hash,json) values(?,?,?,?)",
    s,
    email.trim().toLowerCase(),
    salt + ":" + scryptSync(password, salt, 64).toString("hex"),
    JSON.stringify(profile),
  );
}
function school({ email, password, admin, ...info }) {
  if (!info.name || !admin || !info.limit) throw Error("Check school details");
  let s = save(0, "schools", {
    status: "Trial",
    limit: 350,
    expiry: day(30),
    plan: "Starter",
    ...info,
  });
  user(s, email, password, { name: admin, role: "Admin" });
  save(s, "settings", {
    name: info.name,
    address: info.city,
    phone: info.phone,
    session: "2026–27",
    pass: 40,
    late: 0,
    due: 10,
    cutoff: "08:15",
    lock: 3,
  });
  return s;
}
function transaction(fn) {
  db.exec("BEGIN");
  try {
    let result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
if (!one("select id from users"))
  transaction(() => {
    if (process.env.OWNER_EMAIL) {
      if (hosted) {
        run("insert into users(school,email,hash,json) values(0,?,?,?)",
          process.env.OWNER_EMAIL.trim().toLowerCase(), process.env.OWNER_HASH,
          JSON.stringify({name:"Platform Owner",role:"Owner"}));
        return;
      }
      if (!process.env.OWNER_PASSWORD || process.env.OWNER_PASSWORD.length < 12)
        throw Error("Set OWNER_PASSWORD with 12+ characters");
      user(0, process.env.OWNER_EMAIL, process.env.OWNER_PASSWORD, {
        name: "Platform Owner",
        role: "Owner",
      });
      return;
    }
    let password = "EduDemo26",
      s = school({
        limit: 350,
        name: "Greenfield School",
        city: "Lahore",
        phone: "042 5550123",
        status: "Active",
        expiry: day(365),
        email: "admin@demo.pk",
        admin: "Ayesha Khan",
        password,
      });
    user(0, "owner@demo.pk", password, {
      name: "Platform Owner",
      role: "Owner",
    });
    let names =
      "Ahmed Ali,Hira Malik,Saad Khan,Alina Noor,Zain Abbas,Rabia Aziz,Umar Tariq,Maria Asif,Hasan Javed,Iqra Ahmed,Bilal Shah,Sara Rehman,Omar Iqbal,Sana Saeed,Ahmed Raza,Mehak Aziz".split(
        ",",
      );
    user(s, "accountant@demo.pk", password, {
      name: "Tahir Ahmad",
      role: "Accountant",
    });
    user(s, "staff@demo.pk", password, {
      name: "Faraz Mir",
      role: "Staff",
      person: save(s, "staff", {
        name: "Faraz Mir",
        job: "Clerk",
        salary: 25000,
      }),
    });
    let subjects = ["English", "Mathematics", "Science", "Urdu"];
    names.forEach((name, i) =>
      save(s, "staff", {
        name,
        job: "Teacher",
        joined: day(-350),
        salary: 35000,
        email: "faculty" + i + "@demo.pk",
      }),
    );
    const people = records(s, "staff").reverse().slice(1);
    for (let i = 0; i < 12; i++) {
      let group = save(s, "classes", {
        name: "Class " + (Math.floor(i / 2) + 1) + "-" + (i % 2 ? "B" : "A"),
        teacher: people[i].id,
        fee: 3500,
        subjects: subjects.join(", "),
      });
      save(s, "timetable", {
        group,
        day: "Monday",
        time: "08:30",
        subject: "English",
        teacher: people[i].id,
      });
      save(s, "lessons", {
        group,
        subject: "English",
        title: "My favourite place",
        message: "Write five sentences describing a place you enjoy visiting.",
        type: "Assignment",
        date: day(4),
      });
      if (!i)
        user(s, "teacher@demo.pk", password, {
          name: names[i],
          role: "Teacher",
          person: people[i].id,
        });
      for (let j = 0; j < 24; j++) {
        let n = i * 24 + j,
          name =
            "Zoya,Hamza,Ali,Fatima,Hassan,Maryam,Ahmad,Areeba,Usman,Ayesha,Zain,Hania,Ibrahim,Noor,Bilal,Mahnoor,Saad,Amna,Rayan,Alisha,Daniyal,Sara,Yusuf,Aiman".split(
              ",",
            )[j] +
            " " +
            "Khan,Malik,Ali,Ahmed,Raza,Abbas,Sheikh,Iqbal,Siddiqui,Mir,Shah,Saleem".split(
              ",",
            )[(i + j) % 12];
        let student = save(s, "students", {
          name,
          group,
          guardian: names[(i + j) % 16],
          phone: "0300123" + (4000 + n),
          status: "Active",
          admission: "GF-" + (1001 + n),
          joined: day(-90),
        });
        if (!n)
          for (let role of ["Student", "Parent"])
            user(s, role.toLowerCase() + "@demo.pk", password, {
              name: role == "Student" ? name : names[0],
              role,
              children: [student],
            });
        let bill = save(s, "fees", {
          student,
          amount: 3500,
          head: "Tuition",
          month: day().slice(0, 7),
          due: day(n < 250 ? 4 : -5),
        });
        if (n < 202)
          save(s, "payments", {
            bill,
            student,
            amount: 3500,
            date: day(-Math.floor((201 - n) / 9)),
            method: ["Cash", "Bank", "JazzCash", "Easypaisa"][n % 4],
            by: "Ayesha Khan",
          });
        save(s, "marks", {
          student,
          group,
          subject: "English",
          exam: "Mid-term",
          total: 100,
          score: 35 + ((n * 13) % 66),
          date: day(-15),
        });
      }
    }
    for (let offset = -29; offset <= 0; offset++) {
      let entries = {};
      records(s, "students").forEach(
        ({ id }, i) =>
          (entries[id] =
            (i * 37 + offset * 17 + 10000) % 100 <
            [87, 92, 89, 95, 92, 97, 94, 90, 93, 96][
              offset + 9 >= 0 ? offset + 9 : (offset + 30) % 10
            ]
              ? "Present"
              : "Absent"),
      );
      save(s, "attendance", { date: day(offset), subject: "Daily", entries });
    }
    [
      [
        "Annual sports day",
        "Inter-house competitions will begin at 9 AM on the school ground.",
        12,
      ],
      [
        "Parent-teacher meeting",
        "Parents can meet class teachers in their respective classrooms.",
        6,
      ],
      ["Winter break", "The school office will remain open until noon.", 3],
    ].forEach(([title, message, d]) =>
      save(s, "notices", { title, message, date: day(d) }),
    );
  });
async function snapshot() {
  const path = dir + "/" + day() + ".db";
  if (!fs.existsSync(path)) await backup(db, path);
}
snapshot();
setInterval(snapshot, 3600000).unref();
app.get("/healthz", (req,res) => {
  one("select id from users limit 1");
  res.json({ok:true});
});
app.use(express.static("public"));
for (let [url, file] of Object.entries({
  "icons.js": "lucide/dist/umd/lucide.min.js",
  "font.woff2":
    "@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  "excel.js": "exceljs/dist/exceljs.min.js",
}))
  app.get("/" + url, (req, res) =>
    res.sendFile(file, { root: "node_modules" }),
  );
const kinds =
  "settings classes students staff attendance fees payments marks notices leaves lessons submissions timetable payroll exams notes".split(
    " ",
  );
const failures = new Map();
app.post("/api", express.json({ limit: "14mb" }), (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    if (
      !req.is("application/json") ||
      (req.headers.origin &&
        new URL(req.headers.origin).host !== req.headers.host)
    )
      throw Error("Invalid request");
    let { action, k, data = {}, email, password } = req.body,
      key = req.headers.cookie?.match(/sid=(\w+)/)?.[1] || "";
    if (action === "login") {
      email = email.trim().toLowerCase();
      let attempts = failures.get(email) || [];
      attempts = attempts.filter((t) => Date.now() - t < 60000);
      if (attempts.length >= 6) throw Error("Please wait a minute");
      let row = one("select * from users where email=?", email),
        [salt, hash] = row?.hash.split(":") || [];
      if (
        !row ||
        !timingSafeEqual(
          scryptSync(password, salt, 64),
          Buffer.from(hash, "hex"),
        )
      ) {
        failures.set(email, [...attempts, Date.now()]);
        throw Error("Incorrect email or password");
      }
      failures.delete(email);
      key = token();
      run(
        "insert into sessions values(?,?,?,0)",
        key,
        row.id,
        Date.now() + 43200000,
      );
      res.cookie("sid", key, { httpOnly: true, sameSite: "strict", secure:hosted });
    }
    if (action === "logout") {
      run("delete from sessions where key=?", key);
      return res.clearCookie("sid").json({});
    }
    let row = one(
      "select users.id,email,school,json,acting from users join sessions on users.id=uid where key=? and expires>?",
      key,
      Date.now(),
    );
    if (!row)
      return res.json({
        login: true,
        demo:
          !!one(
            "select id from users where school=0 and email='owner@demo.pk'",
          ) && !process.env.OWNER_EMAIL,
      });
    let me = unpack(row),
      s = me.acting || me.school,
      owner = me.role === "Owner",
      role = me.acting ? "Admin" : me.role,
      admin = role === "Admin",
      teacher = role === "Teacher",
      family = ["Student", "Parent"].includes(role),
      finance = role === "Accountant";
    let get = (k) => records(s, k),
      find = (k, id) => get(k).find((x) => x.id === +id),
      audit = (action, detail) =>
        save(s, "audit", {
          by: me.email,
          date: new Date().toLocaleString("en-GB"),
          action,
          detail,
        });
    if (owner && action === "switch") {
      audit("Support", data.id);
      run("update sessions set acting=? where key=?", data.id, key);
      return res.json({ reload: true });
    }
    if (!s && owner) {
      if (action === "save")
        transaction(() => {
          if (k !== "schools") throw Error("Invalid module");
          if (data.id) save(0, "schools", data);
          else school(data);
          audit("School", data.name);
        });
      return res.json({
        me,
        schools: get("schools").map((x) => ({
          ...x,
          count: records(x.id, "students").length,
          users: one("select count(*) n from users where school=?", x.id).n,
        })),
        audit: get("audit"),
      });
    }
    let org = records(0, "schools").find((x) => x.id === s);
    if (
      !org ||
      (!owner &&
        (["Suspended", "Expired"].includes(org.status) || org.expiry < day()))
    )
      throw Error("School subscription inactive");
    let classes = get("classes"),
      students = get("students"),
      staff = get("staff"),
      settings = get("settings")[0];
    let groups = classes
      .filter((c) =>
        teacher
          ? c.teacher === me.person ||
            get("timetable").some(
              (t) => t.teacher === me.person && t.group === c.id,
            )
          : family
            ? students.some(
                (x) => x.group === c.id && me.children.includes(x.id),
              )
            : true,
      )
      .map((c) => c.id);
    let ids = students
      .filter((x) =>
        family
          ? me.children.includes(x.id)
          : teacher
            ? groups.includes(x.group)
            : true,
      )
      .map((x) => x.id);
    let allowed = admin
      ? kinds
      : finance
        ? ["settings", "students", "classes", "fees", "payments", "notices"]
        : role === "Staff"
          ? ["settings", "staff", "attendance", "leaves", "notices"]
          : [
              "settings",
              "classes",
              "students",
              "attendance",
              "marks",
              "exams",
              "notices",
              "lessons",
              "submissions",
              "timetable",
              ...(family ? ["fees", "payments"] : ["staff", "leaves", "notes"]),
            ];
    if (action === "save")
      transaction(() => {
        if (k === "users" && admin) {
          if (
            ["Teacher", "Staff"].includes(data.role) &&
            !staff.some((x) => x.id === data.person)
          )
            throw Error("Choose a staff member");
          if (
            ["Student", "Parent"].includes(data.role) &&
            (!data.children?.length ||
              (data.role === "Student" && data.children.length !== 1) ||
              data.children.some((id) => !ids.includes(id)))
          )
            throw Error("Select linked students");
          if (
            ![
              "Admin",
              "Accountant",
              "Teacher",
              "Staff",
              "Parent",
              "Student",
            ].includes(data.role)
          )
            throw Error("Invalid role");
          let { name, role, person, children = [] } = data;
          user(s, data.email, data.password, { name, role, person, children });
          audit("Account created", data.email);
          return;
        }
        let batch = Array.isArray(data) ? data : [data];
        if (
          !kinds.includes(k) ||
          !(
            admin ||
            (finance && ["fees", "payments"].includes(k)) ||
            (teacher &&
              [
                "attendance",
                "marks",
                "notes",
                "lessons",
                "submissions",
              ].includes(k)) ||
            (role === "Student" && k === "submissions") ||
            (["Teacher", "Staff"].includes(role) && k === "leaves")
          )
        )
          throw Error("Access denied");
        for (let x of batch) {
          if (
            !x ||
            typeof x !== "object" ||
            !Object.values(x).every(
              (v) => typeof v !== "string" || v.length < 20000,
            )
          )
            throw Error("Invalid record");
          if (k === "lessons" && (!groups.includes(x.group) || !x.title))
            throw Error("Choose a class");
          if (k === "notes" && !ids.includes(x.student))
            throw Error("Choose a student");
          if (k === "fees" && x.id) throw Error("Voucher edits disabled");
          if (
            k === "payroll" &&
            get(k).some(
              (v) =>
                v.person === x.person && v.month === x.month && v.id !== x.id,
            )
          )
            throw Error("Salary already generated");
          let old = x.id && find(k, x.id);
          if (x.id && !old) throw Error("Unknown record");
          if (
            (x.student && !ids.includes(x.student)) ||
            (x.group && !groups.includes(x.group))
          )
            throw Error("Invalid class or student");
          if (
            !admin &&
            old &&
            ((old.student && !ids.includes(old.student)) ||
              (old.group && !groups.includes(old.group)))
          )
            throw Error("Access denied");
          if (k === "students") {
            if (!x.name || !x.group) throw Error("Name and class required");
            if (!old && get(k).length >= org.limit)
              throw Error("Plan limit reached");
            x.admission ||= "ST-" + (1001 + get(k).length);
            if (
              get(k).some((a) => a.id !== x.id && a.admission === x.admission)
            )
              throw Error("Duplicate admission " + x.admission);
          }
          if (k === "attendance") {
            if (
              !/^\d{4}-\d{2}-\d{2}$/.test(x.date) ||
              !x.subject ||
              Object.values(x.entries).some(
                (v) =>
                  ![
                    "Present",
                    "Absent",
                    "Late",
                    "Leave",
                    "Half day",
                    "Early leave",
                  ].includes(v),
              )
            )
              throw Error("Check attendance values");
            let roster = x.subject === "Staff" ? staff.map((p) => p.id) : ids;
            if (
              !admin &&
              (x.subject === "Staff" || x.date < day(-settings.lock))
            )
              throw Error("Admin correction required");
            if (Object.keys(x.entries).some((id) => !roster.includes(+id)))
              throw Error("Invalid roster");
            old = get(k).find(
              (a) => a.date === x.date && a.subject === x.subject,
            );
            if (
              old &&
              Object.keys(x.entries).some(
                (id) => old.entries[id] && old.entries[id] !== x.entries[id],
              ) &&
              !x.reason
            )
              throw Error("Enter a correction reason");
            x = {
              ...x,
              id: old?.id,
              entries: { ...old?.entries, ...x.entries },
            };
          }
          if (k === "marks") {
            if (
              !students.some(
                (p) => p.id === x.student && p.group === x.group,
              ) ||
              !Number.isFinite(x.total) ||
              !Number.isFinite(x.score) ||
              !ids.includes(x.student) ||
              x.score < 0 ||
              x.score > x.total ||
              !(x.total > 0)
            )
              throw Error("Check marks");
            old = get(k).find(
              (a) =>
                a.student === x.student &&
                a.exam === x.exam &&
                a.subject === x.subject,
            );
            if (!admin && old?.locked) throw Error("Marks locked");
            x.id = old?.id;
            if (!admin) x.locked = false;
          }
          if (
            k === "fees" &&
            (!Number.isFinite(x.amount) ||
              !(x.amount > 0) ||
              !ids.includes(x.student) ||
              get(k).some(
                (a) =>
                  a.id !== x.id &&
                  a.student === x.student &&
                  a.month === x.month &&
                  a.head === x.head,
              ))
          )
            throw Error("Duplicate or invalid voucher");
          if (k === "payments") {
            if (old) {
              if (old.reversed || !x.reason)
                throw Error("Reversal reason required");
              x = { ...old, reversed: true, reason: x.reason };
            } else {
              let fee = find("fees", x.bill);
              if (
                !fee ||
                !Number.isFinite(x.amount) ||
                !(x.amount > 0) ||
                +x.amount +
                  get(k).reduce(
                    (n, p) =>
                      n + (!p.reversed && p.bill === x.bill ? +p.amount : 0),
                    0,
                  ) >
                  fee.amount
              )
                throw Error("Check outstanding balance");
              x = {
                amount: +x.amount,
                student: fee.student,
                bill: x.bill,
                date: day(),
                method: x.method,
                by: me.name,
              };
            }
          }
          if (
            k === "timetable" &&
            get(k).some(
              (a) =>
                a.id !== x.id &&
                a.day === x.day &&
                a.time === x.time &&
                (a.teacher === x.teacher || a.group === x.group),
            )
          )
            throw Error("Teacher or class already booked");
          if (k === "leaves" && !admin) {
            if (old) throw Error("Admin review required");
            x.person = me.person;
            x.status = "Pending";
          }
          if (k === "submissions" && !admin) {
            let l = find("lessons", x.lesson);
            if (
              !l ||
              !groups.includes(l.group) ||
              !ids.includes(x.student) ||
              (role === "Student" && old) ||
              (teacher && !old)
            )
              throw Error("Invalid submission");
            if (
              !teacher &&
              get(k).some(
                (v) => v.student === x.student && v.lesson === x.lesson,
              )
            )
              throw Error("Already submitted");
            x = teacher
              ? { ...old, feedback: x.feedback }
              : {
                  student: x.student,
                  lesson: l.id,
                  answer: x.answer,
                  file: x.file,
                  ...(l.type === "Quiz"
                    ? {
                        feedback:
                          String(x.answer).trim().toLowerCase() ===
                          String(l.solution).trim().toLowerCase()
                            ? "Correct • 1/1"
                            : "Incorrect • 0/1",
                      }
                    : {}),
                };
          }
          let id = save(s, k, x);
          audit(
            (old ? "Updated " : "Added ") + k,
            "#" +
              id +
              " " +
              (x.reason ||
                x.name ||
                x.title ||
                x.subject ||
                x.amount ||
                x.status ||
                ""),
          );
        }
      });
    let out = { me: { ...me, role }, today: day() };
    for (let t of allowed) {
      out[t] = get(t);
      if (finance && t === "students")
        out[t] = out[t].map(
          ({
            id,
            name,
            group,
            guardian,
            phone,
            admission,
            discount,
            status,
          }) => ({
            id,
            name,
            group,
            guardian,
            phone,
            admission,
            discount,
            status,
          }),
        );
      if (admin || finance) continue;
      if (family && t === "lessons")
        out[t] = out[t].map(({ solution, ...rest }) => rest);
      out[t] = out[t].filter(
        (a) =>
          (!a.student || ids.includes(a.student)) &&
          (!a.group || groups.includes(a.group)) &&
          (t !== "classes" || groups.includes(a.id)) &&
          (t !== "students" || (role !== "Staff" && ids.includes(a.id))) &&
          (t !== "staff" || a.id === me.person) &&
          (t !== "leaves" || a.person === me.person),
      );
      if (t === "attendance")
        out[t] = out[t].map((a) => ({
          ...a,
          entries: Object.fromEntries(
            Object.entries(a.entries).filter(([id]) =>
              a.subject === "Staff"
                ? +id === me.person
                : role !== "Staff" && ids.includes(+id),
            ),
          ),
        }));
    }
    if (!admin && out.timetable)
      out.timetable = out.timetable.map((x) => ({
        ...x,
        teacherName: staff.find((a) => a.id === x.teacher)?.name,
      }));
    if (admin) {
      out.users = all("select id,email,json from users where school=?", s).map(
        unpack,
      );
      out.audit = get("audit");
    }
    res.json(out);
  } catch (e) {
    res
      .status(400)
      .json({
        error: e.message.includes("UNIQUE")
          ? "Email already registered"
          : e.message,
      });
  }
});
app.get("/qr/:id", async (req, res) =>
  res.type("png").send(await QR.toBuffer(req.params.id.slice(0, 80))),
);
app.listen(process.env.PORT || 3000, hosted ? "0.0.0.0" : "127.0.0.1", () =>
  console.log("EduCore ready"),
);
