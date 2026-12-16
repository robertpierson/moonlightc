import type { FileUIPart } from "ai";

// Requests go through a Vercel function (4.5 MB body limit), so keep attachments small for now.
// ponytail: inline data URLs; move to Supabase Storage uploads when bigger files are needed.
export const MAX_TOTAL_BYTES = 3 * 1024 * 1024;

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|ya?ml|toml|ini|env\.example|log|html?|css|scss|js|jsx|mjs|cjs|ts|tsx|py|rb|go|rs|java|kt|swift|c|h|cpp|hpp|cs|php|sh|ps1|bat|sql|r|lua|dart|vue|svelte)$/i;

export type Attachment =
  | { kind: "file"; part: FileUIPart; size: number }
  | { kind: "text"; name: string; text: string; size: number };

export function isSupported(f: File) {
  return f.type.startsWith("image/") || f.type === "application/pdf" || f.type.startsWith("text/") || TEXT_EXT.test(f.name);
}

const dataURL = (f: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

// Phone photos are often 3 to 12 MB. Shrink big photos so they fit (and send faster);
// 2048 px on the long side is still sharper than most models look at.
const SHRINKABLE = /^image\/(jpeg|png|webp|heic|heif)$/;
const MAX_SIDE = 2048;

async function shrinkImage(f: File): Promise<File> {
  if (!SHRINKABLE.test(f.type) || f.size < 1024 * 1024 || typeof createImageBitmap === "undefined") return f;
  try {
    const bmp = await createImageBitmap(f, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return f;
    // JPEG has no see-through parts, so give screenshots a white background.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob || blob.size >= f.size) return f;
    return new File([blob], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    // Some formats (like HEIC outside Safari) can't be drawn here; send the file as it is.
    return f;
  }
}

export async function readAttachment(file: File): Promise<Attachment> {
  const f = await shrinkImage(file);
  if (f.type.startsWith("image/") || f.type === "application/pdf") {
    return { kind: "file", size: f.size, part: { type: "file", mediaType: f.type, filename: f.name, url: await dataURL(f) } };
  }
  return { kind: "text", name: f.name, text: await f.text(), size: f.size };
}

/** Text files ride along inside the message text so every model can read them. */
export function composeText(text: string, attachments: Attachment[]) {
  const files = attachments.filter((a) => a.kind === "text");
  if (files.length === 0) return text;
  const blocks = files.map((a) => `<file name="${a.name.replace(/"/g, "")}">\n${a.text}\n</file>`).join("\n\n");
  return `${blocks}\n\n${text}`;
}
