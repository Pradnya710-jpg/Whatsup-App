import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';

@ApiTags('Health')
@Controller()
export class AppController {
  constructor(private readonly config: ConfigService) {}

  @Get('health')
  @ApiOperation({ summary: 'Health check endpoint' })
  health() {
    return {
      status: 'ok',
      app: this.config.get('app.name'),
      environment: this.config.get('app.nodeEnv'),
      timestamp: new Date().toISOString(),
    };
  }
}
