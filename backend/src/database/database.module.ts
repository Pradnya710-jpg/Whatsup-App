import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>('database.uri'),
        dbName: config.get<string>('database.dbName'),
        connectionFactory: (connection) => {
          connection.on('connected', () => {
            console.log('MongoDB connected');
          });
          connection.on('disconnected', () => {
            console.warn('MongoDB disconnected');
          });
          connection.on('error', (err: Error) => {
            console.error('MongoDB error:', err.message);
          });
          return connection;
        },
      }),
    }),
  ],
})
export class DatabaseModule {}
