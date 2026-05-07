import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ToolsController } from './tools.controller';
import { ToolsService } from './tools.service';
import { ToolDefinition } from './entities/tool-definition.entity';

/**
 * ToolsModule — реестр и исполнение инструментов.
 *
 * ToolsService экспортируется для использования в RuntimeModule.
 * Регистрация локальных обработчиков производится через
 * toolsService.registerLocalExecutor() при инициализации модулей.
 */
@Module({
  imports: [TypeOrmModule.forFeature([ToolDefinition])],
  controllers: [ToolsController],
  providers: [ToolsService],
  exports: [ToolsService],
})
export class ToolsModule {}
