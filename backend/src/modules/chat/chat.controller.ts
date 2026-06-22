import {
  Controller, Get, Post, Patch, Delete,
  Body, Param, Query, HttpCode, HttpStatus,
} from '@nestjs/common';
import {
  ApiTags, ApiOperation, ApiResponse,
  ApiBearerAuth, ApiParam, ApiQuery,
} from '@nestjs/swagger';
import { ChatService } from './chat.service';
import { MessageService } from './message.service';
import { CreateDirectChatDto } from './dto/create-direct-chat.dto';
import { CreateGroupChatDto } from './dto/create-group-chat.dto';
import { UpdateGroupChatDto } from './dto/update-group-chat.dto';
import { AddMembersDto } from './dto/add-members.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { EditMessageDto } from './dto/edit-message.dto';
import { ChatResponseDto } from './dto/chat-response.dto';
import { MessageResponseDto } from './dto/message-response.dto';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';

@ApiTags('Chat')
@ApiBearerAuth('access-token')
@Controller('chats')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly messageService: MessageService,
  ) {}

  // ─── POST /chats/direct ─────────────────────────────────────────────────────
  @Post('direct')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Create or retrieve an existing direct chat with a user' })
  @ApiResponse({ status: 200, type: ChatResponseDto })
  async createDirectChat(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateDirectChatDto,
  ) {
    const data = await this.chatService.createDirectChat(user.sub, dto);
    return { success: true, data };
  }

  // ─── POST /chats/group ──────────────────────────────────────────────────────
  @Post('group')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new group chat' })
  @ApiResponse({ status: 201, type: ChatResponseDto })
  async createGroupChat(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateGroupChatDto,
  ) {
    const data = await this.chatService.createGroupChat(user.sub, dto);
    return { success: true, data };
  }

  // ─── PATCH /chats/:chatId/group ──────────────────────────────────────────────
  @Patch(':chatId/group')
  @ApiOperation({ summary: 'Update group name / description (admin only)' })
  @ApiParam({ name: 'chatId' })
  @ApiResponse({ status: 200, type: ChatResponseDto })
  async updateGroupChat(
    @CurrentUser() user: JwtPayload,
    @Param('chatId') chatId: string,
    @Body() dto: UpdateGroupChatDto,
  ) {
    const data = await this.chatService.updateGroupChat(user.sub, chatId, dto);
    return { success: true, data };
  }

  // ─── POST /chats/:chatId/members ─────────────────────────────────────────────
  @Post(':chatId/members')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add members to a group (admin only)' })
  @ApiParam({ name: 'chatId' })
  @ApiResponse({ status: 200, type: ChatResponseDto })
  async addMembers(
    @CurrentUser() user: JwtPayload,
    @Param('chatId') chatId: string,
    @Body() dto: AddMembersDto,
  ) {
    const data = await this.chatService.addMembers(user.sub, chatId, dto);
    return { success: true, data };
  }

  // ─── DELETE /chats/:chatId/members/:userId ───────────────────────────────────
  @Delete(':chatId/members/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a member or leave the group' })
  @ApiParam({ name: 'chatId' })
  @ApiParam({ name: 'userId', description: 'Pass own userId to leave' })
  async removeMember(
    @CurrentUser() user: JwtPayload,
    @Param('chatId') chatId: string,
    @Param('userId') targetUserId: string,
  ) {
    await this.chatService.removeMember(user.sub, chatId, targetUserId);
    return { success: true, data: { message: 'Member removed' } };
  }

  // ─── GET /chats ─────────────────────────────────────────────────────────────
  @Get()
  @ApiOperation({ summary: 'List all my chats, newest first' })
  @ApiResponse({ status: 200, type: [ChatResponseDto] })
  async getChats(@CurrentUser() user: JwtPayload) {
    const data = await this.chatService.getChats(user.sub);
    return { success: true, data };
  }

  // ─── GET /chats/:chatId ──────────────────────────────────────────────────────
  @Get(':chatId')
  @ApiOperation({ summary: 'Get a single chat by id' })
  @ApiParam({ name: 'chatId' })
  @ApiResponse({ status: 200, type: ChatResponseDto })
  async getChat(
    @CurrentUser() user: JwtPayload,
    @Param('chatId') chatId: string,
  ) {
    const data = await this.chatService.getChat(user.sub, chatId);
    return { success: true, data };
  }

  // ─── POST /chats/:chatId/read ────────────────────────────────────────────────
  @Post(':chatId/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark all messages in a chat as read' })
  @ApiParam({ name: 'chatId' })
  async markAsRead(
    @CurrentUser() user: JwtPayload,
    @Param('chatId') chatId: string,
  ) {
    const readMessageIds = await this.chatService.markAsRead(user.sub, chatId);
    return { success: true, data: { readMessageIds } };
  }

  // ─── GET /chats/:chatId/messages ────────────────────────────────────────────
  @Get(':chatId/messages')
  @ApiOperation({ summary: 'Get paginated messages (newest first, cursor-based)' })
  @ApiParam({ name: 'chatId' })
  @ApiQuery({ name: 'cursor', required: false, description: 'ISO timestamp of last fetched message' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, type: [MessageResponseDto] })
  async getMessages(
    @CurrentUser() user: JwtPayload,
    @Param('chatId') chatId: string,
    @Query() pagination: PaginationDto,
  ) {
    const { messages, cursor, hasMore } = await this.messageService.getMessages(
      user.sub, chatId, pagination,
    );
    return { success: true, data: messages, meta: { cursor, hasMore } };
  }

  // ─── POST /chats/:chatId/messages ────────────────────────────────────────────
  @Post(':chatId/messages')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Send a message (also available via WebSocket)' })
  @ApiParam({ name: 'chatId' })
  @ApiResponse({ status: 201, type: MessageResponseDto })
  async sendMessage(
    @CurrentUser() user: JwtPayload,
    @Param('chatId') chatId: string,
    @Body() dto: SendMessageDto,
  ) {
    const data = await this.messageService.sendMessage(user.sub, chatId, dto);
    return { success: true, data };
  }

  // ─── PATCH /chats/:chatId/messages/:messageId ────────────────────────────────
  @Patch(':chatId/messages/:messageId')
  @ApiOperation({ summary: 'Edit a text message (sender only)' })
  @ApiParam({ name: 'chatId' })
  @ApiParam({ name: 'messageId' })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  async editMessage(
    @CurrentUser() user: JwtPayload,
    @Param('chatId') chatId: string,
    @Param('messageId') messageId: string,
    @Body() dto: EditMessageDto,
  ) {
    const data = await this.messageService.editMessage(user.sub, chatId, messageId, dto);
    return { success: true, data };
  }

  // ─── DELETE /chats/:chatId/messages/:messageId ───────────────────────────────
  @Delete(':chatId/messages/:messageId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a message (forEveryone=true: sender only)' })
  @ApiParam({ name: 'chatId' })
  @ApiParam({ name: 'messageId' })
  @ApiQuery({ name: 'forEveryone', required: false, type: Boolean })
  async deleteMessage(
    @CurrentUser() user: JwtPayload,
    @Param('chatId') chatId: string,
    @Param('messageId') messageId: string,
    @Query('forEveryone') forEveryone = false,
  ) {
    await this.messageService.deleteMessage(
      user.sub, chatId, messageId,
      forEveryone === true || forEveryone === ('true' as unknown),
    );
    return { success: true, data: { message: 'Message deleted' } };
  }
}
