export function Logo({
  className = "",
  variant = "sidebar",
}: {
  className?: string;
  variant?: "sidebar" | "page";
}) {
  const onPage = variant === "page";
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <img
        src="/image.jpg"
        alt="FlintBox logo"
        className="h-9 w-9 rounded-lg object-cover shadow-glow"
      />
      <div className="flex flex-col leading-none">
        <span
          className={`text-base font-bold tracking-tight ${onPage ? "text-foreground" : "text-sidebar-foreground"}`}
        >
          FlintBox
        </span>
        <span
          className={`text-[10px] font-medium uppercase tracking-wider ${onPage ? "text-muted-foreground" : ""}`}
          style={onPage ? undefined : { color: "rgba(255,255,255,0.45)" }}
        >
          Omnichannel CRM
        </span>
      </div>
    </div>
  );
}
