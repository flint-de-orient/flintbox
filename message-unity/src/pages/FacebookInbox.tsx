import { useEffect, useRef, useState } from "react";
import { Search, Send, Smile, MoreHorizontal, PenSquare, X, Tag, UserPlus } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { formatRelative, formatTime, formatDateDivider, isSameDay } from "@/lib/time";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { io } from "socket.io-client";
import { useSearchParams } from "react-router-dom";

const API = "/api-backend";
const API_PROXY = "/api-backend";

interface Conversation {
  senderId: string;
  name: string;
  lastMessage: string;
  lastTimestamp: string;
}

interface FbMessage {
  sender: "user" | "ai";
  message: string;
  image?: string | null;
  timestamp: string;
}

const colors = [
  "from-rose-400 to-pink-500",
  "from-amber-400 to-orange-500",
  "from-emerald-400 to-teal-500",
  "from-sky-400 to-indigo-500",
  "from-violet-400 to-fuchsia-500",
];
const avatarColor = (s: string) => colors[(s || "a").charCodeAt(0) % colors.length];

function groupMessages(msgs: FbMessage[]) {
  const groups: { timestamp: string; items: FbMessage[] }[] = [];
  msgs.forEach((m) => {
    const last = groups[groups.length - 1];
    const diff = last
      ? (new Date(m.timestamp).getTime() - new Date(last.items[last.items.length - 1].timestamp).getTime()) / 60000
      : Infinity;
    if (!last || diff > 5) groups.push({ timestamp: m.timestamp, items: [m] });
    else last.items.push(m);
  });
  return groups;
}

function MessageBubble({ msg, convName, convSenderId }: { msg: FbMessage; convName: string; convSenderId: string }) {
  const isUser = msg.sender === "user";
  return (
    <div className={cn("flex items-end gap-2 w-full", isUser ? "justify-start" : "justify-end")}>
      {isUser && (
        <div className="shrink-0 mb-0.5">
          <Avatar name={convName || convSenderId} color={avatarColor(convSenderId)} size={28} />
        </div>
      )}
      <div className={cn("flex flex-col max-w-[62%]", isUser ? "items-start" : "items-end")}>
        {msg.image && (
          <img
            src={msg.image}
            alt="attachment"
            className="mb-1 max-h-56 rounded-2xl object-cover cursor-pointer"
            onClick={() => window.open(msg.image!, "_blank")}
          />
        )}
        {msg.message && (
          <div className={cn(
            "px-4 py-2.5 text-sm leading-snug",
            isUser
              ? "bg-muted text-foreground rounded-2xl rounded-bl-md"
              : "bg-purple-600 text-white rounded-2xl rounded-br-md"
          )}>
            <p className="whitespace-pre-wrap break-words">{msg.message}</p>
          </div>
        )}
        <div className={cn("flex items-center gap-1 mt-0.5", isUser ? "flex-row" : "flex-row-reverse")}>
          <span className="text-[10px] text-muted-foreground">{formatTime(msg.timestamp)}</span>
        </div>
      </div>
      {!isUser && <div className="w-7 shrink-0" />}
    </div>
  );
}

