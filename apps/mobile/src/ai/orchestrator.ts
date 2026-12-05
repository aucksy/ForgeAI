/**
 * Coach orchestrator: persists the user message, routes to the configured
 * provider (cloud tool-loop or local fallback), executes tools, persists the
 * coach reply + one message per rich card. NEVER throws to the UI.
 */
import * as FileSystem from 'expo-file-system/legacy';

import { cleanUntrusted, fenceInline, stripMarkers } from '@forgeai/theme';

import * as chatRepo from '@/db/repos/chatRepo';
import * as userRepo from '@/db/repos/userRepo';
import { getAnthropicKey, getGroqKey, getOpenAiKey } from '@/lib/keys';
import { todayISO } from '@/lib/date';
import { useSettings } from '@/store/settingsStore';
import type { AiProviderId, ChatMessage } from '@/types/models';

import { checkGrounding } from '@/ai/grounding';
import { localCoachReply, type LocalReply } from '@/ai/localCoach';
import { chatAnthropic } from '@/ai/providers/anthropic';
import { chatGroq } from '@/ai/providers/groq';
import { chatOpenAi } from '@/ai/providers/openai';
import { buildSystemPrompt } from '@/ai/system';
import { cunit } from '@/ai/unitText';
import { COACH_TOOLS } from '@/ai/tools';
import type { CoachCard, ProviderMessage, ProviderTurn } from '@/ai/types';

const MAX_TOOL_ROUNDS = 6;
const HISTORY_LIMIT = 20;
/** R-795: the most of a member's own message the coach reads back (cleaned, not fenced). */
const OWN_MAX = 8000;

const KEY_HINT =
  'Tip: I answered with the built-in local coach. Add a Claude, OpenAI or Groq API key in Settings for full conversational AI (and meal-photo estimation on Claude/OpenAI).';

function genericHelp(): LocalReply {
  return {
    text: [
      "I'm your coach — talk to me naturally. Try:",
      '• "What\'s my workout today?" / "Aaj kya karna hai?"',
      cunit() === 'lb' ? '• "Bench press 185 lb for 8, 7 and 6"' : '• "Bench press 80 kg for 8, 7 and 6"',
      '• "I had 2 rotis, dal and butter chicken"',
      '• "How much protein left today?" · "Show my records" · "Weekly summary"',
    ].join('\n'),
    cards: [],
  };
}

const PHOTO_OFFLINE_REPLY: LocalReply = {
  text:
    "I can't read photos in offline mode. Add a Claude or OpenAI key in Settings for meal-photo " +
    'estimates — or just tell me what you ate (e.g. "2 rotis, dal and paneer") and I\'ll log it.',
  cards: [],
};

function mediaTypeFromUri(uri: string): string {
  const ext = uri.split('?')[0].split('#')[0].split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    default:
      return 'image/jpeg';
  }
}

async function readImageBase64(
  uri: string,
): Promise<{ data: string; mediaType: string } | null> {
  try {
    const data = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
    return data ? { data, mediaType: mediaTypeFromUri(uri) } : null;
  } catch {
    return null;
  }
}

async function executeToolCall(
  call: ProviderTurn['toolCalls'][number],
  cards: CoachCard[],
): Promise<unknown> {
  const tool = COACH_TOOLS.find((t) => t.name === call.name);
  if (!tool) return { error: `Unknown tool: ${call.name}` };
  try {
    // R-795: the AI's tool inputs become saved routine, exercise and meal names: never with a marker in them.
    const args = stripMarkers(typeof call.args === 'object' && call.args !== null ? call.args : {});
    const run = await tool.execute(args);
    if (run.card) cards.push(run.card);
    return run.resultForModel;
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Tool execution failed.' };
  }
}

async function persistReply(saved: ChatMessage[], text: string, cards: CoachCard[]): Promise<void> {
  // R-795: nothing shown or saved carries a fence marker (the reply and every card field).
  saved.push(await chatRepo.addMessage({ role: 'coach', kind: 'text', text: stripMarkers(text) }));
  for (const card of cards) {
    saved.push(
      await chatRepo.addMessage({
        role: 'coach',
        kind: card.kind,
        text: stripMarkers(card.text),
        payload: stripMarkers(card.payload),
      }),
    );
  }
}

