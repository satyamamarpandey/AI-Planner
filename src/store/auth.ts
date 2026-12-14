import { cancelEverything } from '../lib/notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { deviceLanguage } from '../i18n/device';
import { saveKey } from '../lib/ai';
import type { User } from '../lib/types';
import { useData } from './data';

const USERS_KEY = 'lumora:users';
const SESSION_KEY = 'lumora_session';
const GUEST_LANG_KEY = 'lumora:guestLang';
const ROUNDS = 400;

// The session id lives in the keychain on iOS/Android; web has no secure store.
const session = {
  get: async () => (Platform.OS === 'web' ? AsyncStorage.getItem(SESSION_KEY) : SecureStore.getItemAsync(SESSION_KEY)),
  set: async (v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(SESSION_KEY, v) : SecureStore.setItemAsync(SESSION_KEY, v)),
  del: async () => (Platform.OS === 'web' ? AsyncStorage.removeItem(SESSION_KEY) : SecureStore.deleteItemAsync(SESSION_KEY)),
};

async function hashPassword(password: string, salt: string): Promise<string> {
  let h = `${salt}:${password}`;
  for (let i = 0; i < ROUNDS; i++) {
    h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${h}${salt}`);
  }
  return h;
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const normEmail = (e: string) => e.trim().toLowerCase();

async function readUsers(): Promise<User[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(USERS_KEY)) ?? '[]');
  } catch {
    return [];
  }
}

export type AuthError = 'errExists' | 'errInvalid';

interface AuthState {
  ready: boolean;
  user: User | null;
  locked: boolean;
  guestLang: string;
  init: () => Promise<void>;
  setGuestLang: (l: string) => void;
  signUp: (name: string, email: string, password: string) => Promise<AuthError | null>;
  signIn: (email: string, password: string) => Promise<AuthError | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  unlock: () => void;
  updateProfile: (name: string) => Promise<void>;
}

export const useAuth = create<AuthState>((set, get) => ({
  ready: false,
  user: null,
  locked: false,
  guestLang: deviceLanguage(),

  init: async () => {
    const guestLang = (await AsyncStorage.getItem(GUEST_LANG_KEY)) ?? deviceLanguage();
    const users = await readUsers();
    let sessionId: string | null = null;
    try {
      sessionId = await session.get();
    } catch {}
    const user = users.find((u) => u.id === sessionId) ?? null;
    if (user) {
      await useData.getState().load(user.id, guestLang);
      const locked = !!useData.getState().data?.settings.biometricLock;
      set({ user, locked, guestLang, ready: true });
    } else {
      set({ ready: true, guestLang });
    }
  },

  setGuestLang: (l) => {
    set({ guestLang: l });
    AsyncStorage.setItem(GUEST_LANG_KEY, l).catch(() => {});
  },

  signUp: async (name, email, password) => {
    const users = await readUsers();
    if (users.some((u) => u.email === normEmail(email))) return 'errExists';
    const salt = hex(Crypto.getRandomBytes(16));
    const user: User = {
      id: Crypto.randomUUID(),
      name: name.trim(),
      email: normEmail(email),
      salt,
      hash: await hashPassword(password, salt),
      createdAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(USERS_KEY, JSON.stringify([...users, user]));
    await session.set(user.id);
    await useData.getState().load(user.id, get().guestLang);
    set({ user, locked: false });
    return null;
  },

  signIn: async (email, password) => {
    const users = await readUsers();
    const user = users.find((u) => u.email === normEmail(email));
    if (!user) return 'errInvalid';
    const h = await hashPassword(password, user.salt);
    if (h !== user.hash) return 'errInvalid';
    await session.set(user.id);
    await useData.getState().load(user.id, get().guestLang);
    set({ user, locked: false });
    return null;
  },

  signOut: async () => {
    // Reminders belong to this account: never let them fire for (or leak to) the next person.
    await cancelEverything();
    await session.del().catch(() => {});
    useData.getState().unload();
    set({ user: null, locked: false });
  },

  deleteAccount: async () => {
    const { user } = get();
    if (!user) return;
    const users = (await readUsers()).filter((u) => u.id !== user.id);
    await AsyncStorage.setItem(USERS_KEY, JSON.stringify(users));
    for (const p of ['gemini', 'openrouter'] as const) {
      await saveKey(user.id, p, '').catch(() => {});
    }
    await cancelEverything();
    await useData.getState().wipe();
    await session.del().catch(() => {});
    set({ user: null, locked: false });
  },

  unlock: () => set({ locked: false }),

  updateProfile: async (name) => {
    const { user } = get();
    if (!user) return;
    const users = await readUsers();
    const next = { ...user, name: name.trim() || user.name };
    await AsyncStorage.setItem(USERS_KEY, JSON.stringify(users.map((u) => (u.id === user.id ? next : u))));
    set({ user: next });
  },
}));
