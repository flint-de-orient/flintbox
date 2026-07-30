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
const { seedTenants }     = require("./config/seedTenants");
const { seedAdmins }      = require("./controllers/profileController");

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

// ── Start ──
const start = async () => {
  await connectDB();
  await seedTenants();   // tenants must exist before admins get a tenant_id
  await seedAdmins();
  server.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`   Local:        http://localhost:${PORT}`);
    console.log(`   n8n use this: http://192.168.1.14:${PORT}`);
  });
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") console.error(`❌ Port ${PORT} already in use`);
    else console.error("❌ Server error:", err.message);
    process.exit(1);
  });
};

start();
