import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { ContactService } from './contact.service';
import { AddContactDto } from './dto/add-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { ContactResponseDto } from './dto/contact-response.dto';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';

@ApiTags('Contacts')
@ApiBearerAuth('access-token')
@Controller('contacts')
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  // ─── POST /contacts ─────────────────────────────────────────────────────────
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a contact by phone number' })
  @ApiResponse({ status: 201, type: ContactResponseDto })
  @ApiResponse({ status: 404, description: 'Phone number not registered' })
  @ApiResponse({ status: 409, description: 'Already in contacts' })
  async addContact(
    @CurrentUser() user: JwtPayload,
    @Body() dto: AddContactDto,
  ) {
    const data = await this.contactService.addContact(user.sub, dto);
    return { success: true, data };
  }

  // ─── GET /contacts ──────────────────────────────────────────────────────────
  @Get()
  @ApiOperation({ summary: 'List all my contacts, sorted A→Z by display name' })
  @ApiResponse({ status: 200, type: [ContactResponseDto] })
  async getContacts(@CurrentUser() user: JwtPayload) {
    const data = await this.contactService.getContacts(user.sub);
    return { success: true, data };
  }

  // ─── GET /contacts/:contactUserId ───────────────────────────────────────────
  @Get(':contactUserId')
  @ApiOperation({ summary: 'Get a single contact by their user id' })
  @ApiParam({ name: 'contactUserId', description: 'MongoDB ObjectId of the contact user' })
  @ApiResponse({ status: 200, type: ContactResponseDto })
  @ApiResponse({ status: 404, description: 'Contact not found' })
  async getContact(
    @CurrentUser() user: JwtPayload,
    @Param('contactUserId') contactUserId: string,
  ) {
    const data = await this.contactService.getContact(user.sub, contactUserId);
    return { success: true, data };
  }

  // ─── PATCH /contacts/:contactUserId ─────────────────────────────────────────
  @Patch(':contactUserId')
  @ApiOperation({ summary: 'Update nickname for a contact (null to clear it)' })
  @ApiParam({ name: 'contactUserId', description: 'MongoDB ObjectId of the contact user' })
  @ApiResponse({ status: 200, type: ContactResponseDto })
  @ApiResponse({ status: 404, description: 'Contact not found' })
  async updateContact(
    @CurrentUser() user: JwtPayload,
    @Param('contactUserId') contactUserId: string,
    @Body() dto: UpdateContactDto,
  ) {
    const data = await this.contactService.updateContact(user.sub, contactUserId, dto);
    return { success: true, data };
  }

  // ─── DELETE /contacts/:contactUserId ────────────────────────────────────────
  @Delete(':contactUserId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a contact' })
  @ApiParam({ name: 'contactUserId', description: 'MongoDB ObjectId of the contact user' })
  @ApiResponse({ status: 200, description: 'Contact removed' })
  @ApiResponse({ status: 404, description: 'Contact not found' })
  async removeContact(
    @CurrentUser() user: JwtPayload,
    @Param('contactUserId') contactUserId: string,
  ) {
    await this.contactService.removeContact(user.sub, contactUserId);
    return { success: true, data: { message: 'Contact removed' } };
  }
}
