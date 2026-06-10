export function Logo({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <img
        src="/image.jpg"
        alt="FlintBox logo"
        className="h-9 w-9 rounded-lg object-cover shadow-glow"
      />
      <div className="flex flex-col leading-none">
        <span className="text-base font-bold tracking-tight text-sidebar-foreground">FlintBox</span>
        <span className="text-[10px] font-medium uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.45)" }}>
          Omnichannel CRM
        </span>
      </div>
    </div>
  );
}
