import { SVGProps } from "react";

// A document with an upload arrow. Outline plus a solid arrow, all in
// currentColor, so it reads correctly on both light and dark buttons.
export function FileUploadIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {/* Sheet with a folded corner */}
      <path d="M3.4 2.7h8.2l4.4 4.4v14.2H3.4z" />
      <path d="M11.6 2.7v4.4H16" />
      {/* Upload arrow, solid */}
      <path
        d="M19.2 11.4 22.6 16h-2.1v5.3h-2.6V16h-2.1z"
        fill="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export default FileUploadIcon;
