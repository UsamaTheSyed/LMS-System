import { createHash, randomBytes } from "node:crypto";
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const newKey = () => randomBytes(32).toString("hex");
const fail = (message) => {
  throw Error(message);
};
const round = (x) => Math.round(x * 100) / 100;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const uidOf = (x) =>
  String(x || "")
    .replace(/[\s:-]/g, "")
    .toUpperCase();
export function ledger(fees, payments, today, settings) {
  const paid = new Map();
  for (let p of payments)
    if (!p.reversed) {
      let a = paid.get(p.bill) || [];
      a.push(p);
      paid.set(p.bill, a);
    }
  return fees.map((f) => {
    let total = 0,
      asOf = today;
    const penalty = (d) =>
      Math.max(0, days(f.due, d) || 0) * (f.rule === "Daily" ? f.late : 0) +
      (d > f.due && f.rule !== "Daily" ? f.late || 0 : 0);
    for (let p of (paid.get(f.id) || []).slice().reverse()) {
      total = round(total + p.amount);
      if (total >= round(f.amount + penalty(p.date))) {
        asOf = p.date;
        break;
      }
    }
    let fine = round(penalty(asOf));
    return {
      ...f,
      base: f.amount,
      fine,
      amount: round(f.amount + fine),
      outstanding: round(f.amount + fine - total),
    };
  });
}
export function calculation(rows) {
  const included = rows.filter((x) => !["Exempt", "Leave"].includes(x.outcome));
  const total = included.reduce((n, x) => n + (x.weight || x.total), 0);
  const pct = total
    ? (included.reduce(
        (n, x) => n + (x.score / x.total) * (x.weight || x.total),
        0,
      ) *
        100) /
      total
    : null;
  return {
    pct,
    failed: included.some(
      (x) => x.outcome === "Absent" || (x.score * 100) / x.total < x.pass,
    ),
  };
}
export function enrich(rows, exams, settings) {
  let buckets = new Map();
  let data = rows.map((x) => {
    let e =
      exams.find(
        (e) =>
          x.group === e.group && x.subject === e.subject && x.exam === e.exam,
      ) || {};
    let row = {
      ...x,
      weight: e.weight || x.total,
      pass: e.passing || settings.pass,
    };
    let key = JSON.stringify([x.group, x.exam]);
    if (!buckets.has(key)) buckets.set(key, new Map());
    let group = buckets.get(key);
    if (!group.has(x.student)) group.set(x.student, []);
    group.get(x.student).push(row);
    return row;
  });
  for (let group of buckets.values()) {
    let results = [...group.values()].map((a) => ({
      ...calculation(a),
      rows: a,
    }));
    for (let r of results)
      for (let x of r.rows) {
        x.percentage = r.pct;
        x.failed = r.failed;
        x.rank =
          r.pct === null
            ? null
            : 1 + results.filter((p) => p.pct > r.pct).length;
        x.strength = results.filter((p) => p.pct !== null).length;
      }
  }
  return data;
}
export function staffDependencies(get, id, accounts) {
  const checks = {
    classes: (row) => Number(row.teacher) === id,
    timetable: (row) =>
      Number(row.teacher) === id || Number(row.substitute) === id,
    attendance: (row) =>
      row.subject === "Staff" && Object.hasOwn(row.entries, id),
    leaves: (row) => Number(row.person) === id,
    payroll: (row) => Number(row.person) === id,
    cards: (row) => Number(row.person) === id,
    gate: (row) => Number(row.person) === id,
    taps: (row) => Number(row.person) === id,
  };
  const links = Object.entries(checks)
    .filter(([kind, matches]) => get(kind).some(matches))
    .map(([kind]) => kind);
  if (accounts.length) links.push("user accounts");
  if (
    get("archives").some((year) =>
      Object.entries(checks).some(([kind, matches]) =>
        year[kind]?.some(matches),
      ),
    )
  )
    links.push("academic archives");
  return links;
}
export function schoolOps({ get, put, today, settings, remove }) {
  const calendar = () =>
    get("events")
      .filter((e) => e.type === "Holiday")
      .map((e) => e.date);
  function weekdays(start, end) {
    let a = [],
      holidays = calendar(),
      week = settings.week || "Mon Tue Wed Thu Fri Sat";
    if (
      !Number.isFinite(days(start, end)) ||
      days(start, end) > 370 ||
      start > end
    )
      fail("Check date range");
    for (let i = 0; i <= days(start, end); i++) {
      let d = new Date(Date.parse(start) + 86400000 * i),
        date = d.toISOString().slice(0, 10);
      if (
        !holidays.includes(date) &&
        week.includes(d.toLocaleDateString("en-US", { weekday: "short" }))
      )
        a.push(date);
    }
    return a;
  }
  function balance(person) {
    let used = new Set();
    for (let x of get("leaves"))
      if (
        x.person === person.id &&
        x.status === "Approved" &&
        x.type !== "Unpaid"
      )
        for (let d of weekdays(x.start, x.end))
          if (d.slice(0, 4) === today.slice(0, 4)) used.add(d);
    return (person.quota ?? 18) - used.size;
  }
  function payroll(x) {
    let person = get("staff").find((p) => p.id === x.person);
    if (!person || !/^\d{4}-\d{2}$/.test(x.month)) fail("Check payroll");
    let start = x.month + "-01",
      end = new Date(Date.parse(start) + 32 * 86400000);
    end.setUTCDate(0);
    let dates = weekdays(start, end.toISOString().slice(0, 10)),
      records = get("attendance").filter((a) => a.subject === "Staff");
    let missing = dates.filter((d) => {
      let leave = get("leaves").find(
        (v) =>
          v.person === x.person &&
          v.status === "Approved" &&
          d >= v.start &&
          d <= v.end,
      );
      return leave
        ? leave.type === "Unpaid"
        : records.find((r) => r.date === d)?.entries[x.person] === "Absent";
    });
    let basic = x.basic ?? person.salary ?? 0;
    let loss =
      x.automatic === "No"
        ? 0
        : round((basic * missing.length) / (dates.length || 1));
    return {
      ...x,
      basic,
      unpaid: missing.length,
      loss,
      net: round(basic + x.allowance - x.deduction - x.advance - loss),
    };
  }
  function assign(x) {
    let uid = uidOf(x.uid);
    if (
      !/^[A-Z0-9]{3,48}$/.test(uid) ||
      ![...get("staff"), ...get("students")].some((p) => p.id === x.person)
    )
      fail("Check card and holder");
    let cards = get("cards");
    if (x.id) {
      let old = cards.find((c) => c.id === x.id);
      if (
        !old ||
        old.uid !== uid ||
        old.person !== x.person ||
        x.status !== "Blocked"
      )
        fail("Block the old card and issue a new one");
      return { ...old, status: "Blocked", blocked: today };
    }
    if (cards.some((c) => c.uid === uid)) fail("Card already issued");
    for (let c of cards)
      if (c.person === x.person && c.status === "Active")
        put("cards", { ...c, status: "Blocked", blocked: today });
    return { person: x.person, uid, status: "Active", issued: today };
  }
  function tap(x, device) {
    let uid = uidOf(x.uid),
      time = new Date(x.at || Date.now());
    if (
      !/^[A-Z0-9]{3,48}$/.test(uid) ||
      !Number.isFinite(+time) ||
      time > Date.now() + 60000 ||
      Date.now() - time > 7 * 86400000
    )
      fail("Invalid tap or timestamp");
    let date = time.toLocaleDateString("sv-SE"),
      clock = time.toTimeString().slice(0, 8);
    let card = get("cards").find(
      (c) => c.uid === uid && c.status === "Active" && date >= c.issued,
    );
    let person = card?.person,
      student = get("students").find((p) => p.id === person),
      subject = student ? "Daily" : "Staff";
    if (
      student
        ? student.status !== "Active"
        : !get("staff").some((p) => p.id === person && !p.inactive)
    )
      person = null;
    let taps = get("taps").filter((t) => t.date === date && t.uid === uid);
    if (
      taps.some((t) => Math.abs(+time - t.at) < (settings.window || 90) * 1000)
    )
      return { status: "Duplicate" };
    let entry = {
      date,
      clock,
      uid,
      person: person || null,
      device: device?.name || "Browser",
      at: +time,
      status: person ? "Accepted" : "Unknown",
    };
    put("taps", entry);
    if (device)
      put("devices", {
        ...device,
        lastSync: Date.now(),
        count: (device.count || 0) + 1,
      });
    if (!person) return entry;
    let sorted = [...taps.filter((t) => t.person === person), entry].sort(
      (a, b) => a.at - b.at,
    );
    let arrival = sorted[0].clock,
      exit = sorted.length > 1 ? sorted.at(-1).clock : "";
    let status = arrival.slice(0, 5) > settings.cutoff ? "Late" : "Present";
    let row = get("attendance").find(
      (a) => a.date === date && a.subject === subject,
    ) || { date, subject, entries: {} };
    if (!row.manual?.includes(person)) {
      row.entries[person] = status;
      put("attendance", row);
    }
    let existing = get("gate").find(
      (g) => g.person === person && g.date === date,
    );
    put("gate", {
      id: existing?.id,
      person,
      date,
      arrival,
      exit,
      status,
      early: !!exit && exit.slice(0, 5) < (settings.dismissal || "13:00"),
    });
    return { ...entry, status };
  }
  function rollover(x) {
    if (
      !x.session?.trim() ||
      x.session === settings.session ||
      get("archives").some((a) => a.session === x.session)
    )
      fail("Choose a new academic year");
    let snapshot = { session: settings.session, closed: today };
    for (let k of [
      "classes",
      "students",
      "attendance",
      "exams",
      "marks",
      "timetable",
      "lessons",
      "submissions",
      "leaves",
      "events",
      "notes",
    ]) {
      snapshot[k] = get(k).map(({ file, photo, ...v }) => v);
      if (!["classes", "students"].includes(k)) remove(k);
    }
    put("archives", snapshot);
    put("settings", {
      ...settings,
      session: x.session,
      start: x.start,
      end: x.end,
    });
  }
  return { balance, payroll, assign, tap, rollover, weekdays };
}
