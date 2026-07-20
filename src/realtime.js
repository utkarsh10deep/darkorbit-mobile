import { API_BASE_URL } from "./config";
import { getApiUserId } from "./api";

const WS_URL = API_BASE_URL.replace(/^http/, "ws").replace(/\/api$/, "/ws/chat");

export function subscribeToUserChats(onMessage) {
  const userId = getApiUserId();
  const url = `${WS_URL}?userId=${encodeURIComponent(userId)}`;
  const socket = new WebSocket(url);
  let heartbeat = null;

  socket.onopen = () => {
    console.log(`[dark-orbit:ws] raw connected user=${userId}`);
    heartbeat = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send("ping");
      }
    }, 25000);
  };

  socket.onmessage = (event) => {
    try {
      const envelope = JSON.parse(event.data);
      if (envelope.type === "pong") return;
      onMessage(envelope.payload ?? envelope);
    } catch (error) {
      console.log(`[dark-orbit:ws] raw bad frame: ${error.message}`);
    }
  };

  socket.onerror = () => {
    console.log(`[dark-orbit:ws] raw socket error user=${userId}`);
  };

  socket.onclose = (event) => {
    console.log(`[dark-orbit:ws] raw closed user=${userId} code=${event.code}`);
  };

  return () => {
    if (heartbeat) {
      clearInterval(heartbeat);
    }
    socket.close();
  };
}
