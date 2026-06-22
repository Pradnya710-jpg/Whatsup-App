import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type MessageDocument = HydratedDocument<Message>;

export enum MessageType {
  TEXT = 'text',
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  DOCUMENT = 'document',
}

export enum MessageStatus {
  SENT = 'sent',
  DELIVERED = 'delivered',
  READ = 'read',
}

@Schema({ timestamps: true, collection: 'messages' })
export class Message {
  @Prop({ type: Types.ObjectId, ref: 'Chat', required: true })
  chatId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  senderId!: Types.ObjectId;

  @Prop({ type: String, enum: MessageType, default: MessageType.TEXT })
  type!: MessageType;

  @Prop({ type: String, maxlength: 4096, default: '' })
  content!: string;

  @Prop({ type: String, default: null })
  mediaUrl!: string | null;

  @Prop({ type: String, enum: MessageStatus, default: MessageStatus.SENT })
  status!: MessageStatus;

  // The message this reply is responding to
  @Prop({ type: Types.ObjectId, ref: 'Message', default: null })
  replyTo!: Types.ObjectId | null;

  // Edit tracking
  @Prop({ type: Boolean, default: false })
  isEdited!: boolean;

  @Prop({ type: Date, default: null })
  editedAt!: Date | null;

  // Soft delete: null = visible, set = deleted for everyone
  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;

  // Soft delete for self only — array of userIds who deleted it on their side
  @Prop({ type: [Types.ObjectId], default: [] })
  deletedFor!: Types.ObjectId[];
}

export const MessageSchema = SchemaFactory.createForClass(Message);

// Primary query: all messages in a chat, newest first
MessageSchema.index({ chatId: 1, createdAt: -1 });

// Unread count: messages in chat after a timestamp from a sender
MessageSchema.index({ chatId: 1, senderId: 1, status: 1 });
