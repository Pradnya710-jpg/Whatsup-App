import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ChatDocument = HydratedDocument<Chat>;

export enum ChatType {
  DIRECT = 'direct',
  GROUP = 'group',
}

/**
 * Participant sub-document.
 * lastReadAt drives unread count — we count messages after this timestamp.
 */
export class Participant {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, enum: ['admin', 'member'], default: 'member' })
  role!: 'admin' | 'member';

  @Prop({ default: () => new Date() })
  joinedAt!: Date;

  @Prop({ type: Date, default: null })
  lastReadAt!: Date | null;
}

@Schema({ timestamps: true, collection: 'chats' })
export class Chat {
  @Prop({ type: String, enum: ChatType, required: true })
  type!: ChatType;

  @Prop({ type: [{ userId: Types.ObjectId, role: String, joinedAt: Date, lastReadAt: Date }], default: [] })
  participants!: Participant[];

  /**
   * For direct chats: sorted userId pair joined by '_'.
   * e.g. "aaa_bbb" (always aaa < bbb lexicographically).
   * Unique index prevents creating duplicate direct chats.
   */
  @Prop({ type: String, default: null })
  participantKey!: string | null;

  @Prop({ type: Types.ObjectId, ref: 'Message', default: null })
  lastMessage!: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  lastMessageAt!: Date | null;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdBy!: Types.ObjectId;

  // Group-only fields
  @Prop({ type: String, trim: true, maxlength: 50, default: null })
  name!: string | null;

  @Prop({ type: String, default: null })
  avatarUrl!: string | null;

  @Prop({ type: String, maxlength: 200, default: null })
  description!: string | null;
}

export const ChatSchema = SchemaFactory.createForClass(Chat);

// Unique per direct chat pair — prevents duplicate conversations
ChatSchema.index({ participantKey: 1 }, { unique: true, sparse: true });

// Fast lookup: all chats for a user
ChatSchema.index({ 'participants.userId': 1, lastMessageAt: -1 });

// Fast lookup: active direct chat between two specific users
ChatSchema.index({ type: 1, participantKey: 1 });
