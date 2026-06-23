import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { InjectModel } from '@nestjs/mongoose';
import { Server, Socket } from 'socket.io';
import { Model } from 'mongoose';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { ChatService } from '../modules/chat/chat.service';
import { MessageService } from '../modules/chat/message.service';
import { SendMessageDto } from '../modules/chat/dto/send-message.dto';
import { MessageResponseDto } from '../modules/chat/dto/message-response.dto';
import { User, UserDocument } from '../modules/auth/schemas/user.schema';
import { Chat, ChatDocument } from '../modules/chat/schemas/chat.schema';

interface AuthSocket extends Socket {
  userId: string;
}

/**
 * WebSocket gateway for real-time chat.
 *
 * Every connected user joins a personal room: `user:<userId>`.
 * When they open a chat, they also join `chat:<chatId>`.
 *
 * Events (client → server):
 *   chat:join          { chatId }     — join a chat room
 *   chat:leave         { chatId }     — leave a chat room
 *   message:send       { chatId, content, type?, replyTo? }
 *   message:read       { chatId }     — mark chat as read
 *   typing:start       { chatId }
 *   typing:stop        { chatId }
 *
 * Events (server → client):
 *   message:new        { message }
 *   message:read       { chatId, readBy, readAt, messageIds }
 *   typing:start       { chatId, userId }
 *   typing:stop        { chatId, userId }
 */
