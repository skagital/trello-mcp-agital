import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { TrelloClient } from '../trello/client.js';
import { extractErrorMessage } from '../utils/errors.js';
import { validateOpenQuestions } from '../utils/validation.js';

/*
 * Offene Fragen an eine Person über alle Karten eines Boards.
 *
 * Statt die Kommentare jeder Karte einzeln zu laden, holt das Tool alle Kommentare des Boards
 * seit einem Stichtag in einem Abruf (/boards/{id}/actions?filter=commentCard) und wertet sie
 * hier aus. Offen ist eine Frage, wenn eine andere Person nach dem letzten Kommentar der
 * gesuchten Person auf derselben Karte geschrieben hat und der Text die Person anspricht.
 */

const DEFAULT_BOARD_ID = '56a7e3b1ed97adbf2a2515d9';
const DEFAULT_DAYS = 30;
const DEFAULT_EXCLUDED_LISTS = ['DONE'];
const PAGE_SIZE = 1000;
const MAX_PAGES = 10;
const EXCERPT_LENGTH = 300;
// Kurze Erwähnung ohne Fragezeichen gilt als Statusmeldung. Devs stellen Fragen oft ohne „?“
// als Vorschlag mit Widerspruchsfrist, die sind lang. Gemessen am 02.12.2026 am Product Backlog.
const HINT_MAX_LENGTH = 200;

type Mode = 'adressiert' | 'alle_fragen';

interface CommentAction {
  id: string;
  date: string;
  cardId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  text: string;
}

const credentialProps = {
  apiKey: {
    type: 'string',
    description: 'Trello API key (automatically provided by Claude.app from your stored credentials)'
  },
  token: {
    type: 'string',
    description: 'Trello API token (automatically provided by Claude.app from your stored credentials)'
  }
} as const;

export const trelloOpenQuestionsTool: Tool = {
  name: 'trello_offene_fragen',
  description: 'Find cards with open questions to a person in one call. Loads all comments of a board since a date and returns cards where someone else addressed the person (@username or first name) after the person last commented on that card. Cards that are archived or sit in excluded lists (default DONE) are left out. Use this instead of reading comments card by card.',
  inputSchema: {
    type: 'object',
    properties: {
      ...credentialProps,
      boardId: {
        type: 'string',
        description: 'Board ID. Default: Product Backlog (56a7e3b1ed97adbf2a2515d9)',
        pattern: '^[a-zA-Z0-9]{1,24}$'
      },
      seit: {
        description: 'Only comments from this point on: a date like "2026-11-01" or a number of days back. Default: 30 days',
        oneOf: [
          { type: 'string' },
          { type: 'integer', minimum: 1, maximum: 365 }
        ]
      },
      person: {
        type: 'string',
        description: 'Trello username or member ID of the person the questions are for. Default: "me" (the authenticated user)'
      },
      ohneListen: {
        type: 'array',
        items: { type: 'string' },
        description: 'List names whose cards are ignored (case-insensitive). Default: ["DONE"]'
      },
      modus: {
        type: 'string',
        enum: ['adressiert', 'alle_fragen'],
        description: '"adressiert" (default): only comments that mention the person by @username or first name. A short mention (under 200 characters) without a question mark is marked "hinweis" (status note), every other mention "adressiert" (question, proposal or deviation to decide on). "alle_fragen": additionally every comment with a question mark after the person\'s last comment, marked as "möglich"'
      }
    },
    required: ['apiKey', 'token']
  }
};

