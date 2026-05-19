/**
 * Модель для деградации при soft-limit бюджета или policy.
 * Порядок: degradedModel → последний fallback → preferredModel.
 */
export function resolveDegradedModel(modelPolicy?: Record<string, any>): string {
  if (!modelPolicy) return 'gpt-4o-mini';

  if (typeof modelPolicy.degradedModel === 'string' && modelPolicy.degradedModel) {
    return modelPolicy.degradedModel;
  }

  const fallbacks = modelPolicy.fallbackModels;
  if (Array.isArray(fallbacks) && fallbacks.length > 0) {
    return fallbacks[fallbacks.length - 1];
  }

  return modelPolicy.preferredModel || 'gpt-4o-mini';
}

/**
 * overrideModel из routingPolicy: устаревшие правила с gpt-4o-mini
 * заменяются на модель деградации агента, если задан другой preferredModel.
 */
export function resolvePolicyOverrideModel(
  overrideModel: string | undefined,
  modelPolicy?: Record<string, any>,
): string | undefined {
  if (!overrideModel) return undefined;

  const preferred = modelPolicy?.preferredModel as string | undefined;
  if (
    overrideModel === 'gpt-4o-mini' &&
    preferred &&
    preferred !== 'gpt-4o-mini'
  ) {
    return resolveDegradedModel(modelPolicy);
  }

  return overrideModel;
}
