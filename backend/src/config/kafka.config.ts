import { registerAs } from '@nestjs/config';

export default registerAs('kafka', () => ({
  brokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092').split(','),
  clientId: process.env.KAFKA_CLIENT_ID ?? 'whatsup-backend',
  groupId: process.env.KAFKA_GROUP_ID ?? 'whatsup-group',
  topics: {
    chatMessages: 'chat-messages',
    notifications: 'notifications',
    statusUpdates: 'status-updates',
    analyticsEvents: 'analytics-events',
    presenceEvents: 'presence-events',
  },
}));
