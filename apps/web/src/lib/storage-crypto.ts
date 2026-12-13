// End-to-end encryption for PC storage, safe against future quantum computers.
//
// Every storage session starts with a fresh hybrid key exchange: ML-KEM-768 (NIST FIPS 203, post-quantum) plus
// X25519 (classical), the same pairing browsers use for TLS. Both shared secrets go through HKDF-SHA-256, bound to
// the whole handshake, into one AES-256-GCM key per direction. Breaking a session needs breaking both. Nothing is
// stored: keys live in memory for one session only (forward secrecy).
//
// Every request and answer, file bytes included, is sealed with them. So neither the relay channel nor anything
// in between (including the server that passes messages along) can read or change a file; it can only drop it.
// Who may connect at all is still decided by the account (two-step sign-in) and the PC.
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { fromBase64, toBase64 } from "./pc-storage";

const LABEL = new TextEncoder().encode("moonc pc-storage v1");
const subtle = () => globalThis.crypto.subtle;

export interface Hello {
  /** ML-KEM-768 encapsulation key (base64). */
  ek: string;
  /** X25519 public key (base64). */
  x: string;
}
export interface Reply {
  /** ML-KEM-768 ciphertext (base64). */
  ct: string;
  /** X25519 public key (base64). */
  x: string;
  sid: string;
}

const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const buf = (b: Uint8Array) => b as Uint8Array<ArrayBuffer>;

async function x25519() {
  const k = (await subtle().generateKey({ name: "X25519" }, true, ["deriveBits"])) as CryptoKeyPair;
  return { k, pub: new Uint8Array(await subtle().exportKey("raw", k.publicKey)) };
}
async function dh(mine: CryptoKey, theirs: Uint8Array) {
  if (theirs.length !== 32) throw new Error("Bad key.");
  const pub = await subtle().importKey("raw", buf(theirs), { name: "X25519" }, false, []);
  return new Uint8Array(await subtle().deriveBits({ name: "X25519", public: pub }, mine, 256));
}

async function keys(kem: Uint8Array, ecdh: Uint8Array, ek: Uint8Array, cx: Uint8Array, ct: Uint8Array, px: Uint8Array) {
  const salt = new Uint8Array(await subtle().digest("SHA-256", buf(cat(LABEL, ek, cx, ct, px))));
  const ikm = await subtle().importKey("raw", buf(cat(kem, ecdh)), "HKDF", false, ["deriveKey"]);
  const derive = (info: string) => subtle().deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: new TextEncoder().encode(info) }, ikm, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { c2s: await derive("client to pc"), s2c: await derive("pc to client"), sid: toBase64(salt.subarray(0, 12)) };
}

/** Messages already seen, so a recorded message can't be played again. */
class Seen {
  private max = 0;
  private set = new Set<number>();
  check(n: number) {
    if (!Number.isSafeInteger(n) || n < 1 || n <= this.max - 100_000 || this.set.has(n)) throw new Error("A storage message arrived twice or out of place, so it was refused.");
    this.set.add(n);
    if (n > this.max) this.max = n;
    if (this.set.size > 120_000) for (const v of this.set) if (v <= this.max - 100_000) this.set.delete(v);
  }
}

export class Session {
  private n = 0;
  private seen = new Seen();
  private aad: Uint8Array<ArrayBuffer>;
  constructor(
    readonly sid: string,
    private send: CryptoKey,
    private recv: CryptoKey,
  ) {
    this.aad = buf(new TextEncoder().encode(sid));
  }

  /** nonce (12) | AES-256-GCM( u32 header length | header JSON | bytes ) */
  async seal(header: object, bytes?: Uint8Array): Promise<Uint8Array> {
    const h = new TextEncoder().encode(JSON.stringify({ ...header, n: ++this.n }));
    const len = new Uint8Array(4);
    new DataView(len.buffer).setUint32(0, h.length);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await subtle().encrypt({ name: "AES-GCM", iv, additionalData: this.aad }, this.send, buf(cat(len, h, bytes ?? new Uint8Array())));
    return cat(iv, new Uint8Array(ct));
  }

  async open<H = Record<string, unknown>>(blob: Uint8Array): Promise<{ h: H; bytes?: Uint8Array }> {
    if (blob.length < 12 + 16 + 4) throw new Error("A storage message was damaged.");
    let plain: Uint8Array;
    try {
      plain = new Uint8Array(await subtle().decrypt({ name: "AES-GCM", iv: buf(blob.subarray(0, 12)), additionalData: this.aad }, this.recv, buf(blob.subarray(12))));
    } catch {
      throw new Error("A storage message didn't pass the encryption check, so it was refused.");
    }
    const len = new DataView(plain.buffer, plain.byteOffset).getUint32(0);
    if (len > plain.length - 4) throw new Error("A storage message was damaged.");
    const h = JSON.parse(new TextDecoder().decode(plain.subarray(4, 4 + len))) as H & { n: number };
    this.seen.check(h.n);
    const rest = plain.subarray(4 + len);
    return { h, bytes: rest.length ? rest : undefined };
  }
}

/** The device that wants the PC's storage starts. Send `hello`, then pass the PC's reply to `finish`. */
export async function startHandshake() {
  const kem = ml_kem768.keygen();
  const x = await x25519();
  const hello: Hello = { ek: toBase64(kem.publicKey), x: toBase64(x.pub) };
  return {
    hello,
    async finish(r: Reply) {
      const ct = fromBase64(r.ct);
      const px = fromBase64(r.x);
      const k = await keys(ml_kem768.decapsulate(ct, kem.secretKey), await dh(x.k.privateKey, px), kem.publicKey, x.pub, ct, px);
      kem.secretKey.fill(0);
      if (k.sid !== r.sid) throw new Error("Your PC's answer didn't match. Try again.");
      return new Session(k.sid, k.c2s, k.s2c);
    },
  };
}

/** The PC answers a hello. */
export async function acceptHandshake(h: Hello): Promise<{ reply: Reply; session: Session }> {
  const ek = fromBase64(String(h?.ek ?? ""));
  const cx = fromBase64(String(h?.x ?? ""));
  if (ek.length !== 1184) throw new Error("Bad key.");
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(ek);
  const x = await x25519();
  const k = await keys(sharedSecret, await dh(x.k.privateKey, cx), ek, cx, cipherText, x.pub);
  sharedSecret.fill(0);
  return { reply: { ct: toBase64(cipherText), x: toBase64(x.pub), sid: k.sid }, session: new Session(k.sid, k.s2c, k.c2s) };
}
