import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" }),
  p = await b.newPage({ viewport: { width: 1440, height: 1000 } }),
  errors = [];
p.setDefaultTimeout(6000);
p.on("pageerror", (e) => {
  errors.push(e);
  console.log(e);
});
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
try {
  await p.goto("http://127.0.0.1:3000");
  await p.waitForSelector(".hero");
  await p.evaluate(() => document.fonts.ready);
  for (let el of await p.locator("nav button").all()) {
    await el.click();
    assert(await p.locator("h1").innerText());
  }
  await click("Students");
  await click("Add student");
  await p.locator("dialog input[name=name]").fill("Test Student");
  await click("Cancel");
  let download = p.waitForEvent("download");
  await click("Excel");
  assert.equal((await download).suggestedFilename(), "students.xlsx");
  await click("Attendance");
  await p.locator("article select").nth(1).selectOption({ label: "Class 2-A" });
  assert.equal(await p.locator(".entry").count(), 24);
  await click("All present");
  await click("Fee Management");
  await click("Collect");
  await click("Cancel");
  await p.evaluate(() => {
    window.print = () => (window.printCalled = true);
  });
  await click("Exams & Results");
  await click("Report card");
  await p.waitForFunction(() => window.printCalled);
  await p.emulateMedia({ media: "print" });
  await p.locator("#paper h1").waitFor();
  assert((await p.pdf()).length > 1000);
  await p.emulateMedia({ media: "screen" });
  await click("Dashboard");
  await click("اردو");
  assert.equal(await p.locator("html").getAttribute("dir"), "rtl");
  await click("EN");
  await p.setViewportSize({ width: 390, height: 850 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await click("menu");
  await click("Sign out");
  for (let role of [
    "owner",
    "teacher",
    "student",
    "parent",
    "staff",
    "accountant",
  ]) {
    await click(role);
    await p.locator("h1").waitFor();
    console.log(role, await p.locator("h1").innerText());
    await click("menu");
    if (["student", "teacher"].includes(role)) {
      await click("Learning Hub");
      await click("Open");
      await click("x");
      await click("menu");
    }
    await click("Sign out");
  }
  assert.equal(errors.length, 0);
  console.log("Browser checks passed");
} finally {
  await b.close();
}
