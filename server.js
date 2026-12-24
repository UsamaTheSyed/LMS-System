import { connect, current, withDatabase } from "./postgres.js";
import {
  schoolOps,
  staffDependencies,
  digest,
  newKey,
  enrich,
  ledger,
} from "./operations.js";
import express from "express";
import { DatabaseSync, backup } from "node:sqlite";
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import QR from "qrcode";
process.env.TZ = "Asia/Karachi";
const hosted = process.env.RENDER === "true";
if (
  hosted &&
  (!process.env.OWNER_EMAIL ||
    !process.env.OWNER_HASH?.match(/^[a-f0-9]{40}:[a-f0-9]{128}$/))
) {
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
if (hosted && !process.env.DATABASE_URL)
  throw Error("DATABASE_URL is required on Render");
const pool = process.env.DATABASE_URL
  ? await connect(process.env.DATABASE_URL, {
      email: process.env.OWNER_EMAIL,
      hash: process.env.OWNER_HASH,
    })
  : null;
if (!pool) fs.mkdirSync(dir, { recursive: true });
async function readAll(sql, ...args) {
  return current() ? current().query(sql, ...args) : all(sql, ...args);
}
async function readOne(...args) {
  return (await readAll(...args))[0];
}
async function execute(sql, ...args) {
  return current() ? current().query(sql, ...args) : run(sql, ...args);
}
function removeRecords(s, k, id) {
  if (current()) return current().remove(s, k, id);
  if (id)
    return run(
      "delete from records where school=? and kind=? and id=?",
      s,
      k,
      id,
    );
  return run("delete from records where school=? and kind=?", s, k);
}
function databaseRoute(handler) {
  return async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const result = await withDatabase(pool, () => handler(req, res));
      if (typeof result === "number") return res.sendStatus(result);
      res.json(result);
    } catch (error) {
      res.removeHeader("Set-Cookie");
      if (error.code === "23505" || error.message.includes("UNIQUE"))
        return res.status(400).json({ error: "Duplicate entry" });
      if (
        pool &&
        (error.code || /connection|timeout|server closed/i.test(error.message))
      ) {
        console.error("Database request failed", error.code || "connection");
        return res
          .status(503)
          .json({ error: "Database unavailable. Please retry." });
      }
      res.status(400).json({ error: error.message });
    }
  };
}

const db = pool ? null : new DatabaseSync(dir + "/school.db"),
  run = (s, ...v) =>
    current() ? current().pending.push([s, ...v]) : db.prepare(s).run(...v),
  all = (s, ...v) => db.prepare(s).all(...v),
  one = (...args) => all(...args)[0];
db?.exec(`CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY,school INTEGER,kind TEXT,json TEXT);
CREATE INDEX IF NOT EXISTS scope ON records(school,kind);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,school INTEGER,email TEXT UNIQUE,hash TEXT,json TEXT);
CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY,uid INTEGER,expires INTEGER,acting INTEGER)`);
const records = (s, k) =>
  current()
    ? current().records(s, k)
    : all(
        "select id,json from records where school=? and kind=? order by id desc",
        s,
        k,
      ).map(unpack);
