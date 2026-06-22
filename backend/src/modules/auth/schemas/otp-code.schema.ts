import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type OtpCodeDocument = HydratedDocument<OtpCode>;

@Schema({ timestamps: true, collection: 'otp_codes' })
export class OtpCode {
  @Prop({ required: true })
  phoneNumber: string;

  // bcrypt hash of the 6-digit OTP
  @Prop({ required: true })
  codeHash: string;

  @Prop({ default: 0 })
  attempts: number;

  @Prop({ default: false })
  isUsed: boolean;

  // MongoDB TTL index auto-deletes this document after expiry
  @Prop({ required: true })
  expiresAt: Date;
}

export const OtpCodeSchema = SchemaFactory.createForClass(OtpCode);

OtpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
OtpCodeSchema.index({ phoneNumber: 1, isUsed: 1 });
