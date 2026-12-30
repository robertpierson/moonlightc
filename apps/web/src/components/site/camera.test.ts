import { describe, expect, it } from "vitest";
import { DEMO_CAMERA } from "./pages";
import { cameraAt } from "./scenes";

describe("demo camera", () => {
  it("starts wide and ends wide", () => {
    const c = cameraAt(0);
    expect(c.s).toBe(1);
    expect(c.tx).toBeCloseTo(0);
    expect(c.ty).toBeCloseTo(0);
    expect(cameraAt(99).s).toBe(1);
  });
  it("zooms on the message box while typing, never past the frame's edge", () => {
    const i = DEMO_CAMERA.findIndex(([, s], k) => s > 1 && DEMO_CAMERA[k + 1]?.[1] === s); // holding still between two points
    const [t, s, x] = DEMO_CAMERA[i];
    const edge = ((s - 1) / 2) * 100;
    const c = cameraAt((t + DEMO_CAMERA[i + 1][0]) / 2);
    expect(c.s).toBeCloseTo(s);
    expect(c.tx).toBeCloseTo(Math.max(-edge, (0.5 - x) * s * 100)); // the focus pulled to the middle
    expect(c.ty).toBeCloseTo(-edge); // the message box is at the bottom, so this stops at the frame's edge
  });
  it("eases between points", () => {
    const i = DEMO_CAMERA.findIndex(([, s]) => s > 1);
    const mid = cameraAt((DEMO_CAMERA[i - 1][0] + DEMO_CAMERA[i][0]) / 2);
    expect(mid.s).toBeGreaterThan(1);
    expect(mid.s).toBeLessThan(DEMO_CAMERA[i][1]);
  });
  it("points are in time order", () => {
    for (let i = 1; i < DEMO_CAMERA.length; i++) expect(DEMO_CAMERA[i][0]).toBeGreaterThan(DEMO_CAMERA[i - 1][0]);
  });
});
