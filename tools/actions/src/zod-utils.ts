import { z } from "zod";

export function getZodSchemaFields(schema: z.ZodObject<any>) {
  return Object.entries(schema._def.shape);
}

export function unwrapZodType(zodType: any) {
  let innerType = zodType;
  while (innerType._def.innerType || innerType._def.schema) {
    innerType = innerType._def.innerType || innerType._def.schema;
  }
  return innerType;
}

export function getZodDefaults(schema: z.ZodObject<any>) {
  const defaults: Record<string, any> = {};
  for (const [key, value] of Object.entries(schema._def.shape)) {
    const def = (value as any)._def;
    if (def.defaultValue !== undefined) {
      defaults[key] = def.defaultValue;
    }
  }
  return defaults;
}