@WebSocketGateway({
  cors: { origin: '*', credentials: true },
  namespace: '/',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly chatService: ChatService,
    private readonly messageService: MessageService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Chat.name) private readonly chatModel: Model<ChatDocument>,
    @InjectPinoLogger(ChatGateway.name) private readonly logger: PinoLogger,
  ) {}

  // ─── CONNECTION ──────────────────────────────────────────────────────────────
  async handleConnection(client: Socket): Promise<void> {
    try {
      const token =
        (client.handshake.auth as { token?: string }).token ??
        (client.handshake.headers.authorization as string | undefined)?.replace('Bearer ', '');

      if (!token) {
        client.disconnect();
        return;
      }

      const secret = this.config.get<string>('jwt.accessSecret');
      const payload = this.jwtService.verify<{ sub: string }>(token, { secret });
      const userId = payload.sub;

      (client as AuthSocket).userId = userId;
      await client.join(`user:${userId}`);

      // Mark user online and notify their chat contacts
      await this.userModel.findByIdAndUpdate(userId, { isOnline: true }).exec();
      const peerIds = await this.broadcastPresence(userId, true);

      // Tell the newly connected user which of their contacts are already online
      if (peerIds.size > 0) {
        const onlinePeers = await this.userModel
          .find({ _id: { $in: [...peerIds] }, isOnline: true })
          .select('_id')
          .lean()
          .exec();

        for (const peer of onlinePeers) {
          client.emit('user:online', { userId: (peer._id as { toString(): string }).toString(), isOnline: true });
        }
      }

      this.logger.info({ userId, socketId: client.id }, 'Socket connected');
    } catch {
      client.disconnect();
    }
  }

  async handleDisconnect(client: Socket): Promise<void> {
    const userId = (client as AuthSocket).userId;
    if (!userId) return;

    const lastSeen = new Date();
    await this.userModel.findByIdAndUpdate(userId, { isOnline: false, lastSeen }).exec();
    await this.broadcastPresence(userId, false, lastSeen); // return value not needed on disconnect

    this.logger.info({ userId, socketId: client.id }, 'Socket disconnected');
  }

  // ─── PRESENCE BROADCAST ──────────────────────────────────────────────────────
  private async broadcastPresence(userId: string, isOnline: boolean, lastSeen?: Date): Promise<Set<string>> {
    // Find every chat this user participates in, collect unique peer IDs
    const chats = await this.chatModel
      .find({ 'participants.userId': userId })
      .select('participants')
      .lean()
      .exec();

    const peerIds = new Set<string>();
    for (const chat of chats) {
      for (const p of chat.participants) {
        const pid = p.userId.toString();
        if (pid !== userId) peerIds.add(pid);
      }
    }

    const event = isOnline ? 'user:online' : 'user:offline';
    const payload = isOnline
      ? { userId, isOnline: true }
      : { userId, isOnline: false, lastSeen: lastSeen?.toISOString() };

    for (const peerId of peerIds) {
      this.server.to(`user:${peerId}`).emit(event, payload);
    }

    return peerIds;
  }

  // ─── JOIN CHAT ROOM ──────────────────────────────────────────────────────────
  @SubscribeMessage('chat:join')
  async handleJoin(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { chatId: string },
  ): Promise<void> {
    const { chatId } = data;
    await client.join(`chat:${chatId}`);
  }

  // ─── LEAVE CHAT ROOM ─────────────────────────────────────────────────────────
  @SubscribeMessage('chat:leave')
  async handleLeave(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { chatId: string },
  ): Promise<void> {
    await client.leave(`chat:${data.chatId}`);
  }

  // ─── SEND MESSAGE ────────────────────────────────────────────────────────────
  @SubscribeMessage('message:send')
  async handleSendMessage(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: SendMessageDto & { chatId: string },
  ): Promise<void> {
    try {
      const { chatId, ...dto } = data;
      const message = await this.messageService.sendMessage(client.userId, chatId, dto);

      // Broadcast to all participants in the chat room (including sender)
      this.server.to(`chat:${chatId}`).emit('message:new', { message });

      // Also deliver to participants who aren't in the room (via their personal room)
      const chat = await this.chatService.getChat(client.userId, chatId);
      for (const p of chat.participants) {
        if (p.userId !== client.userId) {
          this.server.to(`user:${p.userId}`).emit('message:new', { message });
        }
      }
    } catch (err) {
      client.emit('error', { message: (err as Error).message });
    }
  }

  // ─── RELAY (REST-sent message broadcast) ─────────────────────────────────────
  /**
   * After sending via REST, the frontend calls this to push the created message
   * to other participants in real-time — no new DB write, just a broadcast.
   */
  @SubscribeMessage('message:relay')
  handleRelay(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { chatId: string; message: MessageResponseDto; recipientIds: string[] },
  ): void {
    // Only the actual sender may relay their own message
    if (data.message.senderId !== client.userId) return;

    // Everyone else currently in the chat room
    client.to(`chat:${data.chatId}`).emit('message:new', { message: data.message });

    // Personal rooms for recipients who haven't opened the chat
    for (const recipientId of data.recipientIds) {
      this.server.to(`user:${recipientId}`).emit('message:new', { message: data.message });
    }
  }

  // ─── DELIVERED RECEIPT ───────────────────────────────────────────────────────
  /**
   * Recipient emits this when they receive message:new.
   * Updates DB status to delivered and notifies the sender.
   */
  @SubscribeMessage('message:delivered')
  async handleDelivered(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { messageId: string; chatId: string; senderId: string },
  ): Promise<void> {
    try {
      await this.messageService.updateMessageStatus(data.messageId, 'delivered');
      this.server.to(`user:${data.senderId}`).emit('message:status', {
        messageId: data.messageId,
        chatId: data.chatId,
        status: 'delivered',
      });
    } catch {
      // ignore — already read or message not found
    }
  }

  // ─── MARK AS READ ────────────────────────────────────────────────────────────
  @SubscribeMessage('message:read')
  async handleMarkRead(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { chatId: string },
  ): Promise<void> {
    try {
      const readMessageIds = await this.chatService.markAsRead(client.userId, data.chatId);
      const readAt = new Date().toISOString();

      // Tell everyone in the chat that these messages were read
      this.server.to(`chat:${data.chatId}`).emit('message:read', {
        chatId: data.chatId,
        readBy: client.userId,
        readAt,
        messageIds: readMessageIds,
      });
    } catch (err) {
      client.emit('error', { message: (err as Error).message });
    }
  }

  // ─── TYPING ──────────────────────────────────────────────────────────────────
  @SubscribeMessage('typing:start')
  handleTypingStart(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { chatId: string },
  ): void {
    client.to(`chat:${data.chatId}`).emit('typing:start', {
      chatId: data.chatId,
      userId: client.userId,
    });
  }

  @SubscribeMessage('typing:stop')
  handleTypingStop(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { chatId: string },
  ): void {
    client.to(`chat:${data.chatId}`).emit('typing:stop', {
      chatId: data.chatId,
      userId: client.userId,
    });
  }

  // ─── HELPER: Broadcast to specific user ─────────────────────────────────────
  emitToUser(userId: string, event: string, data: unknown): void {
    this.server.to(`user:${userId}`).emit(event, data);
  }
}
