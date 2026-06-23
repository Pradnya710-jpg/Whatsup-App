import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { Message, MessageDocument, MessageType, MessageStatus } from './schemas/message.schema';
import { Chat, ChatDocument } from './schemas/chat.schema';
import { SendMessageDto } from './dto/send-message.dto';
import { EditMessageDto } from './dto/edit-message.dto';
import { MessageResponseDto, ReplyPreviewDto } from './dto/message-response.dto';
import { PaginationDto } from '../../common/dto/pagination.dto';

type PopulatedMessage = Omit<MessageDocument, 'replyTo'> & {
  replyTo: MessageDocument | null;
};

@Injectable()
export class MessageService {
  constructor(
    @InjectModel(Message.name) private readonly messageModel: Model<MessageDocument>,
    @InjectModel(Chat.name) private readonly chatModel: Model<ChatDocument>,
    @InjectPinoLogger(MessageService.name) private readonly logger: PinoLogger,
  ) {}

  // ─── SEND MESSAGE ────────────────────────────────────────────────────────────
  /**
   * Flow:
   *  1. Verify sender is a participant
   *  2. Validate replyTo message exists in same chat (if provided)
   *  3. Create message with status 'sent'
   *  4. Update chat's lastMessage + lastMessageAt
   *  5. Return created message (for HTTP response + WebSocket broadcast)
   */
  async sendMessage(
    senderId: string,
    chatId: string,
    dto: SendMessageDto,
  ): Promise<MessageResponseDto> {
    this.assertValidId(chatId);

    const chat = await this.chatModel.findById(chatId).exec();
    if (!chat) throw new NotFoundException('Chat not found.');

    const isParticipant = chat.participants.some(
      (p) => p.userId.toString() === senderId,
    );
    if (!isParticipant) throw new ForbiddenException('You are not a participant of this chat.');

    // Validate replyTo
    if (dto.replyTo) {
      const parent = await this.messageModel
        .findOne({ _id: dto.replyTo, chatId: new Types.ObjectId(chatId), deletedAt: null })
        .exec();
      if (!parent) throw new BadRequestException('Reply target message not found in this chat.');
    }

    const message = await this.messageModel.create({
      chatId: new Types.ObjectId(chatId),
      senderId: new Types.ObjectId(senderId),
      type: dto.type ?? MessageType.TEXT,
      content: dto.content,
      mediaUrl: dto.mediaUrl ?? null,
      replyTo: dto.replyTo ? new Types.ObjectId(dto.replyTo) : null,
    });

    // Update chat's last message pointer
    await this.chatModel.findByIdAndUpdate(chatId, {
      lastMessage: message._id,
      lastMessageAt: (message as unknown as { createdAt: Date }).createdAt,
    });

    this.logger.info({ chatId, senderId, messageId: message._id }, 'Message sent');
    return this.toMessageDto(message as unknown as PopulatedMessage);
  }

  // ─── GET MESSAGES (cursor-based pagination) ──────────────────────────────────
  /**
   * Returns messages newest-first.
   * cursor = createdAt of last fetched message (ISO string).
   * On first load: no cursor → returns latest `limit` messages.
   * Scrolling up: pass cursor to get older messages.
   */
  async getMessages(
    userId: string,
    chatId: string,
    query: PaginationDto,
  ): Promise<{ messages: MessageResponseDto[]; cursor: string | null; hasMore: boolean }> {
    this.assertValidId(chatId);

    const chat = await this.chatModel.findById(chatId).exec();
    if (!chat) throw new NotFoundException('Chat not found.');

    const isParticipant = chat.participants.some(
      (p) => p.userId.toString() === userId,
    );
    if (!isParticipant) throw new ForbiddenException('Not a participant.');

    const filter: Record<string, unknown> = {
      chatId: new Types.ObjectId(chatId),
      deletedAt: null,
      deletedFor: { $ne: new Types.ObjectId(userId) },
    };

    if (query.cursor) {
      filter['createdAt'] = { $lt: new Date(query.cursor) };
    }

    const limit = query.limit ?? 20;
    const messages = await this.messageModel
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(limit + 1)   // fetch one extra to detect hasMore
      .populate<{ replyTo: MessageDocument | null }>({ path: 'replyTo', model: 'Message' })
      .exec();

    const hasMore = messages.length > limit;
    const page = hasMore ? messages.slice(0, limit) : messages;

    const dtos = page.map((m) => this.toMessageDto(m as unknown as PopulatedMessage));

    const nextCursor =
      hasMore
        ? (page[page.length - 1] as unknown as { createdAt: Date }).createdAt.toISOString()
        : null;

    return { messages: dtos, cursor: nextCursor, hasMore };
  }

