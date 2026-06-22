import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { Chat, ChatDocument, ChatType, Participant } from './schemas/chat.schema';
import { Message, MessageDocument, MessageStatus } from './schemas/message.schema';
import { User, UserDocument, AccountStatus } from '../auth/schemas/user.schema';
import { Contact, ContactDocument } from '../contact/schemas/contact.schema';
import { CreateDirectChatDto } from './dto/create-direct-chat.dto';
import { CreateGroupChatDto } from './dto/create-group-chat.dto';
import { UpdateGroupChatDto } from './dto/update-group-chat.dto';
import { AddMembersDto } from './dto/add-members.dto';
import { ChatResponseDto, ParticipantDto, LastMessagePreviewDto } from './dto/chat-response.dto';
import { MessageResponseDto } from './dto/message-response.dto';

type PopulatedMessage = Omit<MessageDocument, 'replyTo'> & {
  replyTo: MessageDocument | null;
};

@Injectable()
export class ChatService {
  constructor(
    @InjectModel(Chat.name) private readonly chatModel: Model<ChatDocument>,
    @InjectModel(Message.name) private readonly messageModel: Model<MessageDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Contact.name) private readonly contactModel: Model<ContactDocument>,
    @InjectPinoLogger(ChatService.name) private readonly logger: PinoLogger,
  ) {}

  // ─── CREATE OR GET DIRECT CHAT ───────────────────────────────────────────────
  /**
   * Flow:
   *  1. Validate target user exists and isn't the requester
   *  2. Build a deterministic participantKey (sorted IDs) to find existing chat
   *  3. If found → return existing chat
   *  4. If not → create new chat with both participants
   */
  async createDirectChat(
    requesterId: string,
    dto: CreateDirectChatDto,
  ): Promise<ChatResponseDto> {
    if (requesterId === dto.userId) {
      throw new BadRequestException('You cannot start a chat with yourself.');
    }

    const targetUser = await this.userModel
      .findOne({ _id: dto.userId, accountStatus: AccountStatus.ACTIVE })
      .exec();
    if (!targetUser) throw new NotFoundException('User not found.');

    // Build deterministic key: sort both IDs so A→B and B→A resolve to same chat
    const sorted = [requesterId, dto.userId].sort();
    const participantKey = sorted.join('_');

    // Check if direct chat already exists
    const existing = await this.chatModel
      .findOne({ type: ChatType.DIRECT, participantKey })
      .exec();

    if (existing) {
      this.logger.info({ chatId: existing._id }, 'Returning existing direct chat');
      return this.toChatDto(existing, requesterId);
    }

    // Create new direct chat
    const requester = await this.userModel.findById(requesterId).exec();
    if (!requester) throw new NotFoundException('Requester not found.');

    const now = new Date();
    const chat = await this.chatModel.create({
      type: ChatType.DIRECT,
      participantKey,
      createdBy: new Types.ObjectId(requesterId),
      participants: [
        { userId: new Types.ObjectId(requesterId), role: 'member', joinedAt: now, lastReadAt: now },
        { userId: new Types.ObjectId(dto.userId), role: 'member', joinedAt: now, lastReadAt: null },
      ],
    });

    this.logger.info({ chatId: chat._id, requesterId, targetId: dto.userId }, 'Direct chat created');
    return this.toChatDto(chat, requesterId);
  }

  // ─── GET ALL CHATS FOR USER ──────────────────────────────────────────────────
  /**
   * Returns all chats the user participates in, sorted newest-first.
   * Includes unread count per chat.
   */
  async getChats(userId: string): Promise<ChatResponseDto[]> {
    const chats = await this.chatModel
      .find({ 'participants.userId': new Types.ObjectId(userId) })
      .sort({ lastMessageAt: -1 })
      .exec();

    const dtos = await Promise.all(chats.map((c) => this.toChatDto(c, userId)));
    return dtos;
  }

  // ─── GET SINGLE CHAT ─────────────────────────────────────────────────────────
  async getChat(userId: string, chatId: string): Promise<ChatResponseDto> {
    this.assertValidId(chatId);
    const chat = await this.chatModel.findById(chatId).exec();
    if (!chat) throw new NotFoundException('Chat not found.');
    this.assertParticipant(chat, userId);
    return this.toChatDto(chat, userId);
  }

  // ─── MARK CHAT AS READ ───────────────────────────────────────────────────────
  /**
   * Updates the participant's lastReadAt so unread count resets to 0.
   * Returns the list of message IDs that were marked read (for WebSocket receipts).
   */
  async markAsRead(userId: string, chatId: string): Promise<string[]> {
    this.assertValidId(chatId);
    const chat = await this.chatModel.findById(chatId).exec();
    if (!chat) throw new NotFoundException('Chat not found.');
    this.assertParticipant(chat, userId);

    const participant = chat.participants.find(
      (p) => p.userId.toString() === userId,
    );
    if (!participant) throw new ForbiddenException('Not a participant.');

    const prevReadAt = participant.lastReadAt;
    participant.lastReadAt = new Date();
    await chat.save();

    // Find messages sent by others that are now being read
    const query: Record<string, unknown> = {
      chatId: new Types.ObjectId(chatId),
      senderId: { $ne: new Types.ObjectId(userId) },
      status: { $ne: MessageStatus.READ },
    };
    if (prevReadAt) query['createdAt'] = { $gt: prevReadAt };

    const unread = await this.messageModel
      .find(query)
      .select('_id')
      .exec();

    if (unread.length > 0) {
      await this.messageModel.updateMany(
        { _id: { $in: unread.map((m) => m._id) } },
        { $set: { status: MessageStatus.READ } },
      );
    }

    return unread.map((m) => (m._id as Types.ObjectId).toString());
  }

  // ─── CREATE GROUP CHAT ───────────────────────────────────────────────────────
  async createGroupChat(creatorId: string, dto: CreateGroupChatDto): Promise<ChatResponseDto> {
    // Validate and de-duplicate member IDs (creator auto-included as admin)
    const uniqueIds = [...new Set(dto.memberIds.filter((id) => id !== creatorId))];
    if (uniqueIds.length < 1) {
      throw new BadRequestException('A group needs at least one other member besides you.');
    }

    // Verify all members exist
    const users = await this.userModel
      .find({ _id: { $in: uniqueIds }, accountStatus: AccountStatus.ACTIVE })
      .select('_id')
      .exec();
    if (users.length !== uniqueIds.length) {
      throw new NotFoundException('One or more member users were not found.');
    }

    const now = new Date();
    const participants = [
      { userId: new Types.ObjectId(creatorId), role: 'admin' as const, joinedAt: now, lastReadAt: now },
      ...uniqueIds.map((id) => ({
        userId: new Types.ObjectId(id),
        role: 'member' as const,
        joinedAt: now,
        lastReadAt: null,
      })),
    ];

    const chat = await this.chatModel.create({
      type: ChatType.GROUP,
      name: dto.name,
      description: dto.description ?? null,
      createdBy: new Types.ObjectId(creatorId),
      participants,
    });

    this.logger.info({ chatId: chat._id, creatorId, memberCount: participants.length }, 'Group created');
    return this.toChatDto(chat, creatorId);
  }

  // ─── UPDATE GROUP INFO ────────────────────────────────────────────────────────
  async updateGroupChat(
    userId: string,
    chatId: string,
    dto: UpdateGroupChatDto,
  ): Promise<ChatResponseDto> {
    this.assertValidId(chatId);
    const chat = await this.chatModel.findById(chatId).exec();
    if (!chat || chat.type !== ChatType.GROUP) throw new NotFoundException('Group not found.');
    this.assertAdmin(chat, userId);

    if (dto.name !== undefined) chat.name = dto.name;
    if (dto.description !== undefined) chat.description = dto.description;
    await chat.save();

    this.logger.info({ chatId, userId }, 'Group info updated');
    return this.toChatDto(chat, userId);
  }

  // ─── ADD MEMBERS ─────────────────────────────────────────────────────────────
  async addMembers(
    userId: string,
    chatId: string,
    dto: AddMembersDto,
  ): Promise<ChatResponseDto> {
    this.assertValidId(chatId);
    const chat = await this.chatModel.findById(chatId).exec();
    if (!chat || chat.type !== ChatType.GROUP) throw new NotFoundException('Group not found.');
    this.assertAdmin(chat, userId);

    const existingIds = new Set(chat.participants.map((p) => p.userId.toString()));
    const newIds = dto.memberIds.filter((id) => !existingIds.has(id));
    if (newIds.length === 0) {
      throw new BadRequestException('All specified users are already members.');
    }

    const users = await this.userModel
      .find({ _id: { $in: newIds }, accountStatus: AccountStatus.ACTIVE })
      .select('_id')
      .exec();
    if (users.length !== newIds.length) {
      throw new NotFoundException('One or more users were not found.');
    }

    const now = new Date();
    for (const id of newIds) {
      chat.participants.push({
        userId: new Types.ObjectId(id),
        role: 'member',
        joinedAt: now,
        lastReadAt: null,
      } as Participant);
    }
    await chat.save();

    this.logger.info({ chatId, addedCount: newIds.length }, 'Members added');
    return this.toChatDto(chat, userId);
  }

  // ─── REMOVE MEMBER / LEAVE ───────────────────────────────────────────────────
  async removeMember(
    requesterId: string,
    chatId: string,
    targetUserId: string,
  ): Promise<void> {
    this.assertValidId(chatId);
    const chat = await this.chatModel.findById(chatId).exec();
    if (!chat || chat.type !== ChatType.GROUP) throw new NotFoundException('Group not found.');

    const isSelf = requesterId === targetUserId;

    if (!isSelf) {
      // Only admins can remove others
      this.assertAdmin(chat, requesterId);
    } else {
      // Anyone can leave, but they must be a member
      this.assertParticipant(chat, requesterId);
    }

    const targetIdx = chat.participants.findIndex((p) => p.userId.toString() === targetUserId);
    if (targetIdx === -1) throw new NotFoundException('User is not a member of this group.');

    chat.participants.splice(targetIdx, 1);

    // If no admins remain, promote the first remaining member
    const hasAdmin = chat.participants.some((p) => p.role === 'admin');
    if (!hasAdmin && chat.participants.length > 0) {
      chat.participants[0].role = 'admin';
    }

    await chat.save();
    this.logger.info({ chatId, targetUserId, requesterId }, 'Member removed from group');
  }

  // ─── ASSERT HELPERS ──────────────────────────────────────────────────────────

  assertParticipant(chat: ChatDocument, userId: string): void {
    const isParticipant = chat.participants.some(
      (p) => p.userId.toString() === userId,
    );
    if (!isParticipant) throw new ForbiddenException('You are not a participant of this chat.');
  }

  assertAdmin(chat: ChatDocument, userId: string): void {
    const participant = chat.participants.find((p) => p.userId.toString() === userId);
    if (!participant) throw new ForbiddenException('You are not a member of this group.');
    if (participant.role !== 'admin') throw new ForbiddenException('Only group admins can do this.');
  }

  assertValidId(id: string): void {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`'${id}' is not a valid id.`);
    }
  }

  // ─── DTO MAPPER ──────────────────────────────────────────────────────────────
  async toChatDto(chat: ChatDocument, currentUserId: string): Promise<ChatResponseDto> {
    // Populate participant user data (include phoneNumber + lastSeen for presence/fallback)
    const participantUserIds = chat.participants.map((p) => p.userId);
    const users = await this.userModel
      .find({ _id: { $in: participantUserIds } })
      .select('name avatarUrl isOnline lastSeen phoneNumber')
      .exec();

    const userMap = new Map(users.map((u) => [(u._id as Types.ObjectId).toString(), u]));

    // Batch-fetch contact records so we know which participants the viewer has saved
    const otherIds = chat.participants
      .filter((p) => p.userId.toString() !== currentUserId)
      .map((p) => p.userId);

    const contacts = await this.contactModel
      .find({ ownerId: new Types.ObjectId(currentUserId), contactUserId: { $in: otherIds } })
      .exec();

    const contactMap = new Map(contacts.map((c) => [c.contactUserId.toString(), c]));

    const participantDtos: ParticipantDto[] = chat.participants.map((p) => {
      const u = userMap.get(p.userId.toString());
      const isSelf = p.userId.toString() === currentUserId;
      const contact = contactMap.get(p.userId.toString());

      let displayName: string | null;
      if (isSelf) {
        displayName = u?.name ?? null;
      } else if (contact) {
        // Saved contact — use nickname if set, otherwise their profile name
        displayName = contact.nickname ?? u?.name ?? null;
      } else if (chat.type === ChatType.DIRECT) {
        // Unknown sender in a 1:1 chat — show phone number (WhatsApp behaviour)
        displayName = u?.phoneNumber ?? null;
      } else {
        // Group member not in contacts — show profile name with phone number as fallback
        displayName = u?.name ?? u?.phoneNumber ?? null;
      }

      return {
        userId: p.userId.toString(),
        role: p.role,
        name: displayName,
        avatarUrl: u?.avatarUrl ?? null,
        isOnline: u?.isOnline ?? false,
        lastSeen: u?.lastSeen ? u.lastSeen.toISOString() : null,
      };
    });

    // Get last message preview
    let lastMessage: LastMessagePreviewDto | null = null;
    if (chat.lastMessage) {
      const msg = await this.messageModel.findById(chat.lastMessage).exec();
      if (msg && !msg.deletedAt) {
        lastMessage = {
          id: (msg._id as Types.ObjectId).toString(),
          content: msg.content,
          type: msg.type,
          senderId: msg.senderId.toString(),
          status: msg.status,
          createdAt: (msg as unknown as { createdAt: Date }).createdAt,
        };
      }
    }

    // Calculate unread count: messages after participant's lastReadAt, not sent by current user
    const participant = chat.participants.find(
      (p) => p.userId.toString() === currentUserId,
    );
    let unreadCount = 0;
    if (participant) {
      const query: Record<string, unknown> = {
        chatId: chat._id,
        senderId: { $ne: new Types.ObjectId(currentUserId) },
        deletedAt: null,
      };
      if (participant.lastReadAt) {
        query['createdAt'] = { $gt: participant.lastReadAt };
      }
      unreadCount = await this.messageModel.countDocuments(query);
    }

    return {
      id: (chat._id as Types.ObjectId).toString(),
      type: chat.type,
      name: chat.name ?? null,
      avatarUrl: chat.avatarUrl ?? null,
      participants: participantDtos,
      lastMessage,
      unreadCount,
      lastMessageAt: chat.lastMessageAt ?? null,
      createdAt: (chat as unknown as { createdAt: Date }).createdAt,
    };
  }

  // Expose chat model for MessageService
  getChatModel(): Model<ChatDocument> {
    return this.chatModel;
  }
}
