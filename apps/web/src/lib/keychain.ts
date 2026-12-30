import { desktop } from "./desktop";

// One secret by name: in the PC's own keychain in the app, on this device in a browser (like the API keys).
const at = (name: string) => `moonc:secret:${name}`;

export async function readSecret(name: string): Promise<string> {
  const b = desktop();
  if (b) return (await b.secrets.get(name)) ?? "";
  try {
    return localStorage.getItem(at(name)) ?? "";
  } catch {
    return "";
  }
}

export async function writeSecret(name: string, value: string | null) {
  const b = desktop();
  if (b) return void (await b.secrets.set(name, value));
  if (value === null) localStorage.removeItem(at(name));
  else localStorage.setItem(at(name), value);
}
