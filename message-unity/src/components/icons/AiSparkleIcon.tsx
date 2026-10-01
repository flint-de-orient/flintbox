import { SVGProps } from "react";

// The AI sparkle: a large four-pointed star with a smaller one beside it, filled
// with a pink → blue → amber gradient. Filled rather than stroked, so it does NOT
// follow currentColor — callers grey it out with a grayscale filter instead.
export function AiSparkleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="flintbox-ai-sparkle" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0567A" />
          <stop offset="45%" stopColor="#3B82F6" />
          <stop offset="75%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      {/* Large sparkle */}
      <path
        d="M10 1.2c.95 4.15 4.4 7.6 8.55 8.55-4.15.95-7.6 4.4-8.55 8.55-.95-4.15-4.4-7.6-8.55-8.55 4.15-.95 7.6-4.4 8.55-8.55Z"
        fill="url(#flintbox-ai-sparkle)"
      />
      {/* Small sparkle */}
      <path
        d="M18.4 14.5c.45 1.95 1.9 3.4 3.85 3.85-1.95.45-3.4 1.9-3.85 3.85-.45-1.95-1.9-3.4-3.85-3.85 1.95-.45 3.4-1.9 3.85-3.85Z"
        fill="url(#flintbox-ai-sparkle)"
      />
    </svg>
  );
}

export default AiSparkleIcon;
