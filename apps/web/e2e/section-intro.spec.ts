
test("Settings has an About page with the version, links and license", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Settings");
  await page.getByRole("navigation", { name: "General pages" }).getByRole("button", { name: "About" }).click();
  const about = page.getByRole("region", { name: "Stjarna", exact: true });
  await expect(about.getByTestId("about-version")).toContainText("web app");
  await expect(about.getByRole("link", { name: /Source code on GitHub/ })).toHaveAttribute("href", "https://github.com/robertpierson/stjarna");
  await expect(about.getByRole("link", { name: "MIT License" })).toBeVisible();
  await about.getByRole("button", { name: "See what's new" }).click();
  await expect(page.getByRole("heading", { name: "What's new" })).toBeVisible();
});
