import type { Progress } from './types';
import {
  createDefaultProgress,
  loadProgress,
  normalizeProgress,
} from './storage';

export const MAX_PROFILES = 6;
export const PROFILE_AVATARS = [
  '🦊',
  '🐼',
  '🚀',
  '🐯',
  '🐸',
  '🦄',
  '🚂',
  '⚽',
  '🐱',
  '🐶',
];

export interface ChildProfile {
  id: string;
  name: string;
  avatar: string;
  progress: Progress;
  createdAt: string;
}

export interface ProfilesState {
  version: 1;
  activeChildId: string;
  children: ChildProfile[];
  /** Настройки устройства/родителя, общие для всех детей. */
  settings?: Progress['settings'];
}

const PROFILES_KEY = 'bukvy.profiles.v1';

function now(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeId(): string {
  return `c${Date.now().toString(36)}${Math.floor(Math.random() * 1000)
    .toString(36)
    .padStart(2, '0')}`;
}

export function createProfile(
  name: string,
  avatar = PROFILE_AVATARS[0],
  progress: Progress = createDefaultProgress(),
): ChildProfile {
  return {
    id: makeId(),
    name: name.trim().slice(0, 20) || 'Игрок',
    avatar: PROFILE_AVATARS.includes(avatar) ? avatar : PROFILE_AVATARS[0],
    progress,
    createdAt: now(),
  };
}

export function addProfile(
  state: ProfilesState,
  name: string,
  avatar: string,
): ProfilesState {
  if (state.children.length >= MAX_PROFILES) return state;
  const child = createProfile(name, avatar);
  return {
    ...state,
    children: [...state.children, child],
    activeChildId: child.id,
  };
}

export function deleteProfile(
  state: ProfilesState,
  id: string,
): ProfilesState {
  if (state.children.length <= 1) return state;
  const children = state.children.filter((child) => child.id !== id);
  if (children.length === state.children.length) return state;
  return {
    ...state,
    children,
    activeChildId:
      state.activeChildId === id ? children[0]?.id ?? '' : state.activeChildId,
  };
}

export function renameProfile(
  state: ProfilesState,
  id: string,
  name: string,
): ProfilesState {
  const trimmed = name.trim().slice(0, 20);
  if (!trimmed || !state.children.some((child) => child.id === id)) {
    return state;
  }
  return {
    ...state,
    children: state.children.map((child) =>
      child.id === id ? { ...child, name: trimmed } : child,
    ),
  };
}

export function setActiveProfile(
  state: ProfilesState,
  id: string,
): ProfilesState {
  if (!state.children.some((child) => child.id === id)) return state;
  return { ...state, activeChildId: id };
}

export function activeProfile(state: ProfilesState): ChildProfile {
  return (
    state.children.find((child) => child.id === state.activeChildId) ??
    state.children[0]!
  );
}

export function loadProfiles(): ProfilesState {
  try {
    const raw = window.localStorage.getItem(PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ProfilesState> | null;
      if (parsed && Array.isArray(parsed.children) && parsed.children.length > 0) {
        const children = parsed.children
          .filter(
            (child): child is ChildProfile =>
              Boolean(child) &&
              typeof child.id === 'string' &&
              typeof child.name === 'string' &&
              typeof child.avatar === 'string' &&
              Boolean(child.progress),
          )
          .slice(0, MAX_PROFILES)
          .map((child) => ({
            ...child,
            progress: normalizeProgress(child.progress),
          }));
        if (children.length > 0) {
          const activeChildId = children.some(
            (child) => child.id === parsed.activeChildId,
          )
            ? (parsed.activeChildId as string)
            : children[0].id;
          const settings =
            parsed.settings && typeof parsed.settings === 'object'
              ? normalizeProgress({ settings: parsed.settings }).settings
              : children[0]?.progress.settings;
          return { version: 1, activeChildId, children, settings };
        }
      }
    }
  } catch {
    // Падаем в миграцию старого прогресса.
  }

  const child = createProfile('Игрок', PROFILE_AVATARS[0], loadProgress());
  return {
    version: 1,
    activeChildId: child.id,
    children: [child],
    settings: child.progress.settings,
  };
}

/** Списывает монетки у активного профиля. null — монеток не хватило. */
export function spendCoins(
  state: ProfilesState,
  amount: number,
): ProfilesState | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const child = activeProfile(state);
  const coins = child.progress.coins;
  if (coins < amount) return null;
  const progress: Progress = {
    ...child.progress,
    coins: coins - amount,
  };
  return {
    ...state,
    children: state.children.map((item) =>
      item.id === child.id ? { ...item, progress } : item,
    ),
  };
}

/** Списывает очки азбуки у активного профиля. null — очков не хватило. */
export function spendPoints(
  state: ProfilesState,
  amount: number,
): ProfilesState | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const child = activeProfile(state);
  const points = child.progress.alphabet.points;
  if (points < amount) return null;
  const progress: Progress = {
    ...child.progress,
    alphabet: { ...child.progress.alphabet, points: points - amount },
  };
  return {
    ...state,
    children: state.children.map((item) =>
      item.id === child.id ? { ...item, progress } : item,
    ),
  };
}

export function saveProfiles(state: ProfilesState): void {
  try {
    window.localStorage.setItem(PROFILES_KEY, JSON.stringify(state));
  } catch {
    // Приватный режим — игра работает без сохранения.
  }
}
