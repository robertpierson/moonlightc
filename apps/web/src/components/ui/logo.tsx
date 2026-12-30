import { BASE } from "@/components/site/app-link";

/** The logo without its tile: a pointed star in the colors of the sun. The tiled icons are in public/icons. */
export function Logo({ className = "size-6" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a 256 px picture that is already compressed
  return <img src={`${BASE}/icons/star.webp`} alt="" width={256} height={256} className={className} />;
}
