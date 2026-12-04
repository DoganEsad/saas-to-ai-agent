// ONE definition with Zod gives us three things:
//   1. the TypeScript type       (WeeklySummary)  -> the compiler checks our code
//   2. the JSON Schema           (weeklySummaryJsonSchema) -> sent to the model
//   3. runtime validation        (WeeklySummarySchema.safeParse) -> checks the model's reply
import { z } from 'zod';

export const LOCALES = ['en', 'pl', 'tr'] as const;
export type Locale = (typeof LOCALES)[number];

export const WeeklySummarySchema = z.object({
  headline: z.string().min(5).max(120).describe('One sentence: the most important thing about this week'),
  keyNumbers: z
    .array(
      z.object({
        label: z.string().min(1).describe('Short label, e.g. "Visits"'),
        value: z.number().describe('Must be copied exactly from the data, never calculated or invented'),
      }),
    )
    .length(3)
    .describe('Exactly three numbers the owner should know'),
  risk: z.string().min(5).max(300).describe('One risk the owner should watch'),
  suggestedAction: z.string().min(5).max(300).describe('One concrete action for next week'),
  locale: z.enum(LOCALES).describe('Language the text is written in'),
});

export type WeeklySummary = z.infer<typeof WeeklySummarySchema>;

// Zod 4 can turn the schema into standard JSON Schema for the model.
const { $schema, ...jsonSchema } = z.toJSONSchema(WeeklySummarySchema) as any;
export const weeklySummaryJsonSchema = jsonSchema;
