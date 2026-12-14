import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { AIProvider } from './types';

export const DEFAULT_MODELS: Record<Exclude<AIProvider, 'none'>, string> = {
  // "latest" aliases keep working as Google ships new Flash versions.
  gemini: 'gemini-flash-latest',
  // OpenRouter's auto router picks a good model per prompt.
  openrouter: 'openrouter/auto',
};

export const KEY_URLS: Record<Exclude<AIProvider, 'none'>, string> = {
  gemini: 'https://aistudio.google.com/app/apikey',
  openrouter: 'https://openrouter.ai/keys',
};

export interface AIMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface AIConfig {
  provider: AIProvider;
  model: string;
  apiKey: string;
}

const keyName = (userId: string, provider: string) => `lumora_key_${userId}_${provider}`;

// Web has no secure keychain — fall back to browser storage there (iOS/Android use the encrypted keychain).

export async function saveKey(userId: string, provider: AIProvider, key: string) {
  const k = keyName(userId, provider);
  if (Platform.OS === 'web') {
    if (key) await AsyncStorage.setItem(k, key);
    else await AsyncStorage.removeItem(k);
    return;
  }
  if (key) await SecureStore.setItemAsync(k, key);
  else await SecureStore.deleteItemAsync(k);
}

export async function loadKey(userId: string, provider: AIProvider): Promise<string> {
  if (provider === 'none') return '';
  const k = keyName(userId, provider);
  if (Platform.OS === 'web') return (await AsyncStorage.getItem(k)) ?? '';
  try {
    return (await SecureStore.getItemAsync(k)) ?? '';
  } catch {
    return '';
  }
}

export class AIError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, ms = 60000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e: any) {
    throw new AIError(e?.name === 'AbortError' ? 'The AI took too long to answer. Try again.' : 'Network error. Check your connection.');
  } finally {
    clearTimeout(timer);
  }
}

async function readError(res: Response): Promise<string> {
  try {
    const j = await res.json();
    return j?.error?.message ?? j?.message ?? JSON.stringify(j).slice(0, 300);
  } catch {
    return `HTTP ${res.status}`;
  }
}

/** Ensures alternation and that the conversation ends on a user turn (required by newer Gemini models). */
function normalize(messages: AIMessage[]): AIMessage[] {
  const out: AIMessage[] = [];
  for (const m of messages) {
    if (!m.text.trim()) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.text += `\n\n${m.text}`;
    else out.push({ ...m });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  while (out.length && out[out.length - 1].role !== 'user') out.pop();
  return out;
}

export async function chat(
  cfg: AIConfig,
  opts: { system: string; messages: AIMessage[]; json?: boolean; maxTokens?: number },
): Promise<string> {
  if (cfg.provider === 'none' || !cfg.apiKey) throw new AIError('NO_KEY');
  const messages = normalize(opts.messages);
  if (!messages.length) throw new AIError('Empty message');

  if (cfg.provider === 'gemini') {
    const model = (cfg.model || DEFAULT_MODELS.gemini).replace(/^models\//, '');
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: opts.system }] },
          contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] })),
          generationConfig: {
            ...(opts.json ? { responseMimeType: 'application/json' } : {}),
            maxOutputTokens: opts.maxTokens ?? 4096,
          },
        }),
      },
    );
    if (!res.ok) throw new AIError(await readError(res), res.status);
    const j = await res.json();
    const parts = j?.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .filter((p: any) => !p.thought)
      .map((p: any) => p.text ?? '')
      .join('');
    if (!text) throw new AIError(j?.promptFeedback?.blockReason ? `Blocked: ${j.promptFeedback.blockReason}` : 'Empty response');
    return text;
  }

  // OpenRouter (OpenAI-compatible)
  const res = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
      'HTTP-Referer': 'https://lumora.app',
      'X-Title': 'Lumora Planner',
    },
    body: JSON.stringify({
      model: cfg.model || DEFAULT_MODELS.openrouter,
      messages: [{ role: 'system', content: opts.system }, ...messages.map((m) => ({ role: m.role, content: m.text }))],
      ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
      max_tokens: opts.maxTokens ?? 4096,
    }),
  });
  if (!res.ok) {
    const msg = await readError(res);
    // Some models reject response_format — retry once without it.
    if (opts.json && res.status === 400 && /response_format|json/i.test(msg)) {
      return chat(cfg, { ...opts, json: false });
    }
    throw new AIError(msg, res.status);
  }
  const j = await res.json();
  const text: string = j?.choices?.[0]?.message?.content ?? '';
  if (!text) throw new AIError(j?.error?.message ?? 'Empty response');
  return text;
}

export interface ModelInfo {
  id: string;
  label: string;
  free?: boolean;
}

export async function listModels(provider: AIProvider, apiKey: string): Promise<ModelInfo[]> {
  if (provider === 'gemini') {
    const res = await fetchWithTimeout('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!res.ok) throw new AIError(await readError(res), res.status);
    const j = await res.json();
    return (j.models ?? [])
      .filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
      .filter((m: any) => /gemini/i.test(m.name) && !/embedding|tts|image|live|audio/i.test(m.name))
      .map((m: any) => ({ id: String(m.name).replace(/^models\//, ''), label: m.displayName ?? m.name }))
      .reverse();
  }
  if (provider === 'openrouter') {
    const res = await fetchWithTimeout('https://openrouter.ai/api/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) throw new AIError(await readError(res), res.status);
    const j = await res.json();
    return (j.data ?? [])
      .filter((m: any) => (m.architecture?.output_modalities ?? ['text']).includes('text'))
      .map((m: any) => ({
        id: m.id,
        label: m.name ?? m.id,
        free: m.pricing && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0,
      }));
  }
  return [];
}

/** Extract a JSON object from a model reply (handles ```json fences and leading prose). */
export function parseJSON<T = any>(text: string): T | null {
  const tryParse = (s: string) => {
    try {
      return JSON.parse(s) as T;
    } catch {
      return null;
    }
  };
  const direct = tryParse(text.trim());
  if (direct) return direct;
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fence) {
    const f = tryParse(fence[1].trim());
    if (f) return f;
  }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) return tryParse(text.slice(start, end + 1));
  return null;
}
