import { MessageCircle } from "lucide-react";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div
        className="flex h-9 w-9 items-center justify-center rounded-lg shadow-glow"
        style={{ backgroundColor: "#10B981" }}
      >
        <MessageCircle className="h-5 w-5 text-white" strokeWidth={2.5} />
      </div>
      <div className="flex flex-col leading-none">
        <span className="text-base font-bold tracking-tight text-sidebar-foreground">FlintBox</span>
        <span className="text-[10px] font-medium uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.45)" }}>
          Omnichannel CRM
        </span>
      </div>
    </div>
  );
}
