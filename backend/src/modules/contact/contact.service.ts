import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { Contact, ContactDocument } from './schemas/contact.schema';
import { User, UserDocument, AccountStatus } from '../auth/schemas/user.schema';

// After .populate('contactUserId'), the field becomes a UserDocument
type PopulatedContact = Omit<ContactDocument, 'contactUserId'> & {
  contactUserId: UserDocument;
};
import { AddContactDto } from './dto/add-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { ContactResponseDto } from './dto/contact-response.dto';

@Injectable()
export class ContactService {
  constructor(
    @InjectModel(Contact.name) private readonly contactModel: Model<ContactDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectPinoLogger(ContactService.name) private readonly logger: PinoLogger,
  ) {}

  // ─── ADD CONTACT ─────────────────────────────────────────────────────────────
  /**
   * Flow:
   *  1. Look up the target user by phoneNumber — must exist and be active
   *  2. Reject self-add
   *  3. Check for duplicate — can't save same person twice
   *  4. Create Contact record
   *  5. Return populated response
   */
  async addContact(ownerId: string, dto: AddContactDto): Promise<ContactResponseDto> {
    // Step 1 — find the target user by phone
    const targetUser = await this.userModel
      .findOne({ phoneNumber: dto.phoneNumber, accountStatus: AccountStatus.ACTIVE })
      .exec();

    if (!targetUser) {
      throw new NotFoundException(
        'No WhatsUp account found with that phone number. ' +
        'They need to sign up before you can add them.',
      );
    }

    const targetId = (targetUser._id as Types.ObjectId).toString();

    // Step 2 — prevent self-add
    if (targetId === ownerId) {
      throw new BadRequestException('You cannot add yourself as a contact.');
    }

    // Step 3 — check for duplicate
    const existing = await this.contactModel
      .findOne({
        ownerId: new Types.ObjectId(ownerId),
        contactUserId: new Types.ObjectId(targetId),
      })
      .exec();

    if (existing) {
      throw new ConflictException('This person is already in your contacts.');
    }

    // Step 4 — create the record
    const contact = await this.contactModel.create({
      ownerId: new Types.ObjectId(ownerId),
      contactUserId: new Types.ObjectId(targetId),
      nickname: dto.nickname ?? null,
    });

    this.logger.info({ ownerId, targetId }, 'Contact added');

    // Step 5 — return shaped response (manually attach populated user)
    const populated = Object.assign(contact, { contactUserId: targetUser }) as unknown as PopulatedContact;
    return this.toDto(populated);
  }

  // ─── LIST CONTACTS ────────────────────────────────────────────────────────────
  /**
   * Returns all saved contacts, sorted by displayName (nickname ?? name) A→Z.
   * Populates the live profile data from the User collection each time — so
   * name/avatar changes by the contact are always reflected.
   */
  async getContacts(ownerId: string): Promise<ContactResponseDto[]> {
    const contacts = await this.contactModel
      .find({ ownerId: new Types.ObjectId(ownerId) })
      .populate<{ contactUserId: UserDocument }>({
        path: 'contactUserId',
        model: 'User',
        select: 'name bio avatarUrl isOnline lastSeen phoneNumber privacySettings accountStatus',
      })
      .exec();

    // Filter out any whose accounts were deleted after being added
    const populated = contacts as unknown as PopulatedContact[];

    const active = populated.filter(
      (c) => c.contactUserId && c.contactUserId.accountStatus === AccountStatus.ACTIVE,
    );

    const dtos = active.map((c) => this.toDto(c));

    // Sort alphabetically by resolved display name
    return dtos.sort((a, b) =>
      (a.displayName ?? '').localeCompare(b.displayName ?? ''),
    );
  }

