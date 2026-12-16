import http from 'http';
import { Server, Socket } from 'socket.io';
import { logger } from '@spalx/common-loggers-pkg';
import { UnauthorizedError } from '@spalx/rest-pkg';

import { verifyAccessToken } from '@/common/auth/access-token';
import {
  MAX_TIMER_MS,
  SIGNED_IN_ROOM,
  SOCKET_MAX_MESSAGE_BYTES,
  SocketEvent,
  USER_ROOM_PREFIX,
} from '@/common/constants/socket.constants';
import appConfig from '@/config/app.config';
import { SocketHandshakeSchema } from '@/dto/socket.dto';
import { AccessTokenClaims } from '@/interfaces/session.interface';
import activeUserService from '@/services/user/active-user.service';

export class SocketService {
  private io: Server | null = null;

  initialize(server: http.Server): void {
    this.io = new Server(server, {
      cors: { origin: [appConfig.dashboard.origin] },
      maxHttpBufferSize: SOCKET_MAX_MESSAGE_BYTES,
      serveClient: false,
    });
    this.io.use((socket, next) => void this.admit(socket, next));
    this.io.on('connection', (socket) => this.welcome(socket));
  }

  sendToUser(userId: string, event: SocketEvent, payload: object): void {
    this.io?.to(this.roomOf(userId)).emit(event, payload);
  }

  sendToOthers(userId: string, event: SocketEvent, payload: object): void {
    this.io?.to(SIGNED_IN_ROOM).except(this.roomOf(userId)).emit(event, payload);
  }

  sendToAll(event: SocketEvent, payload: object): void {
    this.io?.to(SIGNED_IN_ROOM).emit(event, payload);
  }

  disconnectUser(userId: string): void {
    this.io?.in(this.roomOf(userId)).disconnectSockets(true);
  }

  // Closes the HTTP server it was given too.
  async shutdown(): Promise<void> {
    await this.io?.close();
    this.io = null;
  }

  private async admit(socket: Socket, next: (error?: Error) => void): Promise<void> {
    try {
      const { token } = SocketHandshakeSchema.parse(socket.handshake.auth);
      const { userId, expiresAt } = await verifyAccessToken(token);
      if (!(await activeUserService.find(userId))) {
        throw new UnauthorizedError('The user no longer exists');
      }
      socket.data = { userId, expiresAt };
      next();
    } catch (error) {
      logger.warn('Refused a socket', { error: error instanceof Error ? error.message : String(error) });
      next(new Error('Unauthorized'));
    }
  }

  // The connection ends with its token; the dashboard reconnects with a renewed one.
  private welcome(socket: Socket): void {
    const { userId, expiresAt } = socket.data as AccessTokenClaims;
    void socket.join([SIGNED_IN_ROOM, this.roomOf(userId)]);

    const delay = Math.min(Math.max(expiresAt - Date.now(), 0), MAX_TIMER_MS);
    const timer = setTimeout(() => socket.disconnect(true), delay);
    socket.on('disconnect', () => clearTimeout(timer));
  }

  private roomOf(userId: string): string {
    return USER_ROOM_PREFIX + userId;
  }
}

export const socketService = new SocketService();