/**
 * One saved chat line as the AI reads it on the next turn. R-795: a card's caption is built from stored names (a
 * routine, an exercise, a meal), so it goes back as fenced data; the member's own messages and the coach's own replies
 * go back as they are (markers already stripped when saved). PURE.
 */
export function historyLine(m: Pick<ChatMessage, 'role' | 'kind' | 'text'>): ProviderMessage {
  // The member's own words: not fenced, but cleaned (a typed marker opens or closes nothing; G5 review 6).
  if (m.role === 'user') return { role: 'user', text: cleanUntrusted(m.text, OWN_MAX) };
  if (m.kind === 'text') return { role: 'assistant', text: stripMarkers(m.text) };
  return { role: 'assistant', text: `(card shown) ${fenceInline('data', m.text, 400)}` };
}

/**
 * Send one user message to the coach. Returns ALL newly persisted messages in
 * order (user message, coach text, one message per card). Errors surface as a
 * persisted 'error'-kind message — this function never throws.
 */
export async function sendToCoach(
  userText: string,
  imageUri?: string | null,
  userMessageId?: string,
): Promise<ChatMessage[]> {
  const saved: ChatMessage[] = [];
  try {
    saved.push(
      await chatRepo.addMessage({
        id: userMessageId,
        role: 'user',
        text: userText,
        imageUri: imageUri ?? null,
      }),
    );
  } catch {
    return saved; // DB unavailable — nothing else we can do.
  }

  // Cards from tool executions are DB writes committed mid-loop. Declared out here
  // so a later-round provider error can still surface what was already saved.
  const cards: CoachCard[] = [];
  try {
    const settings = useSettings.getState();
    let provider: AiProviderId = settings.ai.provider;
    let apiKey: string | null = null;
    let missingKey = false;

    if (provider === 'anthropic') {
      apiKey = await getAnthropicKey();
      if (!apiKey) {
        provider = 'local';
        missingKey = true;
      }
    } else if (provider === 'openai') {
      apiKey = await getOpenAiKey();
      if (!apiKey) {
        provider = 'local';
        missingKey = true;
      }
    } else if (provider === 'groq') {
      apiKey = await getGroqKey();
      if (!apiKey) {
        provider = 'local';
        missingKey = true;
      }
    }

    if (provider === 'local') {
      const parsed = await localCoachReply(userText);
      // A meal photo with no actionable text must be acknowledged, not answered
      // with the generic help blurb — the offline coach can't see images, so guide
      // the user to describe it (or add a cloud key) instead of looking broken.
      const reply = parsed ?? (imageUri ? PHOTO_OFFLINE_REPLY : genericHelp());
      await persistReply(saved, reply.text, reply.cards);
      if (missingKey) {
        saved.push(await chatRepo.addMessage({ role: 'coach', kind: 'text', text: KEY_HINT }));
      }
      return saved;
    }

    // ---------------------------------------------------------- cloud path
    if (!apiKey) throw new Error('Missing API key.'); // unreachable; narrows type
    const profile = await userRepo.getProfile();
    // Units come from the LIVE settings toggle, not the (never-updated) seeded
    // profile row — otherwise an lb user is coached in kg.
    const system = buildSystemPrompt({ ...profile, unitSystem: settings.unitSystem }, todayISO());

    const history = await chatRepo.getMessages(HISTORY_LIMIT);
    const msgs: ProviderMessage[] = [];
    for (const m of history) {
      if (m.kind === 'error' || !m.text.trim()) continue;
      msgs.push(historyLine(m));
    }
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();

    // The wire conversation MUST end on the current user turn: a caption-less
    // photo send has empty text and is dropped by the filter above, which would
    // leave a trailing assistant turn (rejected as a prefill — HTTP 400 on
    // Claude Sonnet 5 / Opus 4.8) and glue the image to a stale earlier message.
    // Cleaned as historyLine cleans it, so the comparison below still finds the current turn.
    const caption = cleanUntrusted(userText, OWN_MAX);
    const last = msgs[msgs.length - 1];
    const endsWithCurrentTurn = caption.length > 0 && last?.role === 'user' && last.text === caption;
    if (!msgs.length || !endsWithCurrentTurn) {
      if (imageUri || !msgs.length) {
        msgs.push({
          role: 'user',
          text: caption || 'Meal photo attached — estimate the calories and macros, then log it.',
        });
      }
    }

    if (imageUri && provider === 'groq') {
      // Groq's text models can't see images — replace the photo prompt with a
      // clear note instead of letting Groq reject the request (HTTP 400).
      msgs[msgs.length - 1].text =
        (caption ? `${caption}\n\n` : '') +
        "(I can't analyze photos on Groq — add a Claude or OpenAI key for meal-photo estimates, or describe the meal in words and I'll log it.)";
    } else if (imageUri) {
      const image = await readImageBase64(imageUri);
      if (image) msgs[msgs.length - 1].imageBase64 = image;
    }

    const chat =
      provider === 'anthropic' ? chatAnthropic : provider === 'groq' ? chatGroq : chatOpenAi;
    const cfg = {
      apiKey,
      model:
        provider === 'anthropic'
          ? settings.ai.anthropicModel
          : provider === 'groq'
            ? settings.ai.groqModel
            : settings.ai.openaiModel,
    };

    const toolResults: string[] = []; // grounding corpus (dev smoke-check only)
    let finalText = '';
    let exhausted = true; // still wanting tools when the round budget ran out
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const turn = await chat(cfg, system, msgs, COACH_TOOLS);
      if (!turn.toolCalls.length) {
        finalText = turn.text;
        exhausted = false;
        break;
      }
      msgs.push({ role: 'assistant', text: turn.text, toolCalls: turn.toolCalls });
      const collectCorpus = typeof __DEV__ !== 'undefined' && __DEV__;
      for (const call of turn.toolCalls) {
        const result = await executeToolCall(call, cards);
        if (collectCorpus) {
          try {
            toolResults.push(JSON.stringify(result) ?? '');
          } catch {
            /* non-serialisable result — skip from the grounding corpus */
          }
        }
        msgs.push({ role: 'tool', toolResult: { callId: call.id, result } });
      }
      finalText = turn.text; // best available if we exhaust the round budget
    }

    // Round budget exhausted while the model still wanted tools: its last `text`
    // is stale interim reasoning, not an answer. Make ONE final call with NO tools
    // (both providers accept tools.length===0) so it must summarise in prose.
    if (exhausted) {
      try {
        const summary = await chat(cfg, system, msgs, []);
        if (summary.text.trim()) finalText = summary.text;
      } catch {
        /* keep the best interim text; tools already ran and cards are saved */
      }
    }
    if (!finalText.trim()) finalText = cards.length ? 'Done — details below.' : 'Done!';

    // Grounding smoke-check: warn (dev only) if the reply quotes data-like numbers
    // absent from the system prompt + tool outputs. Never alters the user reply.
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      const g = checkGrounding(finalText, [system, ...toolResults]);
      if (!g.grounded) {
        console.warn('[coach grounding] possibly ungrounded numbers:', g.ungroundedNumbers.join(', '));
      }
    }

    await persistReply(saved, finalText, cards);
    return saved;
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Something went wrong.';
    try {
      // A tool may already have written to the DB before the failure (e.g. a
      // logged workout in round 1, then round 2's request dropped). Surface those
      // cards so the user doesn't think it failed and re-log a duplicate.
      if (cards.length) {
        await persistReply(saved, 'The connection dropped, but this was already saved:', cards);
      }
      saved.push(
        await chatRepo.addMessage({
          role: 'coach',
          kind: 'error',
          text: `${detail}\n\nCheck your API key and connection in Settings — or switch to the built-in Local coach, which works fully offline.`,
        }),
      );
    } catch {
      // Persistence itself failed; return what we have.
    }
    return saved;
  }
}