export default function FacebookInbox() {
  const [conversations, setConversations]   = useState<Conversation[]>([]);
  const [messages, setMessages]             = useState<FbMessage[]>([]);
  const [activeSenderId, setActiveSenderId] = useState<string | null>(null);
  const [activeName, setActiveName]         = useState("");
  const [query, setQuery]                   = useState("");
  const [draft, setDraft]                   = useState("");
  const [loading, setLoading]               = useState(false);
  const [showDetails, setShowDetails]       = useState(false);
  const [assignedTo, setAssignedTo]         = useState("Unassigned");
  const [tags, setTags]                     = useState<string[]>([]);
  const [tagInput, setTagInput]             = useState("");
  const [notes, setNotes]                   = useState<{ id: string; text: string; ts: string }[]>([]);
  const [noteInput, setNoteInput]           = useState("");
  const bottomRef                           = useRef<HTMLDivElement>(null);

  const userRole = localStorage.getItem("userRole") ?? "Admin";
  const userId   = localStorage.getItem("userId") ?? "";
  const isAdmin  = userRole === "Admin";
  const [searchParams] = useSearchParams();
  const wantSenderId = searchParams.get("senderId");

  useEffect(() => { fetchConversations(); }, []);
  useEffect(() => { if (activeSenderId) fetchMessages(activeSenderId); }, [activeSenderId]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const tenantId = localStorage.getItem("tenantId") ?? "";

  useEffect(() => {
    const socket = io();
    // Join the tenant-wide room for conversation-list updates for THIS tenant.
    if (tenantId) socket.emit("join", `tenant:${tenantId}`);
    socket.on("fb_new_message", (msg: FbMessage & { senderId: string }) => {
      setMessages((prev) => msg.senderId === activeSenderId ? [...prev, msg] : prev);
      setConversations((prev) =>
        prev.map((c) => c.senderId === msg.senderId
          ? { ...c, lastMessage: msg.message, lastTimestamp: msg.timestamp }
          : c
        )
      );
    });
    socket.on("fb_conversation_updated", (u: Conversation) => {
      setConversations((prev) => {
        const exists = prev.find((c) => c.senderId === u.senderId);
        if (exists) return prev.map((c) => c.senderId === u.senderId ? { ...c, ...u } : c);
        return [u, ...prev];
      });
    });
    if (activeSenderId && tenantId) socket.emit("join", `${tenantId}:${activeSenderId}`);
    return () => { socket.disconnect(); };
  }, [activeSenderId, tenantId]);

  const fetchConversations = async () => {
    try {
      let data: Conversation[] = await fetch(`${API}/fb/conversations`).then((r) => r.json());

      // Employee: filter to only assigned leads
      if (!isAdmin && userId) {
        const assignments = await fetch(`${API_PROXY}/assignments/employee/${userId}`).then((r) => r.json());
        const assignedIds = new Set(
          (assignments as { contactId: string; channel: string }[])
            .filter((a) => a.channel === "facebook")
            .map((a) => a.contactId.replace(/^facebook-/, ""))
        );
        data = data.filter((c) => assignedIds.has(c.senderId));
      }

      setConversations(data);
      const target = wantSenderId ? data.find((c) => c.senderId === wantSenderId) : null;
      if (target) {
        setActiveSenderId(target.senderId);
        setActiveName(target.name);
      } else if (data.length && !activeSenderId) {
        setActiveSenderId(data[0].senderId);
        setActiveName(data[0].name);
      }
    } catch { toast.error("Failed to load conversations"); }
  };

  const fetchMessages = async (senderId: string) => {
    setLoading(true);
    try {
      const data: FbMessage[] = await fetch(
        `${API}/fb/messages?senderId=${encodeURIComponent(senderId)}`
      ).then((r) => r.json());
      setMessages(data);
    } catch { toast.error("Failed to load messages"); }
    finally { setLoading(false); }
  };

  const sendMessage = async () => {
    if (!draft.trim() || !activeSenderId) return;
    const text = draft.trim();
    setDraft("");
    try {
      const data = await fetch(`${API}/fb/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senderId: activeSenderId, name: activeName, message: text, sender: "ai" }),
      }).then((r) => r.json());
      if (data.success) {
        setMessages((prev) => [...prev, data.data]);
        setConversations((prev) =>
          prev.map((c) => c.senderId === activeSenderId
            ? { ...c, lastMessage: text, lastTimestamp: new Date().toISOString() }
            : c
          )
        );
      }
    } catch { toast.error("Failed to send message"); }
  };

  const addTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      setTags((p) => [...p, tagInput.trim()]);
      setTagInput("");
    }
  };

  const addNote = () => {
    if (noteInput.trim()) {
      setNotes((p) => [...p, { id: crypto.randomUUID(), text: noteInput.trim(), ts: new Date().toISOString() }]);
      setNoteInput("");
    }
  };

  const filtered = conversations.filter((c) =>
    (c.name ?? "").toLowerCase().includes(query.toLowerCase())
  );

  const active  = conversations.find((c) => c.senderId === activeSenderId) ?? null;
  const grouped = groupMessages(messages);

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden bg-card">

      {/* ── LEFT SIDEBAR ── */}
      <aside className={cn(
        "flex w-full max-w-[340px] shrink-0 flex-col border-r border-border bg-card",
        activeSenderId ? "hidden md:flex" : "flex"
      )}>
        <div className="flex items-center justify-between px-4 pt-5 pb-3">
          <h1 className="text-2xl font-bold text-foreground">Chats</h1>
          <div className="flex items-center gap-1">
            <button className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted">
              <MoreHorizontal className="h-5 w-5" />
            </button>
            <button className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted">
              <PenSquare className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="px-4 pb-3">
          <div className="flex items-center gap-2 rounded-full bg-muted px-3 h-9">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Messenger"
              className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
        </div>

        <ul className="flex-1 overflow-y-auto">
          {filtered.length === 0 && (
            <li className="p-8 text-center text-sm text-muted-foreground">No conversations yet.</li>
          )}
          {filtered.map((conv) => (
            <li key={conv.senderId}>
              <button
                onClick={() => { setActiveSenderId(conv.senderId); setActiveName(conv.name); setShowDetails(false); }}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors rounded-xl mx-1",
                  activeSenderId === conv.senderId ? "bg-blue-50 dark:bg-blue-900/30" : "hover:bg-muted"
                )}
              >
                <div className="relative shrink-0">
                  <Avatar name={conv.name || conv.senderId} color={avatarColor(conv.senderId)} size={48} />
                  <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-card bg-green-500" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-foreground">{conv.name || conv.senderId}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {conv.lastMessage ? `${conv.lastMessage.slice(0, 30)}${conv.lastMessage.length > 30 ? "…" : ""}` : ""}
                    {conv.lastTimestamp && (
                      <span className="text-muted-foreground"> · {formatRelative(conv.lastTimestamp)}</span>
                    )}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* ── RIGHT CHAT AREA ── */}
      <section className={cn(
        "flex min-w-0 flex-1 flex-col bg-card",
        activeSenderId ? "flex" : "hidden md:flex"
      )}>
        {!active ? (
          <div className="flex flex-1 items-center justify-center text-muted-foreground">
            <div className="flex flex-col items-center gap-3">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-muted">
                <svg className="h-10 w-10 text-muted-foreground" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2.04C6.5 2.04 2 6.53 2 12.06C2 17.06 5.66 21.21 10.44 21.96V14.96H7.9V12.06H10.44V9.85C10.44 7.34 11.93 5.96 14.22 5.96C15.31 5.96 16.45 6.15 16.45 6.15V8.62H15.19C13.95 8.62 13.56 9.39 13.56 10.18V12.06H16.34L15.89 14.96H13.56V21.96C18.34 21.21 22 17.06 22 12.06C22 6.53 17.5 2.04 12 2.04Z"/>
                </svg>
              </div>
              <p className="text-sm">Select a conversation to start chatting</p>
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <header className="flex h-[60px] shrink-0 items-center gap-3 border-b border-border bg-card px-4">
              <button className="md:hidden mr-1 text-muted-foreground" onClick={() => setActiveSenderId(null)}>←</button>
              <Avatar name={active.name || active.senderId} color={avatarColor(active.senderId)} size={38} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-foreground">{active.name || active.senderId}</p>
              </div>
              <button
                onClick={() => setShowDetails((v) => !v)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <MoreHorizontal className="h-5 w-5" />
              </button>
            </header>

            {/* Body row: messages + details panel */}
            <div className="flex min-h-0 flex-1">

              {/* Messages */}
              <div className="flex-1 overflow-y-auto bg-card px-4 py-4">
                {loading ? (
                  <p className="text-center text-sm text-muted-foreground">Loading messages…</p>
                ) : (
                  <div className="mx-auto flex max-w-2xl flex-col gap-1">
                    {messages.length === 0 && (
                      <p className="text-center text-sm text-muted-foreground">No messages yet.</p>
                    )}
                    {grouped.map((group, gi) => (
                      <div key={gi} className="flex flex-col gap-1">
                        {(gi === 0 || !isSameDay(grouped[gi - 1].timestamp, group.timestamp)) && (
                          <div className="my-2 flex justify-center">
                            <span className="rounded-md bg-muted px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm">
                              {formatDateDivider(group.timestamp)}
                            </span>
                          </div>
                        )}
                        <div className="my-3 flex items-center justify-center">
                          <span className="text-[11px] font-medium text-muted-foreground">{formatTime(group.timestamp)}</span>
                        </div>
                        {group.items.map((m, mi) => (
                          <MessageBubble
                            key={`${gi}-${mi}`}
                            msg={m}
                            convName={active.name}
                            convSenderId={active.senderId}
                          />
                        ))}
                      </div>
                    ))}
                    <div ref={bottomRef} />
                  </div>
                )}
              </div>

              {/* Lead Details Panel */}
              {showDetails && (
                <aside className="w-72 shrink-0 border-l border-border bg-card flex flex-col overflow-y-auto">
                  <div className="flex items-center justify-between px-4 py-4 border-b border-border">
                    <p className="text-sm font-semibold text-foreground">Lead details</p>
                    <button onClick={() => setShowDetails(false)} className="text-muted-foreground hover:text-foreground">
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-col items-center px-4 pt-5 pb-4 border-b border-border">
                    <Avatar name={active.name || active.senderId} color={avatarColor(active.senderId)} size={56} />
                    <p className="mt-3 text-base font-bold text-foreground">{active.name || active.senderId}</p>
                    <p className="text-xs text-muted-foreground">@{active.name?.toLowerCase().replace(/\s+/g, ".") || active.senderId}</p>
                    <span className="mt-2 rounded-full bg-blue-50 dark:bg-blue-900/30 px-3 py-0.5 text-xs font-medium text-blue-600 dark:text-blue-300">new</span>
                  </div>

                  <div className="flex flex-col gap-5 px-4 py-4">
                    {/* Assigned to */}
                    <div>
                      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <UserPlus className="h-3.5 w-3.5" /> Assigned to
                      </p>
                      <select
                        value={assignedTo}
                        onChange={(e) => setAssignedTo(e.target.value)}
                        className="w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground outline-none focus:border-purple-300"
                      >
                        <option>Unassigned</option>
                        <option>Alex Chen</option>
                        <option>Sara Kim</option>
                        <option>John Doe</option>
                      </select>
                    </div>

                    {/* Tags */}
                    <div>
                      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <Tag className="h-3.5 w-3.5" /> Tags
                      </p>
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {tags.length === 0 && <p className="text-xs text-muted-foreground">No tags yet.</p>}
                        {tags.map((t) => (
                          <span key={t} className="flex items-center gap-1 rounded-full bg-purple-50 dark:bg-purple-900/30 px-2.5 py-0.5 text-xs font-medium text-purple-700 dark:text-purple-300">
                            {t}
                            <button onClick={() => setTags((p) => p.filter((x) => x !== t))} className="text-purple-400 dark:text-purple-500 hover:text-purple-700 dark:hover:text-purple-300">
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          value={tagInput}
                          onChange={(e) => setTagInput(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && addTag()}
                          placeholder="Add tag…"
                          className="flex-1 rounded-lg border border-border bg-muted px-3 py-1.5 text-xs outline-none focus:border-purple-300"
                        />
                        <button onClick={addTag} className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">Add</button>
                      </div>
                    </div>

                    {/* Notes */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Notes</p>
                      <div className="mb-2 flex flex-col gap-2">
                        {notes.length === 0 && <p className="text-xs text-muted-foreground">No notes yet.</p>}
                        {notes.map((n) => (
                          <div key={n.id} className="rounded-xl bg-muted px-3 py-2.5 text-sm text-foreground">
                            <p>{n.text}</p>
                            <p className="mt-1 text-[10px] text-muted-foreground">{formatTime(n.ts)}</p>
                          </div>
                        ))}
                      </div>
                      <textarea
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Write a note…"
                        rows={2}
                        className="w-full resize-none rounded-lg border border-border bg-muted px-3 py-2 text-xs outline-none focus:border-purple-300"
                      />
                      <button
                        onClick={addNote}
                        disabled={!noteInput.trim()}
                        className="mt-1.5 w-full rounded-md bg-primary py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-40"
                      >
                        Add note
                      </button>
                    </div>
                  </div>
                </aside>
              )}

            </div>{/* end body row */}

            {/* Input bar */}
            <footer className="shrink-0 border-t border-border bg-card px-3 py-2.5">
              <div className="mx-auto flex max-w-2xl items-center gap-1">
                <div className="relative flex flex-1 items-center">
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
                    }}
                    placeholder="Aa"
                    rows={1}
                    className="w-full resize-none rounded-full bg-muted py-2 pl-4 pr-10 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring max-h-28"
                    style={{ lineHeight: "1.5" }}
                  />
                  <button className="absolute right-3 text-muted-foreground hover:text-yellow-400">
                    <Smile className="h-5 w-5" />
                  </button>
                </div>
                <button
                  onClick={sendMessage}
                  disabled={!draft.trim()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"
                  style={{ color: "#10B981" }}
                >
                  <Send className="h-5 w-5" />
                </button>
              </div>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
