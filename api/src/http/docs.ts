import { ApiBody } from '@nestjs/swagger';
import { z } from 'zod';

/**
 * Documents a request body in OpenAPI straight from the shared Zod schema, so the docs
 * can never drift from what the domain layer actually validates.
 */
export function ZodBody(schema: z.ZodType, description?: string) {
  const json = z.toJSONSchema(schema, { unrepresentable: 'any', io: 'input' }) as Record<string, unknown>;
  delete json.$schema;
  return ApiBody({ description, schema: json as never });
}
