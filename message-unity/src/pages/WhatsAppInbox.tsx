import { Fragment, useEffect, useRef, useState } from "react";
import { Search, Send, X, Check, Paperclip, Image, FileText, Download, ExternalLink } from "lucide-react";
import { io, Socket } from "socket.io-client";
import { useSearchParams } from "react-router-dom";
import { Avatar } from "@/components/Avatar";
import { Input } from "@/components/ui/input";
import { formatRelative, formatTime, formatDateDivider, isSameDay } from "@/lib/time";
import { ContactFollowUp } from "@/components/ContactFollowUp";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { TENANT_UPDATED, tenantConfig } from "@/lib/tenant";
import { PageHeading } from "@/components/layout/PageHeading";
import { AiSparkleIcon } from "@/components/icons/AiSparkleIcon";

const API = "/api-backend";
const API_PROXY = "/api-backend";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

interface Conversation {
  number: string;
  name: string;
  lastMessage: string;
  lastTimestamp: string;
}

interface WpMessage {
  sender: "user" | "ai";
  message: string;
  image?: string | null;
  button_text?: string;
  button_url?: string;
  timestamp: string;
  // Present on socket pushes (the saved document); the history endpoint omits it.
  number?: string;
}

interface SelectedFile {
  file: File;
  type: "image" | "document";
  previewURL: string;
}

const colors = [
  "from-rose-400 to-pink-500",
  "from-amber-400 to-orange-500",
  "from-emerald-400 to-teal-500",
  "from-sky-400 to-indigo-500",
  "from-violet-400 to-fuchsia-500",
];
const avatarColor = (s: string) => colors[(s || "a").charCodeAt(0) % colors.length];

// Do two WhatsApp numbers identify the same chat? Stored numbers can carry stray
// whitespace or formatting, so compare on digits alone. A missing number never
// matches — better to skip the live append (the next fetch shows it) than to drop
// someone else's message into the open conversation.
const digitsOf = (v?: string | null) => String(v ?? "").replace(/\D/g, "");
const sameNumber = (a?: string | null, b?: string | null) => {
  const [x, y] = [digitsOf(a), digitsOf(b)];
  return !!x && x === y;
};

