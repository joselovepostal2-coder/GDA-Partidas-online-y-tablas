const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(express.json({ limit: "32kb" }));
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.ALLOWED_ORIGIN || "*", methods: ["GET", "POST"] },
  transports: ["websocket", "polling"]
});

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || __dirname;
const SCORES_FILE = path.join(DATA_DIR, "leaderboard.json");
const rooms = new Map();
const playerRoom = new Map();
const scores = loadScores();

function loadScores() {
  try {
    const parsed = JSON.parse(fs.readFileSync(SCORES_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
function saveScores() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(SCORES_FILE, JSON.stringify(scores, null, 2));
}
function cleanName(value) {
  return String(value || "Jugador").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 18) || "Jugador";
}
function cleanCode(value) {
  return String(value || "").toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 6);
}
function publicRoom(room) {
  return { code: room.code, players: [...room.players.values()].map(p => ({
    id: p.id, name: p.name, kaiju: p.kaiju, ready: p.ready
  })) };
}
function leaveRoom(socket) {
  const code = playerRoom.get(socket.id);
  if (!code) return;
  const room = rooms.get(code);
  playerRoom.delete(socket.id);
  if (!room) return;
  room.players.delete(socket.id);
  socket.leave(code);
  if (room.players.size === 0) rooms.delete(code);
  else {
    const nextHost = room.players.values().next().value;
    nextHost.host = true;
    io.to(code).emit("room:update", publicRoom(room));
    io.to(code).emit("match:opponent-left");
  }
}
function makeCode() {
  let code;
  do { code = Math.random().toString(16).slice(2, 8).toUpperCase().padEnd(6, "0"); }
  while (rooms.has(code));
  return code;
}

app.get("/health", (_req, res) => res.json({ ok: true, service: "GDA Online", rooms: rooms.size }));
app.get("/api/leaderboard", (_req, res) => {
  const limit = Math.min(100, Math.max(1, Number(_req.query.limit) || 20));
  res.json(scores.slice().sort((a,b) => b.wins - a.wins || b.points - a.points).slice(0, limit));
});

io.on("connection", socket => {
  socket.emit("online:connected", { id: socket.id });

  socket.on("room:create", payload => {
    leaveRoom(socket);
    const code = makeCode();
    const room = { code, players: new Map() };
    room.players.set(socket.id, { id: socket.id, name: cleanName(payload && payload.name), kaiju: null, ready: false, host: true });
    rooms.set(code, room);
    playerRoom.set(socket.id, code);
    socket.join(code);
    socket.emit("room:created", publicRoom(room));
    io.to(code).emit("room:update", publicRoom(room));
  });

  socket.on("room:join", payload => {
    const code = cleanCode(payload && payload.code);
    const room = rooms.get(code);
    if (!room) return socket.emit("online:error", { message: "No existe esa sala." });
    if (room.players.size >= 2) return socket.emit("online:error", { message: "La sala ya está llena." });
    leaveRoom(socket);
    room.players.set(socket.id, { id: socket.id, name: cleanName(payload && payload.name), kaiju: null, ready: false, host: false });
    playerRoom.set(socket.id, code);
    socket.join(code);
    io.to(code).emit("room:update", publicRoom(room));
    socket.emit("room:joined", publicRoom(room));
  });

  socket.on("player:select", payload => {
    const room = rooms.get(playerRoom.get(socket.id));
    const player = room && room.players.get(socket.id);
    if (!player) return;
    player.kaiju = String(payload && payload.kaiju || "").slice(0, 50);
    player.ready = false;
    io.to(room.code).emit("room:update", publicRoom(room));
  });

  socket.on("player:ready", () => {
    const room = rooms.get(playerRoom.get(socket.id));
    const player = room && room.players.get(socket.id);
    if (!player) return;
    player.ready = true;
    io.to(room.code).emit("room:update", publicRoom(room));
    if (room.players.size === 2 && [...room.players.values()].every(p => p.ready && p.kaiju)) {
      io.to(room.code).emit("match:start", { players: publicRoom(room).players });
    }
  });

  // Relay compact game snapshots; the game remains responsible for simulation/rendering.
  socket.on("match:state", state => {
    const room = rooms.get(playerRoom.get(socket.id));
    if (!room || room.players.size !== 2 || !state || typeof state !== "object") return;
    socket.to(room.code).volatile.emit("match:state", {
      x: Number(state.x) || 0, y: Number(state.y) || 0,
      vx: Number(state.vx) || 0, vy: Number(state.vy) || 0,
      facing: state.facing === -1 ? -1 : 1,
      animation: String(state.animation || "idle").slice(0, 24),
      health: Math.max(0, Math.min(1000000, Number(state.health) || 0)),
      energy: Math.max(0, Math.min(1000000, Number(state.energy) || 0)),
      action: String(state.action || "").slice(0, 32),
      at: Date.now()
    });
  });

  socket.on("match:result", result => {
    const room = rooms.get(playerRoom.get(socket.id));
    if (!room || room.players.size !== 2) return;
    const winner = room.players.get(socket.id);
    const loser = [...room.players.values()].find(p => p.id !== socket.id);
    const points = Math.max(0, Math.min(1000, Number(result && result.points) || 0));
    let row = scores.find(s => s.name.toLowerCase() === winner.name.toLowerCase());
    if (!row) { row = { name: winner.name, wins: 0, losses: 0, points: 0 }; scores.push(row); }
    row.wins += 1; row.points += points;
    if (loser) {
      let other = scores.find(s => s.name.toLowerCase() === loser.name.toLowerCase());
      if (!other) { other = { name: loser.name, wins: 0, losses: 0, points: 0 }; scores.push(other); }
      other.losses += 1;
    }
    saveScores();
    io.to(room.code).emit("leaderboard:update", scores.slice().sort((a,b) => b.wins - a.wins || b.points - a.points).slice(0, 20));
  });

  socket.on("room:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

server.listen(PORT, () => console.log(`GDA Online listening on ${PORT}`));