function resolveSince(seit: string | number | undefined): string {
  if (typeof seit === 'string') {
    const parsed = new Date(seit);
    if (Number.isNaN(parsed.getTime())) {
      throw { message: `Invalid date for seit: ${seit}` };
    }
    return parsed.toISOString();
  }
  const days = seit ?? DEFAULT_DAYS;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Muster für @username und den Vornamen als ganzes Wort, Umlaut auch als ae/oe/ue. */
function buildAddressPatterns(username: string, fullName: string): RegExp[] {
  const patterns = [new RegExp(`@${escapeRegExp(username)}(?![\\p{L}\\p{N}_])`, 'iu')];
  const firstName = fullName.trim().split(/\s+/)[0];
  if (firstName && firstName.length >= 3) {
    const variants = new Set([
      firstName,
      firstName.replace(/ä/gi, 'ae').replace(/ö/gi, 'oe').replace(/ü/gi, 'ue').replace(/ß/g, 'ss')
    ]);
    for (const variant of variants) {
      patterns.push(new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegExp(variant)}(?![\\p{L}\\p{N}_])`, 'iu'));
    }
  }
  return patterns;
}

function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > EXCERPT_LENGTH ? `${flat.slice(0, EXCERPT_LENGTH)}…` : flat;
}

function toCommentAction(action: any): CommentAction | null {
  const cardId = action?.data?.card?.id;
  if (!cardId) {
    return null;
  }
  return {
    id: action.id,
    date: action.date,
    cardId,
    authorId: action.idMemberCreator,
    authorName: action.memberCreator?.fullName ?? '',
    authorUsername: action.memberCreator?.username ?? '',
    text: action.data?.text ?? ''
  };
}

async function loadComments(client: TrelloClient, boardId: string, since: string) {
  const comments: CommentAction[] = [];
  let before: string | undefined;
  let pages = 0;
  let truncated = false;

  while (true) {
    const response = await client.getBoardCommentActions(boardId, { since, before, limit: PAGE_SIZE });
    const page = response.data ?? [];
    pages++;
    for (const action of page) {
      const comment = toCommentAction(action);
      if (comment) {
        comments.push(comment);
      }
    }
    if (page.length < PAGE_SIZE) {
      break;
    }
    if (pages >= MAX_PAGES) {
      truncated = true;
      break;
    }
    before = page[page.length - 1].id;
  }

  return { comments, pages, truncated };
}

export async function handleTrelloOpenQuestions(args: unknown) {
  try {
    const parsed = validateOpenQuestions(args);
    const client = new TrelloClient({ apiKey: parsed.apiKey, token: parsed.token });
    const boardId = parsed.boardId ?? DEFAULT_BOARD_ID;
    const mode: Mode = parsed.modus ?? 'adressiert';
    const since = resolveSince(parsed.seit);
    const excludedLists = new Set(
      (parsed.ohneListen ?? DEFAULT_EXCLUDED_LISTS).map(name => name.trim().toLowerCase())
    );

    const [memberResponse, listsResponse, cardsResponse, commentResult] = await Promise.all([
      client.getMember(parsed.person ?? 'me', { fields: ['id', 'username', 'fullName'] }),
      client.getBoardLists(boardId, 'all'),
      client.getBoardCardsBasic(boardId),
      loadComments(client, boardId, since)
    ]);

    const member = memberResponse.data;
    const patterns = buildAddressPatterns(member.username, member.fullName ?? '');
    const listNames = new Map((listsResponse.data ?? []).map(list => [list.id, list.name]));
    const cards = new Map((cardsResponse.data ?? []).map(card => [card.id, card]));

    const byCard = new Map<string, CommentAction[]>();
    for (const comment of commentResult.comments) {
      const entries = byCard.get(comment.cardId) ?? [];
      entries.push(comment);
      byCard.set(comment.cardId, entries);
    }

    const results = [];
    for (const [cardId, entries] of byCard) {
      const card = cards.get(cardId);
      if (!card || card.closed) {
        continue;
      }
      const listName = listNames.get(card.idList) ?? card.idList;
      if (excludedLists.has(listName.trim().toLowerCase())) {
        continue;
      }

      entries.sort((a, b) => a.date.localeCompare(b.date));
      const lastOwn = entries.filter(entry => entry.authorId === member.id).pop();
      const after = entries.filter(entry =>
        entry.authorId !== member.id && (!lastOwn || entry.date > lastOwn.date)
      );

      const questions = [];
      for (const entry of after) {
        const addressed = patterns.some(pattern => pattern.test(entry.text));
        const hasQuestionMark = entry.text.includes('?');
        const isShortNote = !hasQuestionMark && entry.text.trim().length < HINT_MAX_LENGTH;
        const possible = !addressed && mode === 'alle_fragen' && hasQuestionMark;
        if (addressed || possible) {
          questions.push({
            art: addressed ? (isShortNote ? 'hinweis' : 'adressiert') : 'möglich',
            von: entry.authorName || entry.authorUsername,
            datum: entry.date,
            text: excerpt(entry.text),
            commentId: entry.id
          });
        }
      }

      if (questions.length > 0) {
        results.push({
          karte: card.name,
          url: card.shortUrl,
          cardId,
          liste: listName,
          letzteEigeneAntwort: lastOwn?.date ?? null,
          aeltesteOffeneFrage: questions[0].datum,
          fragen: questions
        });
      }
    }

    results.sort((a, b) => a.aeltesteOffeneFrage.localeCompare(b.aeltesteOffeneFrage));

    const withQuestion = results.filter(card => card.fragen.some(q => q.art === 'adressiert')).length;
    const result = {
      summary: `${results.length} card(s) with open comments to ${member.fullName} (@${member.username}) since ${since.slice(0, 10)}, ${withQuestion} of them with a question or proposal (adressiert)`,
      person: { id: member.id, username: member.username, fullName: member.fullName },
      boardId,
      seit: since,
      modus: mode,
      ohneListen: [...excludedLists],
      kommentareGeprueft: commentResult.comments.length,
      seitenGeladen: commentResult.pages,
      abgeschnitten: commentResult.truncated
        ? `Stopped after ${MAX_PAGES * PAGE_SIZE} comments, older comments in the period were not checked. Use a later seit.`
        : false,
      hinweis: 'Questions written before seit are not seen. A comment by the person counts as an answer to everything before it on that card.',
      karten: results
    };

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(result, null, 2)
        }
      ]
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text' as const,
          text: `Error finding open questions: ${extractErrorMessage(error)}`
        }
      ],
      isError: true
    };
  }
}