// ── AttachmentMenu ─────────────────────────────────────────────
function AttachmentMenu({
  onSelect,
  onClose,
}: {
  onSelect: (type: "image" | "document") => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="absolute bottom-14 left-0 z-50 flex flex-col gap-1 rounded-xl bg-white py-2 shadow-xl dark:bg-[#1F2C34]"
      style={{ minWidth: 160, border: "1px solid #e9edef" }}
    >
      <button
        onClick={() => onSelect("image")}
        className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:text-[#E9EDEF] dark:hover:bg-white/10"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-100">
          <Image className="h-4 w-4 text-purple-600" />
        </span>
        Image
      </button>
      <button
        onClick={() => onSelect("document")}
        className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:text-[#E9EDEF] dark:hover:bg-white/10"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100">
          <FileText className="h-4 w-4 text-blue-600" />
        </span>
        Document
      </button>
    </div>
  );
}

// ── FilePreview ────────────────────────────────────────────────
function FilePreview({
  selected,
  onRemove,
}: {
  selected: SelectedFile;
  onRemove: () => void;
}) {
  return (
    <div
      className="flex items-center gap-3 border-t border-[#e9edef] bg-[#f0f2f5] px-4 py-3 dark:border-[#222D34] dark:bg-[#111B21]"
    >
      {selected.type === "image" ? (
        <img
          src={selected.previewURL}
          alt="preview"
          className="h-14 w-14 rounded-lg object-cover shadow-sm"
        />
      ) : (
        <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-blue-100">
          <FileText className="h-7 w-7 text-blue-600" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-gray-800">{selected.file.name}</p>
        <p className="text-xs text-gray-500 dark:text-[#8696A0]">
          {(selected.file.size / 1024).toFixed(1)} KB · {selected.type}
        </p>
      </div>
      <button
        onClick={onRemove}
        className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-200 transition-colors hover:bg-gray-300 dark:bg-white/10 dark:hover:bg-white/20"
      >
        <X className="h-4 w-4 text-gray-600" />
      </button>
    </div>
  );
}

// ── MessageBubble ──────────────────────────────────────────────
function MessageBubble({ msg }: { msg: WpMessage }) {
  const isUser = msg.sender === "user";
  return (
    <div className={cn("flex w-full", isUser ? "justify-start" : "justify-end")}>
      <div
        style={{
          borderRadius: isUser ? "0px 8px 8px 8px" : "8px 0px 8px 8px",
          maxWidth: "60%",
          boxShadow: "0 1px 2px rgba(0,0,0,0.15)",
        }}
        className={cn(
          "relative px-3 py-2 text-sm text-black dark:text-[#E9EDEF]",
          isUser ? "bg-white dark:bg-[#202C33]" : "bg-[#DCF8C6] dark:bg-[#005C4B]",
        )}
      >
        {msg.image && (
          <img
            src={msg.image}
            alt="attachment"
            className="mb-1 max-h-60 w-full cursor-pointer rounded-lg object-cover"
            onClick={() => window.open(msg.image!, "_blank")}
          />
        )}
        {msg.message && (
          <p className="whitespace-pre-wrap break-words leading-snug">{msg.message}</p>
        )}
        {msg.button_text && msg.button_url && (
          <a
            href={msg.button_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 flex items-center justify-center gap-1.5 rounded-md border-t border-black/10 pt-2 text-sm font-medium text-[#027eb5] hover:underline dark:border-white/10 dark:text-[#53bdeb]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {msg.button_text}
          </a>
        )}
        {msg.button_text && !msg.button_url && (
          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-black/10 pt-2 dark:border-white/10">
            {msg.button_text.split("|").map((label, i) => {
              const text = label.trim();
              if (!text) return null;
              return (
                <span
                  key={i}
                  className="rounded-full border border-[#027eb5]/30 bg-white/70 px-3 py-1 text-xs font-medium text-[#027eb5] dark:border-[#53bdeb]/30 dark:bg-white/10 dark:text-[#53bdeb]"
                >
                  {text}
                </span>
              );
            })}
          </div>
        )}
        <div className="mt-1 flex items-center justify-end gap-1">
          <span className="text-[11px] text-[#667781] dark:text-[#8696A0]">{formatTime(msg.timestamp)}</span>
          {!isUser && (
            <span className="flex" style={{ color: "#53bdeb" }}>
              <Check className="h-3 w-3 -mr-1.5" />
              <Check className="h-3 w-3" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// ── ChatInput ──────────────────────────────────────────────────
function ChatInput({
  draft,
  setDraft,
  onSend,
  selectedFile,
  setSelectedFile,
}: {
  draft: string;
  setDraft: (v: string) => void;
  onSend: () => void;
  selectedFile: SelectedFile | null;
  setSelectedFile: (f: SelectedFile | null) => void;
}) {
  const [showMenu, setShowMenu]   = useState(false);
  const imageInputRef             = useRef<HTMLInputElement>(null);
  const docInputRef               = useRef<HTMLInputElement>(null);

  const handleAttachSelect = (type: "image" | "document") => {
    setShowMenu(false);
    if (type === "image") imageInputRef.current?.click();
    else docInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, type: "image" | "document") => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_SIZE) {
      toast.error("File too large. Max size is 5MB.");
      return;
    }
    const previewURL = URL.createObjectURL(file);
    setSelectedFile({ file, type, previewURL });
    e.target.value = "";
  };

  const canSend = draft.trim() || selectedFile;

  return (
    <div className="shrink-0 bg-[#f0f2f5] dark:bg-[#111B21]">
      {/* File preview strip */}
      {selectedFile && (
        <FilePreview selected={selectedFile} onRemove={() => setSelectedFile(null)} />
      )}

      {/* Input row */}
      <div className="relative flex items-end gap-2 px-4 py-3">
        {/* Hidden file inputs */}
        <input ref={imageInputRef} type="file" accept="image/*" className="hidden"
          onChange={(e) => handleFileChange(e, "image")} />
        <input ref={docInputRef} type="file" accept=".pdf,.doc,.docx,.txt" className="hidden"
          onChange={(e) => handleFileChange(e, "document")} />

        {/* Attachment button + menu */}
        <div className="relative shrink-0">
          {showMenu && (
            <AttachmentMenu onSelect={handleAttachSelect} onClose={() => setShowMenu(false)} />
          )}
          <button
            onClick={() => setShowMenu((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#54656f] transition-colors hover:bg-gray-200 dark:text-[#8696A0] dark:hover:bg-white/10"
          >
            <Paperclip className="h-5 w-5" />
          </button>
        </div>

        {/* Text input */}
        <div
          style={{ borderRadius: "24px" }}
          className="flex flex-1 items-end bg-white px-4 py-2 shadow-sm dark:bg-[#1F2C34]"
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); }
            }}
            placeholder={selectedFile ? "Add a caption…" : "Type a message"}
            rows={1}
            className="max-h-32 flex-1 resize-none bg-transparent text-sm text-black outline-none placeholder:text-gray-400 dark:text-[#E9EDEF] dark:placeholder:text-[#8696A0]"
            style={{ lineHeight: "1.5" }}
          />
        </div>

        {/* Send button */}
        <button
          onClick={onSend}
          disabled={!canSend}
          style={{ backgroundColor: "#10B981", borderRadius: "50%", width: 44, height: 44 }}
          className="flex shrink-0 items-center justify-center shadow-md transition-opacity disabled:opacity-50"
        >
          <Send className="h-5 w-5 text-white" />
        </button>
      </div>
    </div>
  );
}

// ── WhatsAppInbox ──────────────────────────────────────────────
export default function WhatsAppInbox() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages]           = useState<WpMessage[]>([]);
  const [activeNumber, setActiveNumber]   = useState<string | null>(null);
  const [activeName, setActiveName]       = useState("");
  const [query, setQuery]                 = useState("");
  const [draft, setDraft]                 = useState("");
  const [loading, setLoading]             = useState(false);
  const [selectedFile, setSelectedFile]   = useState<SelectedFile | null>(null);
  const socketRef                         = useRef<Socket | null>(null);
  const bottomRef                         = useRef<HTMLDivElement>(null);
  // The socket handlers are registered once, so they read the open chat from a
  // ref — a captured activeNumber would be stale for every later message.
  const activeNumberRef                   = useRef<string | null>(null);
  // Header-switch state for numbers that have been flipped at least once, keyed
  // by digits so formatting differences between the conversation list and the
  // stored value can't cause a mismatch. Anything absent is ON — the default.
  const [toggleState, setToggleState]     = useState<Map<string, boolean>>(new Map());
  const [togglePending, setTogglePending] = useState(false);
  const isToggledOn = (number?: string | null) => toggleState.get(digitsOf(number)) ?? true;

  const userRole = localStorage.getItem("userRole") ?? "Admin";
  const userId   = localStorage.getItem("userId") ?? "";
  const isAdmin  = userRole === "Admin";
  const [searchParams] = useSearchParams();
  const wantNumber = searchParams.get("number");
  // Opened from Customers: the name to show until the contact replies.
  const wantName = searchParams.get("name") ?? "";

  const tenantId = localStorage.getItem("tenantId") ?? "";
  // Send webhook for the logged-in tenant. A tenant with no number connected
  // gets NO webhook — sending is disabled rather than quietly going out
  // through another tenant's WhatsApp number.
  // Kept in state so a webhook that arrives mid-session turns sending on
  // straight away (see refreshTenantSettings).
  const [wpWebhook, setWpWebhook] = useState(() => tenantConfig().whatsappWebhook);
  useEffect(() => {
    const sync = () => setWpWebhook(tenantConfig().whatsappWebhook);
    window.addEventListener(TENANT_UPDATED, sync);
    return () => window.removeEventListener(TENANT_UPDATED, sync);
  }, []);

  useEffect(() => {
    const socket = io();
    socketRef.current = socket;
    // Join the tenant-wide room so conversation-list updates for THIS tenant arrive.
    if (tenantId) socket.emit("join", `tenant:${tenantId}`);
    socket.on("new_message", (msg: WpMessage) => {
      // Only append to the chat that is actually open. Without this check a
      // message from another contact lands in the conversation on screen (the
      // conversation list, updated separately, still gets it either way).
      if (!sameNumber(msg.number, activeNumberRef.current)) return;
      setMessages((p) => [...p, msg]);
    });
    socket.on("conversation_updated", (updated: Conversation) => {
      setConversations((prev) => {
        const exists = prev.find((c) => c.number === updated.number);
        const next = exists
          ? prev.map((c) => (c.number === updated.number ? { ...c, ...updated } : c))
          : [updated, ...prev];
        return next.sort((a, b) => +new Date(b.lastTimestamp) - +new Date(a.lastTimestamp));
      });
    });
    return () => { socket.disconnect(); };
  }, [tenantId]);

  useEffect(() => {
    // Join the per-conversation room, namespaced by tenant, and leave it again on
    // switch — otherwise the socket stays subscribed to every chat ever opened.
    activeNumberRef.current = activeNumber;
    const socket = socketRef.current;
    if (!socket || !tenantId || !activeNumber) return;
    const room = `${tenantId}:${activeNumber}`;
    socket.emit("join", room);
    return () => { socket.emit("leave", room); };
  }, [activeNumber, tenantId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  useEffect(() => { fetchConversations(); fetchToggled(); }, []);
  useEffect(() => { if (activeNumber) fetchMessages(activeNumber); }, [activeNumber]);

  const fetchConversations = async () => {
    try {
      let data: Conversation[] = await fetch(`${API}/wp/conversations`).then((r) => r.json());

      // Employee: filter to only assigned leads
      if (!isAdmin && userId) {
        const assignments = await fetch(`${API_PROXY}/assignments/employee/${userId}`).then((r) => r.json());
        const assignedIds = new Set(
          (assignments as { contactId: string; channel: string }[])
            .filter((a) => a.channel === "whatsapp")
            .map((a) => a.contactId.replace(/^whatsapp-/, ""))
        );
        data = data.filter((c) => assignedIds.has(c.number));
      }

      setConversations(data);
      const target = wantNumber ? data.find((c) => sameNumber(c.number, wantNumber)) : null;
      if (target) { setActiveNumber(target.number); setActiveName(target.name); }
      else if (wantNumber) {
        // No history with this person yet — open an empty chat anyway, so a
        // first message (a template) can be sent to them from here.
        const fresh: Conversation = {
          number: digitsOf(wantNumber),
          name: wantName,
          lastMessage: "",
          lastTimestamp: new Date().toISOString(),
        };
        setConversations([fresh, ...data]);
        setActiveNumber(fresh.number);
        setActiveName(fresh.name);
      }
      else if (data.length && !activeNumber) { setActiveNumber(data[0].number); setActiveName(data[0].name); }
    } catch { toast.error("Failed to load conversations"); }
  };

  // Only numbers that have been flipped at least once come back; everything else
  // stays on the ON default.
  const fetchToggled = async () => {
    try {
      const rows: { number: string; enabled: boolean }[] =
        await fetch(`${API}/toggled-numbers`).then((r) => r.json());
      setToggleState(new Map(rows.map((r) => [digitsOf(r.number), r.enabled])));
    } catch { /* every switch shows its ON default; flipping one still works */ }
  };

  const setToggle = async (number: string, on: boolean) => {
    const key = digitsOf(number);
    const previous = toggleState.get(key);
    setTogglePending(true);
    // Optimistic — the switch should feel instant; rolled back if the call fails.
    setToggleState((prev) => new Map(prev).set(key, on));
    try {
      const res = await fetch(`${API}/toggled-numbers`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number, enabled: on }),
      });
      if (!res.ok) throw new Error("Failed");
    } catch {
      setToggleState((prev) => {
        const next = new Map(prev);
        // Restore exactly what was there — including "no entry at all".
        if (previous === undefined) next.delete(key); else next.set(key, previous);
        return next;
      });
      toast.error(`Could not switch ${on ? "on" : "off"}`);
    } finally {
      setTogglePending(false);
    }
  };

  const fetchMessages = async (number: string) => {
    setLoading(true);
    try {
      const data: WpMessage[] = await fetch(`${API}/wp/messages?number=${encodeURIComponent(number)}`).then((r) => r.json());
      setMessages(data);
    } catch { toast.error("Failed to load messages"); }
    finally { setLoading(false); }
  };

  const sendMessage = async () => {
    if ((!draft.trim() && !selectedFile) || !activeNumber) return;
    // No number connected for this tenant yet. Say so instead of posting to
    // someone else's webhook or failing silently.
    if (!wpWebhook) {
      toast.error("WhatsApp sending is not set up for this account yet.");
      return;
    }
    const text = draft.trim();
    const file = selectedFile;
    setDraft("");
    setSelectedFile(null);

    try {
      if (file) {
        // Send file via FormData to n8n webhook
        const formData = new FormData();
        formData.append("number", activeNumber);
        formData.append("name", activeName);
        formData.append("message", text);
        formData.append("fileType", file.type);
        formData.append("file", file.file);
        await fetch(wpWebhook, { method: "POST", body: formData });
      } else {
        await fetch(wpWebhook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ number: activeNumber, name: activeName, message: text }),
        });
      }
    } catch { toast.error("Failed to send message"); }
  };

  const filtered = conversations.filter((c) =>
    (c.name ?? "").toLowerCase().includes(query.toLowerCase()) ||
    (c.number ?? "").toLowerCase().includes(query.toLowerCase())
  );
  const active = conversations.find((c) => c.number === activeNumber) ?? null;

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden">
      <PageHeading title="WhatsApp" surface="card" />

      {/* ── LEFT: Conversation list ── */}
      <aside className={cn("flex w-full max-w-sm shrink-0 flex-col border-r border-border bg-card", activeNumber ? "hidden md:flex" : "flex")}>
        <div className="border-b border-border px-3 py-2">
          <div className="flex items-center gap-2 rounded-md border border-border bg-background px-3 h-9">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search or start new chat"
              className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
        </div>

        <ul className="flex-1 overflow-y-auto">
          {filtered.length === 0 && <li className="p-8 text-center text-sm text-muted-foreground">No conversations yet.</li>}
          {filtered.map((conv) => (
            <li key={conv.number}>
              <button onClick={() => { setActiveNumber(conv.number); setActiveName(conv.name); }}
                className={cn("flex w-full items-center gap-3 border-b border-border/50 px-4 py-3 text-left transition-colors",
                  activeNumber === conv.number ? "bg-muted" : "hover:bg-muted/50")}>
                <Avatar size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <p className="truncate text-sm font-medium text-foreground">{conv.name || conv.number}</p>
                    <span className="text-xs text-muted-foreground">{formatRelative(conv.lastTimestamp)}</span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{conv.lastMessage}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* ── RIGHT: Chat panel ── */}
      <section className={cn("flex min-w-0 flex-1 flex-col", activeNumber ? "flex" : "hidden md:flex")}>
        {!active ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-[#f0f2f5] text-gray-400 dark:bg-[#0B141A] dark:text-[#8696A0]">
            <svg className="h-20 w-20 opacity-20" viewBox="0 0 24 24" fill="#25D366">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
            <p className="text-lg font-light">Select a conversation to start</p>
          </div>
        ) : (
          <>
            <div className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-4">
              <button className="md:hidden mr-1 text-muted-foreground" onClick={() => setActiveNumber(null)}>
                <X className="h-5 w-5" />
              </button>
              <Avatar size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{active.name || active.number}</p>
                <p className="truncate text-xs text-muted-foreground">{active.number}</p>
              </div>
              {/* On/off for this chat — presence of the number in the collection.
                  Available to every user, no role check. */}
              <button
                type="button"
                disabled={togglePending}
                onClick={() => setToggle(active.number, !isToggledOn(active.number))}
                aria-pressed={isToggledOn(active.number)}
                title={isToggledOn(active.number) ? "AI replies are ON for this chat" : "AI replies are OFF for this chat"}
                aria-label={`Turn AI replies ${isToggledOn(active.number) ? "off" : "on"} for ${active.name || active.number}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 leading-none transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
              >
                <span
                  className={cn(
                    "text-[13px] font-semibold leading-none",
                    isToggledOn(active.number) ? "text-foreground" : "text-muted-foreground/60"
                  )}
                >
                  Ai
                </span>
                <AiSparkleIcon
                  className={cn(
                    "h-[24px] w-[24px] transition-all",
                    isToggledOn(active.number) ? "opacity-100" : "opacity-45 grayscale"
                  )}
                />
              </button>
              {/* Pulled in a little: these two controls belong together. */}
              <span className="-ml-2 inline-flex">
                <ContactFollowUp channel="whatsapp" contactId={active.number} contactName={active.name} />
              </span>
            </div>

            {/* wa-wallpaper carries both themes — beige, or WhatsApp's dark
                chat background. See index.css. */}
            <div className="wa-wallpaper flex-1 overflow-y-auto px-4 py-4">
              {loading ? (
                <p className="text-center text-sm text-gray-500 dark:text-[#8696A0]">Loading messages…</p>
              ) : (
                <div className="flex flex-col gap-1">
                  {messages.length === 0 && (
                    <p className="text-center text-sm text-gray-500 dark:text-[#8696A0]">No messages yet.</p>
                  )}
                  {messages.map((m, i) => {
                    const showDivider = i === 0 || !isSameDay(messages[i - 1].timestamp, m.timestamp);
                    return (
                      <Fragment key={i}>
                        {showDivider && (
                          <div className="my-2 flex justify-center">
                            <span className="rounded-md bg-white/90 px-3 py-1 text-xs font-medium text-gray-500 shadow-sm dark:bg-[#182229] dark:text-[#8696A0]">
                              {formatDateDivider(m.timestamp)}
                            </span>
                          </div>
                        )}
                        <MessageBubble msg={m} />
                      </Fragment>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>
              )}
            </div>

            <ChatInput
              draft={draft} setDraft={setDraft} onSend={sendMessage}
              selectedFile={selectedFile} setSelectedFile={setSelectedFile}
            />
          </>
        )}
      </section>
    </div>
  );
}
