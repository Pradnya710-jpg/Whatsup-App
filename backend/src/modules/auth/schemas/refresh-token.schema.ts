import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type RefreshTokenDocument = HydratedDocument<RefreshToken>;

export enum DeviceType {
  IOS = 'ios',
  ANDROID = 'android',
  WEB = 'web',
  DESKTOP = 'desktop',
}

@Schema({ timestamps: true, collection: 'refresh_tokens' })
export class RefreshToken {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  // SHA-256 hash of the raw refresh token — deterministic, allows direct DB lookup
  @Prop({ required: true })
  tokenHash!: string;

  // Linked to the access token's jti claim so the session can be identified
  @Prop({ required: true })
  jti!: string;

  @Prop({ required: true })
  deviceId!: string;

  @Prop({ default: 'Unknown Device' })
  deviceName!: string;

  @Prop({ enum: DeviceType, default: DeviceType.WEB })
  deviceType!: DeviceType;

  @Prop({ default: null })
  ipAddress!: string;

  @Prop({ default: null })
  userAgent!: string;

  @Prop({ default: false })
  isRevoked!: boolean;

  @Prop({ required: true })
  expiresAt!: Date;

  @Prop({ default: null })
  lastUsedAt!: Date;
}

export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);

// All indexes defined here — not in @Prop to avoid duplicates
RefreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
RefreshTokenSchema.index({ jti: 1 }, { unique: true });
RefreshTokenSchema.index({ userId: 1, isRevoked: 1 });
// TTL index: MongoDB auto-deletes expired tokens
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
