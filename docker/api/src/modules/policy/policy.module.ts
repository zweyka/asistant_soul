import { Module } from '@nestjs/common';
import { PolicyService } from './policy.service';

/**
 * PolicyModule — движок правил маршрутизации.
 * Не имеет собственных entity — работает с данными из AgentDefinition.
 */
@Module({
  providers: [PolicyService],
  exports: [PolicyService],
})
export class PolicyModule {}
