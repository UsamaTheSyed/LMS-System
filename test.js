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
  env: {
    ...process.env,
    DATABASE_URL: "",
    RENDER: "false",
    DATA_DIR: dir,
    PORT: port,
    OWNER_EMAIL: "",
  },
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
        typeof k === "object"
          ? k
          : k === "login"
            ? {
                action: "login",
                email: role + "@demo.pk",
                password: "EduDemo26",
              }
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
  let next = await admin("cards", { uid: "AB:CD:01", person: id });
  assert.equal(next.cards[0].uid, "ABCD01");
  await admin("cards", { uid: "abcd01", person: b.students[0].id }, true);
  let device = await admin("devices", {
    name: "Gate",
    location: "Main",
    status: "Active",
  });
  let reader =
    "http://127.0.0.1:" +
    port +
    "/reader/" +
    device.me.school +
    "/" +
    device.devices[0].id;
  async function tap(uid, authorization = device.onceKey) {
    let r = await fetch(reader, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + authorization,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ uid }),
    });
    return r.ok ? (await r.json()).status : r.status;
  }
  assert(!device.devices[0].hash);
  assert.equal(await tap("ABCD01", "wrong"), 403);
  assert.equal(await tap("000001"), "Unknown");
  assert(["Present", "Late"].includes(await tap("ABCD01")));
  assert.equal(await tap("ABCD01"), "Duplicate");
  assert.equal((await admin()).gate[0].person, id);
  assert.equal(
    (await admin()).attendance[0].entries[id],
    correction.entries[id],
  );
  await admin("cards", { ...next.cards[0], status: "Blocked" });
  assert.equal((await admin()).cards[0].status, "Blocked");
  assert(!(await teacher()).cards);
  let setting = a.settings[0];
  await admin("settings", { ...setting, late: 25, rule: "Daily" });
  let due = new Date(Date.parse(a.today) - 2 * 86400000)
    .toISOString()
    .slice(0, 10);
  let fee = (
    await admin("fees", {
      head: "Lab",
      due,
      month: due.slice(0, 7),
      student: id,
      amount: 500,
    })
  ).fees[0];
  assert.equal(fee.outstanding, 550);
  await admin(
    "payments",
    { bill: fee.id, amount: 550, method: "Advance" },
    true,
  );
  await admin("credits", { student: id, amount: 550, method: "Bank" });
  assert.equal(
    (await admin("payments", { bill: fee.id, amount: 550, method: "Advance" }))
      .fees[0].outstanding,
    0,
  );
  let person = a.staff[0];
  let monday = "2026-12-21";
  await admin("leaves", {
    person: person.id,
    start: monday,
    end: monday,
    type: "Unpaid",
    status: "Approved",
  });
  let salary = (
    await admin("payroll", {
      person: person.id,
      month: "2026-12",
      allowance: 0,
      deduction: 0,
      advance: 0,
    })
  ).payroll[0];
  assert(salary.loss > 0 && salary.net < salary.basic);
  let account = a.users.find((x) => x.role === "Teacher");
  let control = async (action, data, blocked = false) =>
    admin({ action, data }, undefined, blocked);
  await control("access", {
    id: account.id,
    roles: ["Staff"],
    restrictions: { marks: ["view"] },
  });
  let restricted = await teacher("login");
  assert(!restricted.marks);
  await teacher("marks", mark, true);
  await teacher({ action: "role", data: { role: "Staff" } });
  assert.equal((await teacher()).me.role, "Staff");
  await teacher({ action: "role", data: { role: "Admin" } });
  assert.equal((await teacher()).me.role, "Staff");
  console.log("Passed card, device, balance, payroll and permission checks");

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
    await admin("staff", { name: "Temporary Clerk", job: "Clerk" });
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
      await click("Teachers & Staff");
      const clerk = p
        .locator("article tbody tr")
        .filter({ hasText: "Temporary Clerk" });
      const dialogButton = (name) =>
        p.locator("dialog").getByRole("button", { name, exact: true }).click();
      await clerk.getByText("Deactivate").click();
      await dialogButton("Deactivate");
      await clerk.waitFor({ state: "hidden" });
      await p.locator("article select").selectOption("Inactive");
      await clerk.getByText("Reactivate").click();
      await dialogButton("Reactivate");
      await clerk.waitFor({ state: "hidden" });
      await p.locator("article select").selectOption("Active");
      await clerk.getByText("Delete").click();
      await dialogButton("Cancel");
      await clerk.getByText("Delete").click();
      await dialogButton("Permanently delete");
      await clerk.waitFor({ state: "hidden" });
      await p
        .locator("article tbody tr")
        .filter({ hasText: "Ahmed Ali" })
        .first()
        .getByText("Delete")
        .click();
      await dialogButton("Permanently delete");
      await p
        .locator("dialog output")
        .filter({ hasText: "Linked records" })
        .waitFor();
      await dialogButton("Cancel");
      console.log(
        "Staff deactivation, reactivation, confirmation and deletion checks passed",
      );
      await click("Students");
      await click("Add student");
      for (let [key, value] of Object.entries({
        name: "Sample Student",
        guardian: "New Guardian",
        phone: "03000000000",
      }))
        await p.locator("dialog [name=" + key + "]").fill(value);
      await click("Save");
      await p
        .locator("article tbody tr")
        .filter({ hasText: "Sample Student" })
        .first()
        .waitFor();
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
      for (let el of await p.locator("nav button").all()) {
        await el.click();
        assert(await p.locator("h1").innerText());
      }
      await click("Gate attendance");
      await p.locator("#uid").fill("331144");
      await click("Tap");
      await p.locator("td").filter({ hasText: "331144" }).first().waitFor();
      await click("Cards");
      await click("Add");
      await click("Cancel");
      await click("Users");
      await click("Access");
      await click("x");
      await click("Fee Management");
      await click("Ledger");
      await click("x");
      await click("Analytics");
      await p.setViewportSize({ width: 390, height: 840 });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      assert.deepEqual(errors, []);
      console.log("Browser writes and report filters passed");
    } finally {
      await b.close();
    }
  }
  const nextYear = await control("rollover", {
    session: "2027–28",
    start: "2027-04-01",
    end: "2028-03-31",
  });
  assert.equal(nextYear.marks.length, 0);
  assert(nextYear.archives[0].marks.length > 0);
  assert(nextYear.fees.length > 0);
  console.log("Passed session rollover");
} finally {
  server.kill();
}
