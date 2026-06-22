import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UserDocument = HydratedDocument<User>;

export enum AccountStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  DELETED = 'deleted',
}

@Schema({ timestamps: true, collection: 'users' })
export class User {
  @Prop({ required: true, trim: true })
  phoneNumber!: string;

  @Prop({ required: true })
  countryCode!: string;

  @Prop({ trim: true, maxlength: 25 })
  name!: string;

  @Prop({ maxlength: 139, default: 'Hey there! I am using WhatsUp.' })
  bio!: string;

  @Prop()
  avatarUrl!: string;

  @Prop()
  avatarKey!: string;

  @Prop({ default: false })
  isVerified!: boolean;

  @Prop({ enum: AccountStatus, default: AccountStatus.ACTIVE })
  accountStatus!: AccountStatus;

  @Prop({
    type: {
      lastSeen: { type: String, enum: ['everyone', 'contacts', 'nobody'], default: 'contacts' },
      profilePhoto: { type: String, enum: ['everyone', 'contacts', 'nobody'], default: 'everyone' },
      about: { type: String, enum: ['everyone', 'contacts', 'nobody'], default: 'everyone' },
      status: {
        type: String,
        enum: ['everyone', 'contacts', 'selected', 'excluded'],
        default: 'contacts',
      },
      readReceipts: { type: Boolean, default: true },
      groupAddPermission: { type: String, enum: ['everyone', 'contacts'], default: 'everyone' },
    },
    default: () => ({}),
  })
  privacySettings!: {
    lastSeen: 'everyone' | 'contacts' | 'nobody';
    profilePhoto: 'everyone' | 'contacts' | 'nobody';
    about: 'everyone' | 'contacts' | 'nobody';
    status: 'everyone' | 'contacts' | 'selected' | 'excluded';
    readReceipts: boolean;
    groupAddPermission: 'everyone' | 'contacts';
  };

  @Prop()
  lastSeen!: Date;

  @Prop({ default: false })
  isOnline!: boolean;

  @Prop({ default: null })
  deletedAt!: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);

// All indexes defined here — not in @Prop to avoid duplicates
UserSchema.index({ phoneNumber: 1 }, { unique: true });
UserSchema.index({ isOnline: 1, lastSeen: -1 });
UserSchema.index({ name: 'text' });
UserSchema.index({ accountStatus: 1 });
UserSchema.index({ deletedAt: 1 });
