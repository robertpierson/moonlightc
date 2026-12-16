import { describe, expect, it } from "vitest";
import { extensionFor, mediaFileName } from "./media-name";

describe("extensionFor", () => {
  it("uses the extensions people's apps expect", () => {
    expect(extensionFor("audio/mpeg")).toBe("mp3");
    expect(extensionFor("audio/x-wav")).toBe("wav");
    expect(extensionFor("image/jpeg")).toBe("jpg");
    expect(extensionFor("image/svg+xml")).toBe("svg");
    expect(extensionFor("video/mp4; codecs=avc1")).toBe("mp4");
  });
  it("falls back to the subtype, then bin", () => {
    expect(extensionFor("image/x-avif")).toBe("avif");
    expect(extensionFor("")).toBe("bin");
  });
});

describe("mediaFileName", () => {
  const base = { kind: "image", id: "abcdef1234", mediaType: "image/png" };
  it("names the file after the first words of the prompt", () => {
    expect(mediaFileName({ ...base, prompt: "A lighthouse on a cliff, under a full moon! Oil painting" })).toBe("a-lighthouse-on-a-cliff-under.png");
  });
  it("keeps letters from other languages", () => {
    expect(mediaFileName({ ...base, prompt: "Café à Paris" })).toBe("cafe-a-paris.png");
  });
  it("falls back when the prompt has no words", () => {
    expect(mediaFileName({ ...base, kind: "speech", mediaType: "audio/mpeg", prompt: "!!!" })).toBe("moonlightc-speech-abcdef12.mp3");
  });
});
