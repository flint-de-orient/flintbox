import { SVGProps } from "react";

// Spreadsheet file with a download arrow, drawn as an outline so it inherits the
// surrounding text colour like the other icons in the app.
export function ExcelDownloadIcon(props: SVGProps<SVGSVGElement>) {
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
      <path d="M4.2 2.6h8.6l5 5v13.8H4.2z" />
      <path d="M12.8 2.6v5h5" />
      {/* X */}
      <path d="m6.6 9.6 4.6 6M11.2 9.6l-4.6 6" strokeWidth="2.1" />
      {/* Download arrow — filled with the page colour so it sits over the sheet */}
      <path
        d="M15.7 12.4h3v4h2l-3.5 4.6-3.5-4.6h2z"
        fill="hsl(var(--background))"
      />
    </svg>
  );
}

export default ExcelDownloadIcon;
