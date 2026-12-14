# GDA Partidas online y tablas

Backend de partidas online para **Godzilla Destroy All**.

## Qué incluye
- Salas privadas de 2 jugadores mediante código de 6 caracteres.
- Selección de kaiju y confirmación de ambos jugadores.
- Evento de inicio cuando los dos están listos.
- Retransmisión de estados de juego en tiempo real mediante Socket.IO.
- Tabla de victorias, derrotas y puntos guardada en `leaderboard.json`.
- Endpoint de salud: `/health`; clasificación: `/api/leaderboard`.

## Ejecutar localmente
Requiere Node.js 18 o superior.

```bash
npm install
npm start
```

El servidor escucha en el puerto `3000` (o en `PORT` si el hosting define uno).

## Conectar el juego
En la página del juego, después de cargar Socket.IO y `online-client.js`, conecta al URL público del servidor:

```html
<script src="https://TU-SERVIDOR/socket.io/socket.io.js"></script>
<script src="online-client.js"></script>
<script>
  GDAOnline.connect("https://TU-SERVIDOR");
  GDAOnline.on("room:created", room => console.log("Código:", room.code));
  GDAOnline.on("room:update", room => console.log(room.players));
  GDAOnline.on("match:start", data => console.log("¡A combatir!", data));
  GDAOnline.on("match:state", state => {
    // Aplicar este estado al kaiju remoto dentro del motor de GDA.
  });
</script>
```

Desde los controles del juego se llaman `createRoom(nombre)`, `joinRoom(codigo, nombre)`, `selectKaiju(id)` y `ready()`. Durante el combate se envía el estado del jugador con `sendState({x,y,vx,vy,facing,animation,health,energy,action})`. El juego debe aplicar los estados recibidos al personaje rival y resolver colisiones/daño de forma coherente.

Al terminar una partida, el ganador llama `reportWin(puntos)`. La tabla se consulta con `GET /api/leaderboard`.

## Importante
El backend ya está preparado para salas y retransmisión de estados, pero la integración con el motor de combate de GDA todavía requiere conectar los eventos de movimiento, animación, vida, ataques y resultado a las funciones internas del juego. No se debe anunciar como combate online terminado hasta probar dos clientes reales.