  // ─── EDIT MESSAGE ────────────────────────────────────────────────────────────
  async editMessage(
    userId: string,
    chatId: string,
    messageId: string,
    dto: EditMessageDto,
  ): Promise<MessageResponseDto> {
    this.assertValidId(chatId);
    this.assertValidId(messageId);

    const message = await this.messageModel.findById(messageId).exec();
    if (!message || message.deletedAt) throw new NotFoundException('Message not found.');
    if (message.chatId.toString() !== chatId) throw new BadRequestException('Message not in this chat.');
    if (message.senderId.toString() !== userId) throw new ForbiddenException('You can only edit your own messages.');
    if (message.type !== 'text') throw new BadRequestException('Only text messages can be edited.');

    message.content = dto.content;
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    this.logger.info({ messageId, userId }, 'Message edited');
    return this.toMessageDto(message as unknown as PopulatedMessage);
  }

  // ─── DELETE MESSAGE ──────────────────────────────────────────────────────────
  async deleteMessage(
    userId: string,
    chatId: string,
    messageId: string,
    forEveryone: boolean,
  ): Promise<void> {
    this.assertValidId(chatId);
    this.assertValidId(messageId);

    const message = await this.messageModel.findById(messageId).exec();
    if (!message || message.deletedAt) throw new NotFoundException('Message not found.');
    if (message.chatId.toString() !== chatId) throw new BadRequestException('Message not in this chat.');

    if (forEveryone) {
      // Only the sender can delete for everyone
      if (message.senderId.toString() !== userId) {
        throw new ForbiddenException('Only the sender can delete for everyone.');
      }
      message.deletedAt = new Date();
      message.content = '';
    } else {
      // Delete for self — add userId to deletedFor array
      if (!message.deletedFor.some((id) => id.toString() === userId)) {
        message.deletedFor.push(new Types.ObjectId(userId));
      }
    }

    await message.save();
    this.logger.info({ messageId, userId, forEveryone }, 'Message deleted');
  }

  // ─── UPDATE STATUS (for WebSocket gateway) ──────────────────────────────────
  async updateMessageStatus(messageId: string, status: string): Promise<void> {
    if (!Types.ObjectId.isValid(messageId)) return;
    // Only upgrade: delivered → read is OK, but read → delivered should not happen
    const current = await this.messageModel.findById(messageId).select('status').exec();
    if (!current) return;
    const order = [MessageStatus.SENT, MessageStatus.DELIVERED, MessageStatus.READ];
    const currentIdx = order.indexOf(current.status as MessageStatus);
    const newIdx = order.indexOf(status as MessageStatus);
    if (newIdx > currentIdx) {
      await this.messageModel.findByIdAndUpdate(messageId, { status }).exec();
    }
  }

  // ─── FIND BY ID (for WebSocket gateway) ─────────────────────────────────────
  async findById(messageId: string): Promise<MessageResponseDto | null> {
    const message = await this.messageModel
      .findById(messageId)
      .populate<{ replyTo: MessageDocument | null }>({ path: 'replyTo', model: 'Message' })
      .exec();
    if (!message) return null;
    return this.toMessageDto(message as unknown as PopulatedMessage);
  }

  // ─── DTO MAPPER ──────────────────────────────────────────────────────────────
  toMessageDto(message: PopulatedMessage): MessageResponseDto {
    let replyTo: ReplyPreviewDto | null = null;
    if (message.replyTo && !message.replyTo.deletedAt) {
      replyTo = {
        id: (message.replyTo._id as Types.ObjectId).toString(),
        content: message.replyTo.content,
        senderId: message.replyTo.senderId.toString(),
      };
    }

    return {
      id: (message._id as Types.ObjectId).toString(),
      chatId: message.chatId.toString(),
      senderId: message.senderId.toString(),
      type: message.type,
      content: message.content,
      mediaUrl: message.mediaUrl ?? null,
      status: message.status,
      isEdited: message.isEdited,
      editedAt: message.editedAt ?? null,
      replyTo,
      createdAt: (message as unknown as { createdAt: Date }).createdAt,
    };
  }

  private assertValidId(id: string): void {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`'${id}' is not a valid id.`);
    }
  }
}
