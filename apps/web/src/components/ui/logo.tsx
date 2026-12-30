import { useId } from "react";

/** The logo without its tile: two panes of glass folded into an S. The full icon is public/icons/icon.svg. */
export function Logo({ className = "size-6" }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="232 176 560 672" aria-hidden className={className}>
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff0ae" />
          <stop offset="1" stopColor="#f9cc6f" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b5dcf0" stopOpacity="0.88" />
          <stop offset="1" stopColor="#5f9fc6" />
        </linearGradient>
      </defs>
      <path d="M252 550V382a186 186 0 0 1 186 -186H772V364a186 186 0 0 1 -186 186Z" fill={`url(#${id}a)`} />
      <path d="M772 474V642a186 186 0 0 1 -186 186H252V660a186 186 0 0 1 186 -186Z" fill={`url(#${id}b)`} stroke="#fff" strokeOpacity="0.7" strokeWidth="8" />
    </svg>
  );
}
