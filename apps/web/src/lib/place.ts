// Where a request comes from, as the host sees it. Only the host's own headers count: a visitor can send any other
// header (on Netlify, even the Vercel ones), and home PCs use this to allow remote control from chosen places only.
export function placeOf(h: Headers, netlify = process.env.ON_NETLIFY === "1") {
  if (netlify) {
    let geo: { city?: string; country?: { code?: string } } = {};
    try {
      geo = JSON.parse(Buffer.from(h.get("x-nf-geo") ?? "", "base64").toString()) ?? {};
    } catch {}
    return { ip: h.get("x-nf-client-connection-ip") ?? "", country: geo.country?.code ?? "", city: geo.city ?? "" };
  }
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim();
  return { ip, country: h.get("x-vercel-ip-country") ?? "", city: decodeURIComponent(h.get("x-vercel-ip-city") ?? "") };
}
