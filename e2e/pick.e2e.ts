import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

let repo: string;

test.beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), "strata-e2e-"));
  const git = (date: string, ...args: string[]) =>
    execFileSync("git", ["-c", "user.name=Ada", "-c", "user.email=ada@example.com", ...args], {
      cwd: repo,
      env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
    });
  git("2020-01-01T00:00:00Z", "init", "-q", "-b", "main");
  const lines: string[] = [];
  const history = ["first", "growth", "rewrite", "more", "second"];
  history.forEach((name, year) => {
    const when = `${2020 + year}-03-01T00:00:00Z`;
    lines.splice(0, year * 12); // older lines die
    for (let i = 0; i < 80; i++) lines.push(`${name} line ${i}`);
    writeFileSync(join(repo, "file.txt"), lines.join("\n") + "\n");
    git(when, "add", "-A");
    git(when, "commit", "-qm", name);
  });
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
    await expect(page.locator("#commits li")).toHaveText([/second$/, /more$/, /rewrite$/, /growth$/, /first$/]);
    await expect(page.locator(".layer")).toHaveCount(5);
    // The newest period must be visible, not a zero-width sliver at the right edge.
    const newest = await page.locator(".layer").last().evaluate((e) => (e as SVGPathElement).getBBox().width);
    expect(newest).toBeGreaterThan(20);
    await expect(page.locator(".curve")).toBeVisible();
    await page.getByRole("button", { name: "file.txt" }).click();
    await expect(page.locator(".line").last()).toContainText("second line 79");

    const chart = page.locator(".chart svg").first();
    await chart.hover();
    await expect(page.locator(".tip").first()).toContainText("lines");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.screenshot({ path: `screenshots/${browserName}-${folder === "." ? "repo" : "git"}-${colorScheme}.png`, fullPage: true });
    }
  });
}
