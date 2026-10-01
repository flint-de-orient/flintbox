import { SVGProps } from "react";

// A note with a pen standing on it — the "compose" icon, drawn inline so it
// matches the stroke weight of the lucide icons around it.
export function PenNoteIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {/* The frame and its rule both break where the pen crosses them. */}
      <path d="M14.3 3H4a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1h-1.2" />
      <path d="M3 6.2h11.3" />
      <path d="M18.8 6.2H21" />
      {/* The pen: a rounded barrel with a solid nib, as on the source icon. */}
      <path d="M15 13.5V3.5a1.5 1.5 0 0 1 3 0v10" />
      <path d="M15 13.5h3l-1.5 3z" fill="currentColor" />
    </svg>
  );
}

export default PenNoteIcon;
