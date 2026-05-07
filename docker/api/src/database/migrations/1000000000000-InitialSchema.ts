import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Начальная миграция — создаёт все таблицы AssistantSoul.
 *
 * Таблицы:
 * - agent_definitions      — конфигурации агентов
 * - tool_definitions        — описания инструментов
 * - conversations           — диалоги
 * - messages                — сообщения диалогов
 * - agent_runs              — запуски агентов
 * - run_steps               — шаги выполнения
 * - budget_accounts         — бюджетные счета
 * - budget_ledger           — лог финансовых операций
 * - knowledge_sources       — источники знаний
 * - knowledge_chunks        — чанки с embeddings
 */
export class InitialSchema1000000000000 implements MigrationInterface {
  name = 'InitialSchema1000000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ===================== agent_definitions =====================
    await queryRunner.query(`
      CREATE TABLE \`agent_definitions\` (
        \`id\` varchar(36) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deletedAt\` datetime(3) NULL,
        \`tenantId\` varchar(100) NOT NULL,
        \`slug\` varchar(100) NOT NULL,
        \`name\` varchar(200) NOT NULL,
        \`description\` text NULL,
        \`version\` varchar(20) NOT NULL DEFAULT '1.0.0',
        \`isActive\` tinyint NOT NULL DEFAULT 1,
        \`identity\` json NOT NULL,
        \`modelPolicy\` json NOT NULL,
        \`toolIds\` json NOT NULL DEFAULT ('[]'),
        \`knowledgeSourceIds\` json NOT NULL DEFAULT ('[]'),
        \`routingPolicy\` json NULL,
        \`memoryPolicy\` json NULL,
        \`collaborationPolicy\` json NULL,
        \`safetyPolicy\` json NULL,
        \`metadata\` json NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_agent_tenant\` (\`tenantId\`),
        UNIQUE INDEX \`IDX_agent_tenant_slug\` (\`tenantId\`, \`slug\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ===================== tool_definitions =====================
    await queryRunner.query(`
      CREATE TABLE \`tool_definitions\` (
        \`id\` varchar(36) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deletedAt\` datetime(3) NULL,
        \`tenantId\` varchar(100) NOT NULL,
        \`name\` varchar(100) NOT NULL,
        \`displayName\` varchar(200) NOT NULL,
        \`description\` text NOT NULL,
        \`inputSchema\` json NOT NULL,
        \`outputSchema\` json NOT NULL,
        \`sideEffectLevel\` enum('read','write','external_call','money') NOT NULL DEFAULT 'read',
        \`executorType\` enum('local','http','mcp') NOT NULL DEFAULT 'local',
        \`executorConfig\` json NOT NULL,
        \`timeoutMs\` int NOT NULL DEFAULT 30000,
        \`retryPolicy\` json NULL,
        \`requiresConfirmation\` tinyint NOT NULL DEFAULT 0,
        \`isActive\` tinyint NOT NULL DEFAULT 1,
        \`category\` varchar(50) NULL,
        \`metadata\` json NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_tool_tenant\` (\`tenantId\`),
        UNIQUE INDEX \`IDX_tool_tenant_name\` (\`tenantId\`, \`name\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ===================== conversations =====================
    await queryRunner.query(`
      CREATE TABLE \`conversations\` (
        \`id\` varchar(36) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deletedAt\` datetime(3) NULL,
        \`tenantId\` varchar(100) NOT NULL,
        \`userId\` varchar(200) NULL,
        \`title\` varchar(500) NULL,
        \`channel\` varchar(50) NOT NULL DEFAULT 'api',
        \`status\` enum('active','paused','completed','archived') NOT NULL DEFAULT 'active',
        \`primaryAgentId\` varchar(100) NULL,
        \`metadata\` json NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_conv_tenant_date\` (\`tenantId\`, \`createdAt\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ===================== messages =====================
    await queryRunner.query(`
      CREATE TABLE \`messages\` (
        \`id\` varchar(36) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deletedAt\` datetime(3) NULL,
        \`conversationId\` varchar(36) NOT NULL,
        \`senderType\` enum('user','agent','system','tool') NOT NULL,
        \`senderId\` varchar(200) NULL,
        \`senderName\` varchar(200) NULL,
        \`content\` longtext NULL,
        \`contentData\` json NULL,
        \`visibility\` enum('user_visible','internal','system') NOT NULL DEFAULT 'user_visible',
        \`runId\` varchar(36) NULL,
        \`citations\` json NULL,
        \`metadata\` json NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_msg_conv_date\` (\`conversationId\`, \`createdAt\`),
        CONSTRAINT \`FK_msg_conv\` FOREIGN KEY (\`conversationId\`) REFERENCES \`conversations\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ===================== agent_runs =====================
    await queryRunner.query(`
      CREATE TABLE \`agent_runs\` (
        \`id\` varchar(36) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deletedAt\` datetime(3) NULL,
        \`tenantId\` varchar(100) NOT NULL,
        \`conversationId\` varchar(36) NOT NULL,
        \`agentId\` varchar(100) NOT NULL,
        \`agentSlug\` varchar(100) NULL,
        \`parentRunId\` varchar(36) NULL,
        \`inputGoal\` text NULL,
        \`outputResult\` longtext NULL,
        \`status\` enum('pending','running','completed','failed','cancelled') NOT NULL DEFAULT 'pending',
        \`modelUsed\` varchar(100) NULL,
        \`tokensInput\` int NOT NULL DEFAULT 0,
        \`tokensOutput\` int NOT NULL DEFAULT 0,
        \`costUsd\` decimal(10,6) NOT NULL DEFAULT 0,
        \`durationMs\` int NULL,
        \`currentStepId\` varchar(36) NULL,
        \`errorMessage\` text NULL,
        \`traceId\` varchar(64) NULL,
        \`metadata\` json NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_run_conv_date\` (\`conversationId\`, \`createdAt\`),
        INDEX \`IDX_run_tenant_agent\` (\`tenantId\`, \`agentId\`),
        INDEX \`IDX_run_status\` (\`status\`),
        CONSTRAINT \`FK_run_conv\` FOREIGN KEY (\`conversationId\`) REFERENCES \`conversations\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ===================== run_steps =====================
    await queryRunner.query(`
      CREATE TABLE \`run_steps\` (
        \`id\` varchar(36) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deletedAt\` datetime(3) NULL,
        \`runId\` varchar(36) NOT NULL,
        \`stepIndex\` int NOT NULL DEFAULT 0,
        \`stepType\` enum('retrieval','policy_decision','llm_call','tool_call','delegation','memory_read','memory_write','output') NOT NULL,
        \`input\` json NULL,
        \`output\` json NULL,
        \`status\` enum('pending','running','completed','failed','skipped') NOT NULL DEFAULT 'pending',
        \`durationMs\` int NULL,
        \`tokensInput\` int NULL,
        \`tokensOutput\` int NULL,
        \`costUsd\` decimal(10,6) NULL,
        \`errorMessage\` text NULL,
        \`spanId\` varchar(32) NULL,
        \`metadata\` json NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_step_run_idx\` (\`runId\`, \`stepIndex\`),
        CONSTRAINT \`FK_step_run\` FOREIGN KEY (\`runId\`) REFERENCES \`agent_runs\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ===================== budget_accounts =====================
    await queryRunner.query(`
      CREATE TABLE \`budget_accounts\` (
        \`id\` varchar(36) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deletedAt\` datetime(3) NULL,
        \`scopeType\` varchar(50) NOT NULL,
        \`scopeId\` varchar(200) NOT NULL,
        \`period\` varchar(20) NOT NULL,
        \`limitUsd\` decimal(10,4) NOT NULL,
        \`spentUsd\` decimal(10,6) NOT NULL DEFAULT 0,
        \`reservedUsd\` decimal(10,6) NOT NULL DEFAULT 0,
        \`limitMode\` enum('hard_limit','soft_limit') NOT NULL DEFAULT 'soft_limit',
        \`periodStart\` datetime NOT NULL,
        \`periodEnd\` datetime NOT NULL,
        \`isActive\` tinyint NOT NULL DEFAULT 1,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`IDX_budget_scope_period\` (\`scopeType\`, \`scopeId\`, \`period\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ===================== budget_ledger =====================
    await queryRunner.query(`
      CREATE TABLE \`budget_ledger\` (
        \`id\` varchar(36) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deletedAt\` datetime(3) NULL,
        \`accountId\` varchar(36) NOT NULL,
        \`runId\` varchar(200) NULL,
        \`stepId\` varchar(200) NULL,
        \`type\` enum('reserve','commit','release','refund') NOT NULL,
        \`amountUsd\` decimal(10,6) NOT NULL,
        \`model\` varchar(100) NULL,
        \`tokensInput\` int NULL,
        \`tokensOutput\` int NULL,
        \`reason\` text NULL,
        \`metadata\` json NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_ledger_account_date\` (\`accountId\`, \`createdAt\`),
        INDEX \`IDX_ledger_run\` (\`runId\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ===================== knowledge_sources =====================
    await queryRunner.query(`
      CREATE TABLE \`knowledge_sources\` (
        \`id\` varchar(36) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deletedAt\` datetime(3) NULL,
        \`tenantId\` varchar(100) NOT NULL,
        \`name\` varchar(200) NOT NULL,
        \`description\` text NULL,
        \`sourceType\` enum('file','url','text','database') NOT NULL,
        \`sourceConfig\` json NOT NULL,
        \`indexingConfig\` json NULL,
        \`indexingStatus\` enum('pending','indexing','indexed','failed','outdated') NOT NULL DEFAULT 'pending',
        \`lastIndexedAt\` datetime NULL,
        \`chunkCount\` int NOT NULL DEFAULT 0,
        \`isActive\` tinyint NOT NULL DEFAULT 1,
        \`metadata\` json NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_ks_tenant\` (\`tenantId\`, \`name\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ===================== knowledge_chunks =====================
    await queryRunner.query(`
      CREATE TABLE \`knowledge_chunks\` (
        \`id\` varchar(36) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deletedAt\` datetime(3) NULL,
        \`sourceId\` varchar(36) NOT NULL,
        \`chunkIndex\` int NOT NULL,
        \`content\` longtext NOT NULL,
        \`embedding\` json NULL,
        \`positionMetadata\` json NULL,
        \`tokenCount\` int NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_chunk_source_idx\` (\`sourceId\`, \`chunkIndex\`),
        CONSTRAINT \`FK_chunk_source\` FOREIGN KEY (\`sourceId\`) REFERENCES \`knowledge_sources\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`knowledge_chunks\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`knowledge_sources\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`budget_ledger\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`budget_accounts\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`run_steps\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`agent_runs\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`messages\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`conversations\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`tool_definitions\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`agent_definitions\``);
  }
}
