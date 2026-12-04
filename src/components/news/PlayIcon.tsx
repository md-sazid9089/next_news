/** Play badge used on video thumbnails (white triangle, as on the reference). */
export function PlayIcon({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d="M7 4.5v15l13-7.5z" fill="#fff" />
    </svg>
  );
}
