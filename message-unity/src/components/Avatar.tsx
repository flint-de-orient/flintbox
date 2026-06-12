export function Avatar({
  size = 40,
  src,
}: {
  name?: string;
  color?: string;
  size?: number;
  src?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt="avatar"
        className="inline-block shrink-0 rounded-full border border-border object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center rounded-full border border-border bg-muted"
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-muted-foreground"
        style={{ width: size * 0.52, height: size * 0.52 }}
      >
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
      </svg>
    </div>
  );
}
