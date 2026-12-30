import { expect, it } from "vitest";
import { PACKS, packFor } from "./packs";

it("picks the way of working that fits the job", () => {
  expect(packFor("make a landing page for my bakery")?.name).toBe("Front end");
  expect(packFor("add an API endpoint for orders")?.name).toBe("Back end");
  expect(packFor("fix this python bug")?.name).toBe("Development");
  expect(packFor("sell my monitor")?.name).toBe("Business");
  expect(packFor("find three laptops")?.name).toBe("Research");
  expect(packFor("hello")).toBeUndefined();
});

it("stays short, since it goes with every message", () => {
  for (const p of PACKS) expect(p.instructions.length).toBeLessThan(620);
});
