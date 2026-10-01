require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const express    = require("express");
const http       = require("http");
const { Server } = require("socket.io");
const cors       = require("cors");

const connectDB  = require("./config/db");

const conversationsRouter = require("./routes/conversations");
const messagesRouter      = require("./routes/messages");
const chatRouter          = require("./routes/chat");
const profileRouter       = require("./routes/profile");
const wpRouter            = require("./routes/wp");
const fbRouter            = require("./routes/fb");
const instaRouter         = require("./routes/insta");
const scheduleRouter      = require("./routes/schedule");
const assignmentsRouter   = require("./routes/assignments");
const userSessionsRouter  = require("./routes/userSessions");
const statsRouter         = require("./routes/stats");
const contactStatusRouter = require("./routes/contactStatus");
const demoRouter          = require("./routes/demo");
const unitStatusRouter    = require("./routes/unitStatus");
const toggledNumbersRouter = require("./routes/toggledNumbers");
const leadScoresRouter     = require("./routes/leadScores");
const adminRouter          = require("./routes/admin");
const projectsRouter       = require("./routes/projects");
const customersRouter      = require("./routes/customers");
const templatesRouter      = require("./routes/templates");
const { UPLOAD_ROOT, PUBLIC_PREFIX } = require("./services/projectFiles");
const r2 = require("./services/r2");
const { seedTenants }     = require("./config/seedTenants");
const { seedAdmins }      = require("./controllers/profileController");
const { seedToggledNumbers } = require("./config/seedToggledNumbers");
const { startLeadScoring }   = require("./services/leadScoringRunner");

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, { cors: { origin: "*" } });
const PORT   = process.env.PORT || 5000;

app.use(cors({ origin: "*" }));
app.use(express.json());
app.set("io", io);

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ── Routes ──
app.use("/conversations", conversationsRouter);
app.use("/messages",      messagesRouter);
app.use("/api/chat",      chatRouter);
app.use("/profile",       profileRouter);
app.use("/wp",            wpRouter);
app.use("/fb",            fbRouter);
app.use("/insta",         instaRouter);
app.use("/api/schedule",  scheduleRouter);
app.use("/assignments",   assignmentsRouter);
app.use("/user-sessions", userSessionsRouter);
app.use("/stats",         statsRouter);
app.use("/contact-status", contactStatusRouter);
app.use("/demo-request",   demoRouter);
app.use("/unit-status",    unitStatusRouter);
app.use("/toggled-numbers", toggledNumbersRouter);
app.use("/lead-scores",     leadScoresRouter);
app.use("/projects",        projectsRouter);
app.use("/customers",       customersRouter);
app.use("/templates",       templatesRouter);
// Uploaded project files (images, floor plans, brochures). Read-only, no
// directory listings; nosniff so a file is only ever treated as its own type.
app.use(PUBLIC_PREFIX, express.static(UPLOAD_ROOT, {
  index: false,
  dotfiles: "deny",
  maxAge: "7d",
  setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff"),
}));
// Platform panel — cross-tenant, guarded by requirePlatformAdmin inside.
app.use("/admin",           adminRouter);

// 404
app.use((req, res) => res.status(404).json({ error: `Route ${req.method} ${req.url} not found` }));

// Global error handler
app.use((err, req, res, next) => {
  console.error("[ERROR]", err.message);
  res.status(500).json({ error: err.message });
});

// ── Socket.io ──
io.on("connection", (socket) => {
  console.log("🔌 Socket connected:", socket.id);
  // Rooms are tenant-namespaced (e.g. "tenant:<tid>" for conversation-list updates,
  // "<tid>:<number>" / "<tid>:<senderId>" for a single conversation's message stream).
  // The client composes the room string from its own tenant id.
  socket.on("join", (room) => {
    if (!room) return;
    socket.join(room);
    console.log(`Socket ${socket.id} joined room: ${room}`);
  });
  // Clients leave a conversation room when they switch chats — without this a
  // socket keeps receiving messages for every conversation it ever opened.
  socket.on("leave", (room) => {
    if (!room) return;
    socket.leave(room);
    console.log(`Socket ${socket.id} left room: ${room}`);
  });
  socket.on("disconnect", () => {
    console.log("🔌 Socket disconnected:", socket.id);
  });
});

// ── Toggle rows ──
// Every WhatsApp number gets a toggled_numbers row (enabled by default), so a
// fresh database — a new VPS with its own Mongo — fills itself in.
//
// Runs AFTER listen so a large history can't delay the port opening, then
// repeats: n8n can insert into wp_messages directly, bypassing the API hook
// that would otherwise create the row. TOGGLE_SEED_INTERVAL_MIN=0 turns the
// repeat off. Re-running is safe — $setOnInsert never revives a number that
// someone switched OFF.
const SEED_INTERVAL_MIN = Number(process.env.TOGGLE_SEED_INTERVAL_MIN ?? 30);

const runToggledNumberSeed = async (label) => {
  try {
    const { scanned, inserted } = await seedToggledNumbers();
    if (inserted || label === "startup")
      console.log(`✅ Toggled numbers (${label}): ${scanned} number(s), ${inserted} new row(s)`);
  } catch (err) {
    console.warn(`⚠️  Toggled-number seed (${label}) failed:`, err.message);
  }
};

const startToggledNumberSeed = () => {
  runToggledNumberSeed("startup");
  if (SEED_INTERVAL_MIN > 0) {
    setInterval(() => runToggledNumberSeed("sweep"), SEED_INTERVAL_MIN * 60_000).unref();
  }
};

// ── Start ──
const start = async () => {
  await connectDB();
  await seedTenants();   // tenants must exist before admins get a tenant_id
  await seedAdmins();
  server.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`   Local:        http://localhost:${PORT}`);
    console.log(`   n8n use this: http://192.168.1.14:${PORT}`);
    console.log(
      r2.isEnabled
        ? `   Project files: Cloudflare R2 (${r2.bucket}) -> ${r2.publicBase}`
        : `   Project files: local disk (${UPLOAD_ROOT}) - set the R2_* vars in .env to use Cloudflare`
    );
    startToggledNumberSeed();
    startLeadScoring();
  });
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") console.error(`❌ Port ${PORT} already in use`);
    else console.error("❌ Server error:", err.message);
    process.exit(1);
  });
};

start();
