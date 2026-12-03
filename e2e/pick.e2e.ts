import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

let repo: string;

test.beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), "strata-e2e-"));
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=Ada", "-c", "user.email=ada@example.com", ...args], { cwd: repo });
  git("init", "-q", "-b", "main");
  for (const name of ["first", "second"]) {
    writeFileSync(join(repo, "file.txt"), name);
    git("add", "-A");
    git("commit", "-qm", name);
  }
});

test.afterAll(() => rmSync(repo, { recursive: true, force: true }));

for (const folder of [".", ".git"]) {
  test(`handles picking ${folder === "." ? "the repository" : ".git"}`, async ({ page, browserName }) => {
    await page.goto("/");
    await page.locator("#pick").setInputFiles(join(repo, folder));
    // Known limitation: WebKit does not hand over the hidden .git inside a picked folder.
    if (browserName === "webkit" && folder === ".") {
      await expect(page.getByRole("status")).toContainText("choose the .git folder itself");
      return;
    }
    await expect(page.locator("#commits li")).toHaveText([/second$/, /first$/]);
  });
}