  // ─── GET SINGLE CONTACT ───────────────────────────────────────────────────────
  async getContact(ownerId: string, contactUserId: string): Promise<ContactResponseDto> {
    this.assertValidId(contactUserId);

    const contact = await this.contactModel
      .findOne({
        ownerId: new Types.ObjectId(ownerId),
        contactUserId: new Types.ObjectId(contactUserId),
      })
      .populate<{ contactUserId: UserDocument }>({
        path: 'contactUserId',
        model: 'User',
        select: 'name bio avatarUrl isOnline lastSeen phoneNumber privacySettings accountStatus',
      })
      .exec();

    if (!contact) throw new NotFoundException('Contact not found.');

    return this.toDto(contact as unknown as PopulatedContact);
  }

  // ─── UPDATE NICKNAME ─────────────────────────────────────────────────────────
  async updateContact(
    ownerId: string,
    contactUserId: string,
    dto: UpdateContactDto,
  ): Promise<ContactResponseDto> {
    this.assertValidId(contactUserId);

    const contact = await this.contactModel
      .findOne({
        ownerId: new Types.ObjectId(ownerId),
        contactUserId: new Types.ObjectId(contactUserId),
      })
      .populate<{ contactUserId: UserDocument }>({
        path: 'contactUserId',
        model: 'User',
        select: 'name bio avatarUrl isOnline lastSeen phoneNumber privacySettings accountStatus',
      })
      .exec();

    if (!contact) throw new NotFoundException('Contact not found.');

    // null clears the nickname; undefined means no change
    if (dto.nickname !== undefined) {
      contact.nickname = dto.nickname;
      await (contact as unknown as ContactDocument).save();
      this.logger.info({ ownerId, contactUserId }, 'Contact nickname updated');
    }

    return this.toDto(contact as unknown as PopulatedContact);
  }

  // ─── REMOVE CONTACT ───────────────────────────────────────────────────────────
  async removeContact(ownerId: string, contactUserId: string): Promise<void> {
    this.assertValidId(contactUserId);

    const result = await this.contactModel
      .deleteOne({
        ownerId: new Types.ObjectId(ownerId),
        contactUserId: new Types.ObjectId(contactUserId),
      })
      .exec();

    if (result.deletedCount === 0) {
      throw new NotFoundException('Contact not found.');
    }

    this.logger.info({ ownerId, contactUserId }, 'Contact removed');
  }

  // ─── UTILITY: IS CONTACT ─────────────────────────────────────────────────────
  /**
   * Used by other modules (chat, presence) to check privacy rules.
   * "Does ownerId have targetId saved in their contacts?"
   */
  async isContact(ownerId: string, targetId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(ownerId) || !Types.ObjectId.isValid(targetId)) return false;

    const exists = await this.contactModel.exists({
      ownerId: new Types.ObjectId(ownerId),
      contactUserId: new Types.ObjectId(targetId),
    });

    return Boolean(exists);
  }

  // ─── HELPERS ──────────────────────────────────────────────────────────────────

  private toDto(contact: PopulatedContact): ContactResponseDto {
    const user = contact.contactUserId;
    const priv = user.privacySettings;

    return {
      id: (contact._id as Types.ObjectId).toString(),
      userId: (user._id as Types.ObjectId).toString(),
      phoneNumber: user.phoneNumber,
      nickname: contact.nickname ?? null,
      // displayName: nickname takes priority over their real name
      displayName: contact.nickname ?? user.name ?? null,
      // Respect the contact's own privacy settings for what they expose
      avatarUrl: priv?.profilePhoto === 'nobody' ? null : (user.avatarUrl ?? null),
      bio: priv?.about === 'nobody' ? null : (user.bio ?? null),
      isOnline: priv?.lastSeen === 'nobody' ? false : user.isOnline,
      lastSeen: priv?.lastSeen === 'nobody' ? null : (user.lastSeen ?? null),
      isProfileComplete: Boolean(user.name),
      savedAt: (contact as unknown as { createdAt: Date }).createdAt,
    };
  }

  private assertValidId(id: string): void {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`'${id}' is not a valid user id.`);
    }
  }
}
