import { describe, expect, it } from "vitest";
import { unsyncAudio } from "./remote";

describe("unsyncAudio", () => {
  it("moves only the audio track to its own stream group", () => {
    const sdp = "v=0\r\nm=video 9 UDP\r\na=msid:S1 V1\r\na=ssrc:1 msid:S1 V1\r\nm=audio 9 UDP\r\na=msid:S1 A1\r\na=ssrc:2 msid:S1 A1\r\n";
    const out = unsyncAudio(sdp);
    expect(out).toContain("m=video 9 UDP\r\na=msid:S1 V1\r\na=ssrc:1 msid:S1 V1");
    expect(out).toContain("m=audio 9 UDP\r\na=msid:moonc-sound A1\r\na=ssrc:2 msid:moonc-sound A1");
  });
});
