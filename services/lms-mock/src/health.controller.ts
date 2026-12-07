import { Controller, Get } from '@nestjs/common';

@Controller('v1/health')
export class HealthController {
  // Liveness: la exención de clave vive en el middleware.
  @Get()
  health() {
    return { status: 'ok' };
  }
}
