import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KnowledgeService } from './knowledge.service';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeSource } from './entities/knowledge-source.entity';
import { KnowledgeChunk } from './entities/knowledge-chunk.entity';

@Module({
  imports: [TypeOrmModule.forFeature([KnowledgeSource, KnowledgeChunk])],
  controllers: [KnowledgeController],
  providers: [KnowledgeService],
  exports: [KnowledgeService],
})
export class KnowledgeModule {}
