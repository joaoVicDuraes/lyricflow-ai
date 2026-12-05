import {z} from 'zod';

export const trackInputSchema = z.object({
  id: z.string().trim().max(64).optional().default(''),
  title: z.string().trim().min(1, 'Escolha uma música válida (título e artista).').max(200),
  artist: z.string().trim().min(1, 'Escolha uma música válida (título e artista).').max(200),
  album: z.string().trim().max(200).optional().default(''),
  duration: z.coerce.number().finite().nonnegative().optional().default(0).transform(v => Math.round(v))
});

export const lyricsRequestSchema = z.object({
  track: trackInputSchema
});

export const analysisRequestSchema = z.object({
  track: trackInputSchema,
  index: z.coerce.number().int().min(0, 'Escolha um verso válido.'),
  byStanza: z.boolean().optional().default(false),
  verses: z.array(z.string().trim().max(300)).max(12).optional(),
  target: z.string().trim().max(300).optional(),
  before: z.string().trim().max(300).optional(),
  after: z.string().trim().max(300).optional()
});

export const audioClipWindowSchema = z
  .object({
    start: z.coerce.number().finite().nonnegative(),
    end: z.coerce.number().finite().nonnegative(),
    rawStart: z.coerce.number().finite().nonnegative(),
    rawEnd: z.coerce.number().finite().nonnegative(),
    paddingSec: z.coerce.number().finite().nonnegative()
  })
  .refine(c => c.end >= c.start && c.rawEnd >= c.rawStart, {
    message: 'Janela de áudio inválida (end deve ser >= start).'
  });

export const lessonPlanAnchorInputSchema = z.object({
  rowIndex: z.coerce.number().int().min(0, 'Índice de verso inválido.'),
  text: z.string().trim().min(1, 'Verso âncora inválido.').max(300),
  before: z.string().trim().max(300).optional(),
  after: z.string().trim().max(300).optional(),
  clip: audioClipWindowSchema.optional(),
  highlightPhrase: z.string().trim().max(200).optional()
});

export const lessonPlanRequestSchema = z.object({
  track: trackInputSchema,
  anchors: z.array(lessonPlanAnchorInputSchema).min(1).max(4).optional(),
  seed: z.coerce.number().int().min(0).max(1000).optional().default(0)
});

export type TrackPayload = z.infer<typeof trackInputSchema>;
export type AnalysisRequest = z.infer<typeof analysisRequestSchema>;
export type LessonPlanAnchorInput = z.infer<typeof lessonPlanAnchorInputSchema>;
export type LessonPlanRequest = z.infer<typeof lessonPlanRequestSchema>;
