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

export function getZodEnumValues(zodType: any): string[] | undefined {
  const innerType = unwrapZodType(zodType);
  // Check for ZodEnum
  if (innerType._def.values) {
    return Array.isArray(innerType._def.values)
      ? innerType._def.values
      : Object.values(innerType._def.values);
  }
  return undefined;
}

export function getZodDefaults(schema: z.ZodObject<any>) {
  const defaults: Record<string, any> = {};
  for (const [key, value] of Object.entries(schema._def.shape)) {
    const zodType = value as any;
    const def = zodType._def;

    // Check for explicit default
    if (def.defaultValue !== undefined) {
      defaults[key] = def.defaultValue;
    } else {
      // Check if it's an enum and use first value as default
      const enumValues = getZodEnumValues(zodType);
      if (enumValues && enumValues.length > 0) {
        defaults[key] = enumValues[0];
      }
    }
  }
  return defaults;
}
