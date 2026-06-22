import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ContactDocument = HydratedDocument<Contact>;

/**
 * One record = User A has saved User B in their contacts.
 * Relationship is unidirectional — B does not automatically have A.
 *
 * ownerId      → the person who pressed "Add contact"
 * contactUserId → the person being saved
 * nickname     → optional custom display name (overrides their real name in UI)
 */
@Schema({ timestamps: true, collection: 'contacts' })
export class Contact {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  contactUserId!: Types.ObjectId;

  @Prop({ type: String, trim: true, maxlength: 25, default: null })
  nickname!: string | null;
}

export const ContactSchema = SchemaFactory.createForClass(Contact);

// Prevent duplicate entries — one person can only save another once
ContactSchema.index({ ownerId: 1, contactUserId: 1 }, { unique: true });

// Fast lookup: "does owner X have contact Y?" (used by privacy checks in other modules)
ContactSchema.index({ ownerId: 1 });
ContactSchema.index({ contactUserId: 1 });
