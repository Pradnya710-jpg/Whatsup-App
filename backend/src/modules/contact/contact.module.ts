import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Contact, ContactSchema } from './schemas/contact.schema';
import { User, UserSchema } from '../auth/schemas/user.schema';
import { ContactService } from './contact.service';
import { ContactController } from './contact.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Contact.name, schema: ContactSchema },
      // Re-register User so ContactService can query it directly
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [ContactController],
  providers: [ContactService],
  // Export ContactService so chat/presence modules can call isContact()
  exports: [ContactService],
})
export class ContactModule {}
