(function (global) {
  "use strict";

  const PLAYER_ID_KEY = "gda_online_player_id";
  function getPlayerId() {
    let id = global.localStorage.getItem(PLAYER_ID_KEY);
    if (!id) {
      id = global.crypto && typeof global.crypto.randomUUID === "function"
        ? global.crypto.randomUUID()
        : "gda-" + Array.from(global.crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
      global.localStorage.setItem(PLAYER_ID_KEY, id);
    }
    return id;
  }

  const GDAOnline = {
    socket: null,
    connect(url) {
      if (typeof global.io !== "function") throw new Error("Carga primero el cliente de Socket.IO.");
      this.socket = global.io(url, { transports: ["websocket", "polling"] });
      return this.socket;
    },
    createRoom(name) { this.socket?.emit("room:create", { name, playerId: getPlayerId() }); },
    joinRoom(code, name) { this.socket?.emit("room:join", { code, name, playerId: getPlayerId() }); },
    selectKaiju(kaiju) { this.socket?.emit("player:select", { kaiju }); },
    ready() { this.socket?.emit("player:ready"); },
    sendState(snapshot) { this.socket?.volatile?.emit("match:state", snapshot); },
    reportWin(points) { this.socket?.emit("match:result", { points }); },
    leaveRoom() { this.socket?.emit("room:leave"); },
    on(event, callback) { this.socket?.on(event, callback); return this; },
    off(event, callback) { this.socket?.off(event, callback); return this; }
  };
  global.GDAOnline = GDAOnline;
})(window);
