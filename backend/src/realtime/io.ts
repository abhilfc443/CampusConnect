import { Server as SocketIOServer } from 'socket.io';

let ioInstance: SocketIOServer | null = null;
const onlineUsers = new Map<string, Set<string>>();

export function setSocketIO(io: SocketIOServer) {
  ioInstance = io;
}

export function getSocketIO(): SocketIOServer | null {
  return ioInstance;
}

export function registerOnlineSocket(userId: string, socketId: string) {
  const existing = onlineUsers.get(userId) ?? new Set<string>();
  existing.add(socketId);
  onlineUsers.set(userId, existing);
}

export function unregisterOnlineSocket(userId: string, socketId: string): boolean {
  const existing = onlineUsers.get(userId);
  if (!existing) return false;
  existing.delete(socketId);
  if (existing.size === 0) {
    onlineUsers.delete(userId);
    return true; // user went completely offline
  }
  return false;
}

export function getOnlineUserIds(): string[] {
  return Array.from(onlineUsers.keys());
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}

export function emitToConversation(conversationId: string, event: string, payload: unknown) {
  if (!ioInstance) return;
  ioInstance.to(`conv:${conversationId}`).emit(event, payload);
}
