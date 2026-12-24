import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { once } from "node:events";
const dir = mkdtempSync(join(tmpdir(), "educore-")),
  port = 31985;
const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, DATA_DIR: dir, PORT: port, OWNER_EMAIL: "" },
  stdio: ["ignore", "pipe", "inherit"],
});
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Test server failed");
    }),
  ]);
  function client(role) {
    let cookie = "";
    return async (k, data, blocked = false) => {
      let body =
        k === "login"
          ? { action: "login", email: role + "@demo.pk", password: "EduDemo26" }
          : k
            ? { action: "save", k, data }
            : {};
      let r = await fetch("http://127.0.0.1:" + port + "/api", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
      let a = await r.json();
      assert.equal(r.ok, !blocked, JSON.stringify(a.error || k));
      return a;
    };
  }
  let admin = client("admin"),
    teacher = client("teacher"),
    student = client("student"),
    owner = client("owner"),
    school = client("other"),
    accountant = client("accountant");
  let a = await admin("login"),
    b = await teacher("login"),
    c = await student("login"),
    f = await accountant("login");
  assert.equal(a.students.length, 288);
  assert.equal(b.students.length, 24);
  assert.equal(c.students.length, 1);
  assert(!b.fees && !c.audit && !f.staff);
  await owner("login");
  await owner("schools", {
    admin: "Test",
    name: "North",
    limit: 20,
    city: "Karachi",
    email: "other@demo.pk",
    password: "EduDemo26",
  });
  assert.equal((await school("login")).students.length, 0);
  await school("students", a.students[0], true);
  await teacher("fees", {}, true);
  await student("marks", {}, true);
  let id = c.students[0].id;
  await teacher(
    "attendance",
    {
      date: a.today,
      subject: "Daily",
      entries: { [a.students[0].id]: "Present" },
    },
    true,
  );
  let correction = {
    date: a.today,
    subject: "Daily",
    entries: {
      [id]: c.attendance[0].entries[id] === "Present" ? "Absent" : "Present",
    },
  };
  await teacher("attendance", correction, true);
  let updated = await teacher("attendance", {
    ...correction,
    reason: "Checked register",
  });
  assert.equal(updated.attendance[0].entries[id], correction.entries[id]);
  assert.equal(Object.keys((await admin()).attendance[0].entries).length, 288);
  let bill = a.fees[0].id;
  let receipt = (
    await accountant("payments", { bill, amount: 1000, method: "Cash" })
  ).payments[0];
  await accountant("payments", { bill, amount: 3000 }, true);
  assert(
    (await accountant("payments", { ...receipt, reason: "Correction" }))
      .payments[0].reversed,
  );
  let mark = { ...c.marks[0], locked: true };
  await admin("marks", mark);
  await teacher("marks", { ...mark, score: 5 }, true);
  let lesson = (
    await teacher("lessons", {
      group: c.students[0].group,
      type: "Quiz",
      title: "Math",
      message: "1 + 1?",
      solution: "2",
    })
  ).lessons[0];
  assert(!(await student()).lessons[0].solution);
  assert.equal(
    (
      await student("submissions", {
        lesson: lesson.id,
        student: id,
        answer: "2",
      })
    ).submissions[0].feedback,
    "Correct • 1/1",
  );
  let snapshot = readdirSync(dir).find(
    (s) => s.endsWith(".db") && s !== "school.db",
  );
  let db = new DatabaseSync(join(dir, snapshot), { readOnly: true });
  assert.equal(
    db.prepare("pragma integrity_check").get().integrity_check,
    "ok",
  );
  assert.equal(
    db.prepare("select count(*) n from records where kind='students'").get().n,
    288,
  );
  db.close();
  console.log(
    "Passed tenant, role, attendance, fee, marks, quiz and backup checks",
  );
  if (process.env.UI) {
    const { chromium } = await import("@playwright/test");
    const b = await chromium.launch({ channel: "chrome" });
    try {
      let p = await b.newPage(),
        errors = [];
      p.on("pageerror", (err) => errors.push(err.message));
      p.setDefaultTimeout(5000);
      const click = (name) =>
        p.getByRole("button", { name, exact: true }).first().click();
      await p.goto("http://127.0.0.1:" + port);
      await click("Students");
      await click("Add student");
      for (let [key, value] of Object.entries({
        name: "Sample Student",
        guardian: "New Guardian",
        phone: "03000000000",
      }))
        await p.locator("dialog [name=" + key + "]").fill(value);
      await click("Save");
      await p.locator("article tbody tr").filter({hasText:"Sample Student"}).first().waitFor();
      await click("Fee Management");
      await click("Collect");
      await p.locator("dialog input").fill("1000");
      await click("Save");
      await p.locator("dialog").waitFor({ state: "hidden" });
      await click("Reports");
      await p.locator("article select").first().selectOption("attendance");
      await p.locator("article input[type=date]").first().fill(a.today);
      await click("Exams & Results");
      await click("Import");
      await click("x");
      assert.deepEqual(errors, []);
      console.log("Browser writes and report filters passed");
    } finally {
      await b.close();
    }
  }
} finally {
  server.kill();
}

