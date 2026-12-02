import { isAbsolute } from 'node:path';
import { z } from 'zod';

const trelloIdSchema = z.string().min(1, 'ID must not be empty');
const trelloIdOptionalSchema = z.string().min(1, 'ID must not be empty').optional();

export const credentialsSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required')
});

export const listBoardsSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  filter: z.enum(['all', 'open', 'closed']).optional().default('open')
});

export const getBoardSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  boardId: trelloIdSchema,
  includeDetails: z.boolean().optional().default(false)
});

export const getBoardListsSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  boardId: trelloIdSchema,
  filter: z.enum(['all', 'open', 'closed']).optional().default('open')
});

export const createCardSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  name: z.string().min(1, 'Card name is required').max(16384, 'Card name too long'),
  desc: z.string().max(16384, 'Description too long').optional(),
  idList: trelloIdSchema,
  pos: z.union([z.number().min(0), z.enum(['top', 'bottom'])]).optional(),
  due: z.string().datetime().optional(),
  idMembers: z.array(trelloIdSchema).optional(),
  idLabels: z.array(trelloIdSchema).optional()
});

export const updateCardSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  name: z.string().min(1).max(16384).optional(),
  desc: z.string().max(16384).optional(),
  closed: z.boolean().optional(),
  due: z.string().datetime().nullable().optional(),
  dueComplete: z.boolean().optional(),
  idList: trelloIdOptionalSchema,
  pos: z.union([z.number().min(0), z.enum(['top', 'bottom'])]).optional(),
  idMembers: z.array(trelloIdSchema).optional(),
  idLabels: z.array(trelloIdSchema).optional()
});

export const moveCardSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  idList: trelloIdSchema,
  pos: z.union([z.number().min(0), z.enum(['top', 'bottom'])]).optional()
});

export const getCardSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  includeDetails: z.boolean().optional().default(false)
});

export const deleteCardSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema
});

export const addCardLabelSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  labelId: trelloIdSchema
});

export const updateCommentSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  commentId: trelloIdSchema,
  text: z.string().min(1, 'Comment text is required')
});

export const deleteCommentSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  commentId: trelloIdSchema
});

export const removeCardLabelSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  labelId: trelloIdSchema
});

export const openQuestionsSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  boardId: trelloIdSchema.optional(),
  seit: z.union([
    z.number().int().min(1).max(365),
    z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'seit must be a date like 2026-11-01 or a number of days')
  ]).optional(),
  person: z.string().min(1).optional(),
  ohneListen: z.array(z.string().min(1)).optional(),
  modus: z.enum(['adressiert', 'alle_fragen']).optional()
});

export function validateOpenQuestions(data: unknown) {
  return openQuestionsSchema.parse(data);
}

export function validateCredentials(data: unknown) {
  return credentialsSchema.parse(data);
}

export function validateListBoards(data: unknown) {
  return listBoardsSchema.parse(data);
}

export function validateGetBoard(data: unknown) {
  return getBoardSchema.parse(data);
}

export function validateGetBoardLists(data: unknown) {
  return getBoardListsSchema.parse(data);
}

export function validateCreateCard(data: unknown) {
  return createCardSchema.parse(data);
}

export function validateUpdateCard(data: unknown) {
  return updateCardSchema.parse(data);
}

export function validateMoveCard(data: unknown) {
  return moveCardSchema.parse(data);
}

export function validateGetCard(data: unknown) {
  return getCardSchema.parse(data);
}

export function validateDeleteCard(data: unknown) {
  return deleteCardSchema.parse(data);
}

export function validateAddCardLabel(data: unknown) {
  return addCardLabelSchema.parse(data);
}

export function validateRemoveCardLabel(data: unknown) {
  return removeCardLabelSchema.parse(data);
}

export function validateUpdateComment(data: unknown) {
  return updateCommentSchema.parse(data);
}

export function validateDeleteComment(data: unknown) {
  return deleteCommentSchema.parse(data);
}

// ── Checklist Schemas ──────────────────────────────────────────────

export const createChecklistSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  name: z.string().min(1, 'Checklist name is required').max(16384, 'Checklist name too long'),
  pos: z.union([z.number().min(0), z.enum(['top', 'bottom'])]).optional()
});

export const addChecklistItemSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  checklistId: trelloIdSchema,
  name: z.string().min(1, 'Item name is required').max(16384, 'Item name too long'),
  pos: z.union([z.number().min(0), z.enum(['top', 'bottom'])]).optional(),
  checked: z.boolean().optional(),
  due: z.string().optional(),
  idMember: trelloIdOptionalSchema
});

export const updateChecklistItemSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  checkItemId: trelloIdSchema,
  name: z.string().min(1).max(16384).optional(),
  state: z.enum(['complete', 'incomplete']).optional(),
  pos: z.union([z.number().min(0), z.enum(['top', 'bottom'])]).optional(),
  due: z.string().optional(),
  idMember: trelloIdOptionalSchema
});

export const deleteChecklistItemSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  checklistId: trelloIdSchema,
  checkItemId: trelloIdSchema
});

export const deleteChecklistSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  checklistId: trelloIdSchema
});

// ── Attachment Schemas ─────────────────────────────────────────────

export const addAttachmentUrlSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  url: z.string().url('A valid URL is required'),
  name: z.string().max(256).optional(),
  setCover: z.boolean().optional()
});

export const addAttachmentFileSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  filePath: z.string().min(1, 'File path is required'),
  name: z.string().max(256).optional()
});

export const cardAttachmentSchema = z.object({
  apiKey: z.string().min(1, 'API key is required'),
  token: z.string().min(1, 'Token is required'),
  cardId: trelloIdSchema,
  attachmentId: trelloIdSchema
});

// Both IDs can end up in the file path, so they are checked like the input schema of the tool
const trelloPathIdSchema = z.string().regex(/^[a-zA-Z0-9]{1,24}$/, 'ID must be 1 to 24 letters or digits');

export const downloadAttachmentSchema = cardAttachmentSchema.extend({
  cardId: trelloPathIdSchema,
  attachmentId: trelloPathIdSchema,
  directory: z.string().refine(isAbsolute, 'Directory must be an absolute path').optional()
});

// ── Validation Functions ───────────────────────────────────────────

export function validateCreateChecklist(data: unknown) {
  return createChecklistSchema.parse(data);
}

export function validateAddChecklistItem(data: unknown) {
  return addChecklistItemSchema.parse(data);
}

export function validateUpdateChecklistItem(data: unknown) {
  return updateChecklistItemSchema.parse(data);
}

export function validateDeleteChecklistItem(data: unknown) {
  return deleteChecklistItemSchema.parse(data);
}

export function validateDeleteChecklist(data: unknown) {
  return deleteChecklistSchema.parse(data);
}

export function validateAddAttachmentUrl(data: unknown) {
  return addAttachmentUrlSchema.parse(data);
}

export function validateAddAttachmentFile(data: unknown) {
  return addAttachmentFileSchema.parse(data);
}

export function validateDeleteAttachment(data: unknown) {
  return cardAttachmentSchema.parse(data);
}

export function validateDownloadAttachment(data: unknown) {
  return downloadAttachmentSchema.parse(data);
}

export function formatValidationError(error: z.ZodError): string {
  const issues = error.issues.map(issue => {
    const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
    return `${path}${issue.message}`;
  });
  return `Validation error: ${issues.join(', ')}`;
}