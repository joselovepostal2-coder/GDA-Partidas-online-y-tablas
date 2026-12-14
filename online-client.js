(function (global) {
  "use strict";
  const GDAOnline = {
    socket: null,
    connect(url) {
      if (typeof global.io !== "function") throw new Error("Carga primero el cliente de Socket.IO.");
      this.socket = global.io(url, { transports: ["websocket", "polling"] });
      return this.socket;
    },
    createRoom(name) { this.socket?.emit("room:create", { name }); },
    joinRoom(code, name) { this.socket?.emit("room:join", { code, name }); },
    selectKaiju(kaiju) { this.socket?.emit("player:select", { kaiju }); },
    ready() { this.socket?.emit("player:ready"); },
    sendState(snapshot) { this.socket?.volatile.emit("match:state", snapshot); },
    reportWin(points) { this.socket?.emit("match:result", { points }); },
    leaveRoom() { this.socket?.emit("room:leave"); },
    on(event, callback) { this.socket?.on(event, callback); return this; }
  };
  global.GDAOnline = GDAOnline;
})(window);
