import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("chess.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    fen TEXT,
    pgn TEXT,
    white TEXT,
    black TEXT,
    result TEXT,
    timestamp INTEGER,
    mode TEXT
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
  CREATE TABLE IF NOT EXISTS stats (
    id TEXT PRIMARY KEY,
    wins INTEGER DEFAULT 0,
    losses INTEGER DEFAULT 0,
    draws INTEGER DEFAULT 0,
    xp INTEGER DEFAULT 0,
    level INTEGER DEFAULT 1
  );
  INSERT OR IGNORE INTO stats (id, wins, losses, draws, xp, level) VALUES ('user', 0, 0, 0, 0, 1);
`);

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/games", (req, res) => {
    const games = db.prepare("SELECT * FROM games ORDER BY timestamp DESC").all();
    res.json(games);
  });

  app.post("/api/games", (req, res) => {
    const { id, fen, pgn, white, black, result, timestamp, mode } = req.body;
    db.prepare(`
      INSERT OR REPLACE INTO games (id, fen, pgn, white, black, result, timestamp, mode)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, fen, pgn, white, black, result, timestamp, mode);
    res.json({ success: true });
  });

  app.get("/api/settings", (req, res) => {
    const settings = db.prepare("SELECT * FROM settings").all();
    const result: Record<string, string> = {};
    settings.forEach((s: any) => (result[s.key] = s.value));
    res.json(result);
  });

  app.post("/api/settings", (req, res) => {
    const { key, value } = req.body;
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(key, value);
    res.json({ success: true });
  });

  app.get("/api/stats", (req, res) => {
    const stats = db.prepare("SELECT * FROM stats WHERE id = 'user'").get();
    res.json(stats);
  });

  app.post("/api/stats/update", (req, res) => {
    const { result } = req.body; // 'win', 'loss', 'draw'
    const stats = db.prepare("SELECT * FROM stats WHERE id = 'user'").get() as any;
    
    let { wins, losses, draws, xp, level } = stats;
    if (result === 'win') {
      wins++;
      xp += 100;
    } else if (result === 'loss') {
      losses++;
      xp += 20;
    } else {
      draws++;
      xp += 50;
    }

    // Simple level up logic
    if (xp >= level * 500) {
      xp -= level * 500;
      level++;
    }

    db.prepare(`
      UPDATE stats SET wins = ?, losses = ?, draws = ?, xp = ?, level = ? WHERE id = 'user'
    `).run(wins, losses, draws, xp, level);
    
    res.json({ wins, losses, draws, xp, level });
  });

  // Socket.io for Multiplayer
  const rooms = new Map<string, { white?: string; black?: string }>();

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join-room", (roomId) => {
      socket.join(roomId);
      let room = rooms.get(roomId);
      if (!room) {
        room = {};
        rooms.set(roomId, room);
      }

      let color: "w" | "b" | "observer" = "observer";
      if (!room.white) {
        room.white = socket.id;
        color = "w";
      } else if (!room.black) {
        room.black = socket.id;
        color = "b";
      }

      socket.emit("assigned-color", color);
      io.to(roomId).emit("player-joined", { color, id: socket.id });
    });

    socket.on("move", ({ roomId, move }) => {
      socket.to(roomId).emit("move", move);
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
      // Cleanup rooms
      rooms.forEach((room, roomId) => {
        if (room.white === socket.id) room.white = undefined;
        if (room.black === socket.id) room.black = undefined;
        if (!room.white && !room.black) rooms.delete(roomId);
      });
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
