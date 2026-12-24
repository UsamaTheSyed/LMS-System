import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { scryptSync, randomBytes } from "node:crypto";
import pg from "pg";
const url = process.env.TEST_DATABASE_URL;
if (
  !url ||
  new URL(url).hostname !== "127.0.0.1" ||
  new URL(url).pathname !== "/educore_test"
)
  throw Error("Use a disposable local educore_test database");
const password = randomBytes(16).toString("hex"),
  salt = randomBytes(20).toString("hex");
const env = {
  ...process.env,
  RENDER: "true",
  PORT: "32049",
  DATABASE_URL: url,
  OWNER_EMAIL: "owner@example.test",
  OWNER_HASH: salt + ":" + scryptSync(password, salt, 64).toString("hex"),
};
const base = "http://127.0.0.1:" + env.PORT;
let server;
async function start() {
  server = spawn(process.execPath, ["server.js"], {
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Startup failed");
    }),
  ]);
  assert.equal(
    (await (await fetch(base + "/readyz")).json()).database,
    "postgres",
  );
}
async function stop() {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exit = once(server, "exit");
    server.kill();
    await exit;
  }
}
function client() {
  let cookie = "";
  async function call(body = {}) {
    const r = await fetch(base + "/api", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    const data = await r.json();
    if (!r.ok) throw Error(data.error);
    return data;
  }
  return {
    call,
    login: (email) => call({ action: "login", email, password }),
    save: (k, data) => call({ action: "save", k, data }),
  };
}
const owner = client(),
  admin = client(),
  other = client();
try {
  await start();
  assert.equal((await owner.login(env.OWNER_EMAIL)).schools.length, 0);
  const school = {
    name: "Pilot",
    limit: 300,
    admin: "Pilot principal",
    email: "principal@example.test",
    password,
  };
  const created = await owner.save("schools", school);
  assert.equal(created.schools.length, 1);
  await assert.rejects(owner.save("schools", school));
  assert.equal((await owner.call()).schools.length, 1);
  await owner.save("schools", {
    ...school,
    name: "Other",
    email: "other@example.test",
  });
  await other.login("other@example.test");
  let info = await admin.login(school.email);
  assert.equal(info.settings[0].name, school.name);
  let staff = (await admin.save("staff", { name: "Test", job: "Teacher" }))
    .staff[0];
  let group = (
    await admin.save("classes", {
      name: "Class 1",
      subjects: "English",
      teacher: staff.id,
    })
  ).classes[0].id;
  let students = (
    await admin.save(
      "students",
      Array.from({ length: 30 }, (_, i) => ({
        name: "Sample " + i,
        group,
        status: "Active",
      })),
    )
  ).students;
  assert.equal(students.length, 30);
  await assert.rejects(other.save("students", students[0]));
  assert.equal((await other.call()).students.length, 0);
  let student = students[0].id;
  let bill = (
    await admin.save("fees", {
      student,
      month: "2026-10",
      due: "2026-10-10",
      amount: 900,
      head: "Tuition",
    })
  ).fees[0].id;
  let pay = () => admin.save("payments", { bill, method: "Cash", amount: 600 });
  let results = await Promise.allSettled([pay(), pay()]);
  assert.equal(results.filter((v) => v.status === "fulfilled").length, 1);
  assert.match(
    results.find((v) => v.status === "rejected").reason.message,
    /outstanding/,
  );
  await admin.save("attendance", {
    subject: "Daily",
    date: info.today,
    entries: { [student]: "Present" },
  });
  await admin.save("users", {
    name: "Teacher",
    role: "Teacher",
    person: staff.id,
    email: "teacher@example.test",
    password,
  });
  const changeStaff = (actor, profile, operation) =>
    actor.call({
      action: "staffChange",
      data: { id: profile.id, name: profile.name, operation },
    });
  const teacherClient = client();
  await teacherClient.login("teacher@example.test");
  await assert.rejects(
    changeStaff(teacherClient, staff, "delete"),
    /Admin required/,
  );
  await assert.rejects(changeStaff(other, staff, "delete"), /record changed/);
  await assert.rejects(
    changeStaff(admin, staff, "delete"),
    /classes.*user accounts/,
  );
  const inactive = await changeStaff(admin, staff, "deactivate");
  assert(inactive.staff.find((p) => p.id === staff.id).inactive);
  assert((await teacherClient.call()).login);
  await assert.rejects(teacherClient.login("teacher@example.test"), /disabled/);
  await assert.rejects(admin.save("staff", staff), /Reactivate/);
  await assert.rejects(
    admin.save("classes", { teacher: staff.id, name: "Invalid" }),
    /active teacher/,
  );
  await assert.rejects(
    admin.save("attendance", {
      subject: "Staff",
      date: info.today,
      entries: { [staff.id]: "Present" },
    }),
    /roster/,
  );
  const spare = (
    await admin.save("staff", { name: "Duplicate record", job: "Clerk" })
  ).staff[0];
  const removed = await changeStaff(admin, spare, "delete");
  assert(!removed.staff.some((p) => p.id === spare.id));
  assert(removed.audit.some((x) => x.action === "Deleted staff"));
  let evt = (
    await admin.save("events", { title: "School day", date: info.today })
  ).events[0];
  await admin.call({ action: "erase", k: "events", data: { id: evt.id } });
  await stop();
  await start();
  let restored = await admin.call();
  assert(restored.staff.find((p) => p.id === staff.id).inactive);
  assert(!restored.staff.some((p) => p.id === spare.id));
  await changeStaff(admin, staff, "reactivate");
  assert.equal(restored.students.length, 30);
  assert.equal(restored.events.length, 0);
  assert.equal(restored.attendance[0].entries[student], "Present");
  assert.equal(restored.fees[0].outstanding, 300);
  assert.equal(restored.payments.length, 1);
  assert.equal(
    (await client().login("teacher@example.test")).students.length,
    30,
  );
  let stats = (await owner.call()).schools.find((s) => s.name === "Pilot");
  assert.equal(stats.count, 30);
  assert.equal(stats.users, 2);
  await admin.call({ action: "logout" });
  assert((await admin.call()).login);
  assert.equal((await admin.login(school.email)).students.length, 30);
  console.log(
    "PostgreSQL tenant isolation, rollback, concurrent payments, restart and login checks passed",
  );
} finally {
  await stop();
}
