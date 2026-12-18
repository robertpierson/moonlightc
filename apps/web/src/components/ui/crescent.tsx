/** MoonlightC's crescent, in the current text color. Used where screens used to show a sparkle. */
export function Crescent({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="currentColor">
      <path d="M12.3 2.5a9.5 9.5 0 1 0 9.2 11.9 7.6 7.6 0 0 1-9.2-11.9Z" />
    </svg>
  );
}
