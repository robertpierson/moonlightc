// What a Studio download is called on disk: the first words of its prompt and the extension people's apps expect.

const EXT: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/ogg": "ogg",
  "audio/opus": "opus",
  "audio/aac": "aac",
  "audio/flac": "flac",
  "audio/mp4": "m4a",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export function extensionFor(mediaType: string) {
  const type = mediaType.split(";")[0].trim().toLowerCase();
  return EXT[type] ?? (type.split("/")[1]?.replace(/^x-/, "").replace(/[^a-z0-9]/g, "") || "bin");
}

/** "A lighthouse on a cliff…" as image/png → "a-lighthouse-on-a-cliff.png". */
export function mediaFileName(item: { kind: string; prompt: string; mediaType: string; id: string }) {
  const words = item.prompt
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, 6)
    .join("-")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `${words || `moonlightc-${item.kind}-${item.id.slice(0, 8)}`}.${extensionFor(item.mediaType)}`;
}