function unpack({ json, id, ...rest }) {
  return { ...JSON.parse(json), ...rest, id };
}
function save(s, k, { id, ...obj }) {
  if (current()) return current().save(s, k, { id, ...obj });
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
  if (current()) return fn();
  db?.exec("BEGIN");
  try {
    let result = fn();
    db?.exec("COMMIT");
    return result;
  } catch (e) {
    db?.exec("ROLLBACK");
    throw e;
  }
}
if (!pool && !one("select id from users"))
  transaction(() => {
    if (process.env.OWNER_EMAIL) {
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
if (!pool) {
  snapshot();
  setInterval(snapshot, 3600000).unref();
}
app.get("/healthz", (req, res) =>
  res.json({ ok: true, database: pool ? "postgres" : "sqlite" }),
);
app.get("/readyz", async (req, res) => {
  try {
    if (pool) await pool.query("SELECT id FROM users LIMIT 1");
    else one("select id from users limit 1");
    res.json({ ok: true, database: pool ? "postgres" : "sqlite" });
  } catch {
    res.status(503).json({ ok: false });
  }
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

const extra =
  "campuses events cards devices taps gate archives structures credits reminders templates messages".split(
    " ",
  );
function operations(s) {
  const get = (k) => records(s, k);
  return schoolOps({
    get,
    put: (k, x) => save(s, k, x),
    today: day(),
    settings: get("settings")[0],
    remove: (k) => removeRecords(s, k),
  });
}
const active = (o) =>
  o && !["Suspended", "Expired"].includes(o.status) && o.expiry >= day();
app.post(
  "/reader/:school/:device",
  express.json({ limit: "8kb" }),
  databaseRoute(async (req, res) => {
    let s = Number(req.params.school);
    if (current()) {
      const reader = await readOne(
        "SELECT payload FROM records WHERE school=? AND id=? AND kind='devices'",
        s,
        Number(req.params.device),
      );
      if (
        !reader ||
        reader.payload.hash !== digest(req.headers.authorization || "")
      )
        return 403;
    }
    await current()?.load(s, 1);
    let device = records(s, "devices").find(
      (d) => d.id === Number(req.params.device),
    );
    if (
      !active(records(0, "schools").find((a) => a.id === s)) ||
      !device ||
      device.status !== "Active" ||
      digest(req.headers.authorization || "") !== device.hash
    )
      return 403;
    let data = transaction(() => {
      let tap = operations(s).tap(req.body, device);
      save(s, "audit", {
        date: day(),
        action: "Reader tap",
        by: device.name,
        detail: tap.status,
      });
      return tap;
    });
    return { status: data.status };
  }),
);
app.post(
  "/gateway/:school",
  express.json({ limit: "16kb" }),
  databaseRoute(async (req, res) => {
    let s = Number(req.params.school),
      { bill, amount, reference, method } = req.body;
    if (
      !process.env.GATEWAY_SECRET ||
      req.headers.authorization !== "Bearer " + process.env.GATEWAY_SECRET
    )
      return 403;
    await current()?.load(s, 1);
    if (
      !process.env.GATEWAY_SECRET ||
      req.headers.authorization !== "Bearer " + process.env.GATEWAY_SECRET ||
      !active(records(0, "schools").find((o) => o.id === s))
    )
      return 403;
    if (
      typeof reference !== "string" ||
      !reference.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !["JazzCash", "Easypaisa", "1Bill", "Bank"].includes(method)
    )
      return 400;
    let pays = records(s, "payments");
    if (pays.some((p) => p.reference === reference)) return { duplicate: true };
    let fee = ledger(records(s, "fees"), pays, day()).find(
      (f) => f.id === bill,
    );
    if (!fee || amount > fee.outstanding) return 409;
    transaction(() => {
      save(s, "payments", {
        bill,
        student: fee.student,
        amount,
        date: day(),
        reference,
        method,
        by: "Gateway",
      });
      save(s, "audit", {
        date: day(),
        action: "Payment",
        by: "Gateway",
        detail: reference,
      });
    });
    return { ok: true };
  }),
);
const kinds =
  "settings classes students staff attendance fees payments marks notices leaves lessons submissions timetable payroll exams notes".split(
    " ",
  );
kinds.push(...extra);
db?.exec(
  "create table if not exists activeRoles(sid TEXT PRIMARY KEY,role TEXT)",
);
function quizResult(key, answer) {
  const lines = (s) =>
    String(s)
      .trim()
      .toLowerCase()
      .split(/\r?\n/)
      .map((a) => a.trim());
  let solution = lines(key),
    answers = lines(answer),
    correct = solution.filter((a, i) => a && answers[i] === a).length;
  return (
    (correct === solution.length
      ? "Correct"
      : correct
        ? "Partial"
        : "Incorrect") +
    " • " +
    correct +
    "/" +
    solution.length
  );
}
const failures = new Map();
app.post(
  "/api",
  express.json({ limit: "14mb" }),
  databaseRoute(async (req, res) => {
    if (
      !req.is("application/json") ||
      (req.headers.origin &&
        new URL(req.headers.origin).host !== req.headers.host)
    )
      throw Error("Invalid request");
    let { action, k, data = {}, email, password } = req.body,
      key = req.headers.cookie?.match(/sid=(\w+)/)?.[1] || "";
    if (action === "login") {
      await execute("delete from sessions where expires<?", Date.now());
      await execute(
        "delete from activeRoles where sid not in (select key from sessions)",
      );
      email = email.trim().toLowerCase();
      let attempts = failures.get(email) || [];
      attempts = attempts.filter((t) => Date.now() - t < 60000);
      if (attempts.length >= 6) throw Error("Please wait a minute");
      let row = await readOne("select * from users where email=?", email),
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
      await execute(
        "insert into sessions values(?,?,?,0)",
        key,
        row.id,
        Date.now() + 43200000,
      );
      res.cookie("sid", key, {
        httpOnly: true,
        sameSite: "strict",
        secure: hosted,
      });
    }
    if (action === "logout") {
      await execute("delete from activeRoles where sid=?", key);
      await execute("delete from sessions where key=?", key);
      res.clearCookie("sid");
      return {};
    }
    let row = await readOne(
      "select users.id,email,school,json,acting from users join sessions on users.id=uid where key=? and expires>?",
      key,
      Date.now(),
    );
    if (!row)
      return {
        login: true,
        demo:
          !pool &&
          !!one(
            "select id from users where school=0 and email='owner@demo.pk'",
          ) &&
          !process.env.OWNER_EMAIL,
      };
    const selected = await readOne(
      "select role from activeRoles where sid=?",
      key,
    );
    let me = unpack(row),
      s = me.acting || me.school,
      owner = me.role === "Owner",
      roles = [me.role, ...(me.roles || [])],
      role = me.acting
        ? "Admin"
        : roles.includes(selected?.role)
          ? selected.role
          : me.role,
      admin = role === "Admin",
      teacher = role === "Teacher",
      family = ["Student", "Parent"].includes(role),
      finance = role === "Accountant";
    if (current()) {
      await current().load(
        s,
        action && action !== "login"
          ? Array.isArray(data)
            ? data.length || 1
            : 1
          : 0,
      );
    }
    let get = (k) => records(s, k),
      find = (k, id) => get(k).find((x) => x.id === +id),
      audit = (action, detail) =>
        save(s, "audit", {
          by: me.email,
          date: new Date().toLocaleString("en-GB"),
          action,
          detail,
        });
    if (me.disabled || (me.person && find("staff", me.person)?.inactive)) {
      run("delete from sessions where uid=?", me.id);
      throw Error("Account disabled");
    }
    if (action === "role" && !owner && roles.includes(data.role)) {
      run(
        "insert into activeRoles values(?,?) on conflict(sid) do update set role=excluded.role",
        key,
        data.role,
      );
      audit("Switched role", data.role);
      return { reload: true };
    }
    if (owner && action === "switch") {
      audit("Support", data.id);
      run("update sessions set acting=? where key=?", data.id, key);
      return { reload: true };
    }
    if (!s && owner) {
      if (action === "save")
        transaction(() => {
          if (k === "subscriptions" || k === "platform") {
            if (k === "subscriptions" && !find("schools", data.schoolId))
              throw Error("School unavailable");
            save(0, k, data);
            audit(k, data.name || data.amount);
            return;
          }
          if (k !== "schools") throw Error("Invalid module");
          if (data.id) save(0, "schools", data);
          else school(data);
          audit("School", data.name);
        });
      return {
        me,
        today: day(),
        platform: get("platform"),
        subscriptions: get("subscriptions"),
        schools: get("schools").map((x) => ({
          ...x,
          ...(current()
            ? current().stats.get(x.id) || { count: 0, users: 1 }
            : {
                count: records(x.id, "students").length,
                users: one("select count(*) n from users where school=?", x.id)
                  .n,
              }),
        })),
        audit: get("audit"),
      };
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
    const activeStaff = (id) => staff.some((p) => p.id === id && !p.inactive);
    if (action === "staffChange") {
      if (!admin) throw Error("Admin required");
      const { id, operation, name } = data;
      if (
        !Number.isSafeInteger(id) ||
        !["deactivate", "reactivate", "delete"].includes(operation)
      )
        throw Error("Invalid staff action");
      const linked = (
        await readAll("select id,json from users where school=?", s)
      )
        .map(unpack)
        .filter((u) => Number(u.person) === id);
      transaction(() => {
        const person = find("staff", id);
        if (!person || person.name !== name)
          throw Error("Staff record changed. Refresh and try again.");
        if (linked.some((u) => u.id === me.id))
          throw Error("You cannot remove your own staff profile.");
        if (operation === "delete") {
          const links = staffDependencies(get, id, linked);
          if (links.length)
            throw Error(
              "Cannot delete. Linked records: " + links.join(", ") + ".",
            );
          removeRecords(s, "staff", id);
        } else {
          const inactive = operation === "deactivate";
          if (!!person.inactive === inactive)
            throw Error("Status already changed. Refresh the staff list.");
          save(s, "staff", { ...person, inactive });
          if (inactive) {
            for (const u of linked)
              run("delete from sessions where uid=?", u.id);
          }
        }
        audit(
          {
            deactivate: "Deactivated staff",
            reactivate: "Reactivated staff",
            delete: "Deleted staff",
          }[operation],
          "#" + id + " " + person.name,
        );
      });
    }
    let ops = operations(s),
      onceKey,
      scanResult;
    if (
      req.body.scope &&
      req.body.scope !==
        ["pending", me.school, me.acting, me.id, role, settings.session].join(
          ":",
        )
    )
      throw Error("Queued record belongs to a different session");
    let restrictions = admin ? {} : me.restrictions || {};
    let may = (module, op) =>
      !restrictions[module]?.includes(op) &&
      !restrictions[module]?.includes("view");
    if (
      action === "rollover" ||
      action === "tap" ||
      action === "access" ||
      action === "erase"
    ) {
      if (!admin) throw Error("Admin required");
      const account =
        action === "access"
          ? await readOne(
              "select id,json from users where school=? and id=?",
              s,
              data.id,
            )
          : null;
      transaction(() => {
        if (action === "rollover") {
          ops.rollover(data);
          settings = get("settings")[0];
        }
        if (action === "tap") scanResult = ops.tap(data);
        if (action === "access") {
          if (!account || account.id === me.id)
            throw Error("Choose another account");
          let profile = JSON.parse(account.json);
          let roles = data.roles || [];
          if (
            roles.some(
              (r) =>
                ![
                  "Admin",
                  "Accountant",
                  "Teacher",
                  "Staff",
                  "Parent",
                  "Student",
                ].includes(r),
            )
          )
            throw Error("Invalid role");
          if (
            roles.some((r) => ["Teacher", "Staff"].includes(r)) &&
            !staff.some((a) => a.id === profile.person)
          )
            throw Error("Staff link required");
          if (roles.includes("Student") && profile.children?.length !== 1)
            throw Error("Student account requires exactly one child");
          if (
            roles.some((r) => ["Student", "Parent"].includes(r)) &&
            !profile.children?.length
          )
            throw Error("Student link required");
          run(
            "update users set json=? where id=?",
            JSON.stringify({
              ...profile,
              roles,
              disabled: !!data.disabled,
              restrictions: data.restrictions || {},
            }),
            data.id,
          );
          if (data.password) {
            if (data.password.length < 8)
              throw Error("Use at least 8 characters");
            let salt = token();
            run(
              "update users set hash=? where id=?",
              salt + ":" + scryptSync(data.password, salt, 64).toString("hex"),
              data.id,
            );
          }
          run("delete from sessions where uid=?", data.id);
        }
        if (action === "erase") {
          if (
            ![
              "events",
              "notices",
              "timetable",
              "structures",
              "templates",
              "notes",
              "lessons",
              "exams",
            ].includes(k) ||
            !find(k, data.id)
          )
            throw Error("Deletion restricted");
          if (
            k === "lessons" &&
            get("submissions").some((x) => x.lesson === data.id)
          )
            throw Error("Lesson contains submitted work");
          removeRecords(s, k, data.id);
        }
        audit(
          action + " " + (k || ""),
          data.session || data.id || scanResult?.status,
        );
      });
    }
    if (action === "send") {
      if (
        !admin ||
        !process.env.MESSAGE_URL?.startsWith("https://") ||
        !process.env.MESSAGE_TOKEN
      )
        throw Error("Configure the messaging connector first");
      let recipients = students.filter(
        (p) => data.ids.includes(p.id) && p.phone,
      );
      if (
        !recipients.length ||
        !data.message ||
        !["WhatsApp", "SMS"].includes(data.channel)
      )
        throw Error("Select recipients and a message");
      let payload = recipients.map((p) => ({
        to: p.phone,
        text: data.message
          .replaceAll("{name}", p.name)
          .replaceAll("{school}", settings.name),
      }));
      let log = {
        date: day(),
        channel: data.channel,
        count: payload.length,
        message: data.message,
        status: "Pending",
        ids: data.ids,
      };
      let id = save(s, "messages", log);
      try {
        let response = await fetch(process.env.MESSAGE_URL, {
          method: "POST",
          redirect: "error",
          headers: {
            Authorization: "Bearer " + process.env.MESSAGE_TOKEN,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            school: s,
            channel: data.channel,
            messages: payload,
          }),
          signal: AbortSignal.timeout(15000),
        });
        log.status = response.ok ? "Accepted" : "Rejected";
      } catch {
        log.status = "Unconfirmed";
      }
      save(s, "messages", { ...log, id });
      audit("Message batch", id);
    }
    let schedule = get("timetable");
    let teaches = (group, subject) =>
      classes.some((c) => c.id === group && c.teacher === me.person) ||
      schedule.some(
        (t) =>
          t.group === group &&
          (t.teacher === me.person || t.substitute === me.person) &&
          (!subject || t.subject === subject),
      );
    let groups = classes
      .filter((c) =>
        teacher
          ? teaches(c.id)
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
    if (!admin)
      allowed = [
        ...allowed,
        "events",
        ...(finance ? ["structures", "credits"] : []),
      ].filter((t) => may(t, "view"));
    if (action === "save")
      transaction(() => {
        if (!may(k, "view")) throw Error("Access denied");
        if (k === "users" && admin) {
          if (
            (data.person || ["Teacher", "Staff"].includes(data.role)) &&
            !activeStaff(data.person)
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
            (finance &&
              ["fees", "payments", "credits", "structures"].includes(k)) ||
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
          if (["archives", "gate", "taps", "messages"].includes(k))
            throw Error("System records are read only");
          let old = x.id && find(k, x.id);
          if (k === "staff") {
            if (old?.inactive)
              throw Error("Reactivate this staff member before editing.");
            delete x.balance;
            delete x.inactive;
          }
          if (["classes", "timetable"].includes(k)) {
            for (const field of ["teacher", "substitute"]) {
              if (
                x[field] &&
                x[field] !== old?.[field] &&
                !activeStaff(x[field])
              )
                throw Error("Choose an active teacher");
            }
          }
          if (
            ["leaves", "payroll"].includes(k) &&
            admin &&
            (!old || x.person !== old.person) &&
            !activeStaff(x.person)
          )
            throw Error("Choose an active staff member");
          if (
            k === "cards" &&
            !old &&
            !activeStaff(x.person) &&
            !ids.includes(x.person)
          )
            throw Error("Choose an active card holder");
          if (
            k === "marks" &&
            x.id &&
            (!old ||
              old.student !== x.student ||
              old.subject !== x.subject ||
              old.exam !== x.exam)
          )
            throw Error("Cannot move marks");
          if (!may(k, old ? "edit" : "add")) throw Error("Access denied");
          if (k === "submissions" && teacher && old && x.lesson !== old.lesson)
            throw Error("Cannot change assignment");
          if (
            teacher &&
            ["marks", "lessons"].includes(k) &&
            (!teaches(x.group, x.subject) ||
              (old && !teaches(old.group, old.subject)))
          )
            throw Error("Subject not assigned");
          if (k === "cards") x = ops.assign(x);
          if (k === "devices") {
            if (!old || x.rotate) {
              onceKey = newKey();
              x.hash = digest("Bearer " + onceKey);
            } else x.hash = old.hash;
            delete x.rotate;
          }
          if (k === "payroll") x = ops.payroll(x);
          if (
            k === "leaves" &&
            (!x.start ||
              !x.end ||
              x.start > x.end ||
              !Number.isFinite(Date.parse(x.end)) ||
              Date.parse(x.end) - Date.parse(x.start) > 370 * 86400000)
          )
            throw Error("Invalid dates");
          if (
            k === "leaves" &&
            admin &&
            x.status === "Approved" &&
            get(k).some(
              (a) =>
                a.id !== x.id &&
                a.status === "Approved" &&
                a.person === x.person &&
                a.start <= x.end &&
                x.start <= a.end,
            )
          )
            throw Error("Leave already approved");
          if (k === "fees") {
            x.late = Number(settings.late) || 0;
            x.rule = settings.rule || "Fixed";
            if (!x.due || !x.month || !x.head)
              throw Error("Check voucher details");
          }
          if (k === "credits") {
            if (old || !(x.amount > 0) || !ids.includes(x.student))
              throw Error("Check advance");
            x.by = me.name;
            x.date = day();
          }
          if (k === "exams" && (x.passing > 100 || !(x.total > 0)))
            throw Error("Check passing percentage and total");
          if (
            k === "settings" &&
            (x.pass > 100 || x.due < 1 || x.due > 31 || x.start > x.end)
          )
            throw Error("Check school defaults");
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
          if (k === "timetable" && x.end && x.end <= x.time)
            throw Error("Check start and end times");
          if (k === "lessons" && x.type === "Quiz" && !x.solution?.trim())
            throw Error("Quiz needs an answer key");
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
            if (
              teacher &&
              Object.keys(x.entries).some(
                (id) =>
                  !teaches(
                    students.find((v) => v.id === +id)?.group,
                    x.subject === "Daily" ? null : x.subject.split(" • ")[0],
                  ),
              )
            )
              throw Error("Subject not assigned");
            let roster =
              x.subject === "Staff"
                ? staff.filter((p) => !p.inactive).map((p) => p.id)
                : ids;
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
            if (old && !may(k, "edit")) throw Error("Attendance locked");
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
              manual: [
                ...new Set([
                  ...(old?.manual || []),
                  ...Object.keys(x.entries).map(Number),
                ]),
              ],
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
            if (old && !may(k, "edit")) throw Error("Access denied");
            if (x.outcome && x.outcome !== "Scored") x.score = 0;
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
              let fee = ledger(get("fees"), get("payments"), day()).find(
                (a) => a.id === x.bill,
              );
              if (x.method === "Advance" && fee) {
                let credit =
                  get("credits")
                    .filter((a) => a.student === fee.student)
                    .reduce((n, a) => n + a.amount, 0) -
                  get("payments")
                    .filter(
                      (a) =>
                        !a.reversed &&
                        a.student === fee.student &&
                        a.method === "Advance",
                    )
                    .reduce((n, a) => n + a.amount, 0);
                if (x.amount > credit)
                  throw Error("Insufficient advance credit");
              }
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
                (a.time === x.time ||
                  (a.time < (x.end || x.time) && x.time < (a.end || a.time))) &&
                (a.group === x.group ||
                  [a.teacher, a.substitute].some(
                    (i) => i && [x.teacher, x.substitute].includes(i),
                  )),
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
              !students.some(
                (p) => p.id === x.student && p.group === l.group,
              ) ||
              (teacher && !teaches(l.group, l.subject)) ||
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
                        feedback: quizResult(l.solution, x.answer),
                      }
                    : {}),
                };
          }
          if (k === "attendance")
            audit(
              "Attendance " + x.date + " " + x.subject,
              JSON.stringify(
                Object.entries(x.entries)
                  .filter(([id, value]) => value !== old?.entries?.[id])
                  .map(([id, v]) => [id, old?.entries?.[id] || null, v]),
              ),
            );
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
    let out = {
      me: { ...me, role, available: roles },
      today: day(),
      scanResult,
      onceKey,
      messaging:
        admin && !!(process.env.MESSAGE_TOKEN && process.env.MESSAGE_URL),
      gateway: !!process.env.GATEWAY_SECRET,
    };
    for (let t of allowed) {
      out[t] = get(t);
      if (t === "devices") out[t] = out[t].map(({ hash, ...x }) => x);
      if (t === "staff")
        out[t] = out[t].map((x) => ({ ...x, balance: ops.balance(x) }));
      if (t === "fees") out[t] = ledger(out[t], get("payments"), day());
      if (t === "marks") out[t] = enrich(out[t], get("exams"), settings);
      if (!admin && t === "attendance")
        out[t] = out[t].map(({ manual, reason, ...x }) => x);
      if (teacher && ["lessons", "marks", "exams"].includes(t))
        out[t] = out[t].filter((a) => teaches(a.group, a.subject));
      if (teacher && t === "submissions")
        out[t] = out[t].filter((a) =>
          out.lessons?.some((l) => l.id === a.lesson),
        );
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
      await current()?.flush();
      out.users = (
        await readAll("select id,email,json from users where school=?", s)
      ).map(unpack);
      out.audit = get("audit");
    }
    return out;
  }),
);
app.get("/qr/:id", async (req, res) =>
  res.type("png").send(await QR.toBuffer(req.params.id.slice(0, 80))),
);
app.listen(process.env.PORT || 3000, hosted ? "0.0.0.0" : "127.0.0.1", () =>
  console.log("EduCore ready"),
);
