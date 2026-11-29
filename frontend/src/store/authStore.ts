'use client';

import { create } from 'zustand';
import type { User, AuthState } from '@/types/auth';
import { SEED_USERS } from '@/data/seedUsers';

const USERS_KEY = 'roomwise_users_v1';
const SESSION_KEY = 'roomwise_session_v1';

function safeGet<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function safeSet<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or private browsing
  }
}

function hashPassword(password: string): string {
  return btoa(password);
}

export const useAuthStore = create<AuthState>((set, get) => ({
  currentUser: null,
  isAuthModalOpen: false,
  authModalMode: 'login',

  initAuth: () => {
    // Load or seed user list
    let users = safeGet<User[]>(USERS_KEY);
    if (!users || users.length === 0) {
      users = SEED_USERS;
      safeSet(USERS_KEY, users);
    } else {
      // Ensure seed users always exist (in case of storage clear of only session)
      const hasSeed = users.some((u) => u.id === SEED_USERS[0].id);
      if (!hasSeed) {
        users = [...SEED_USERS, ...users];
        safeSet(USERS_KEY, users);
      }
    }

    // Restore session
    const sessionUserId = safeGet<string>(SESSION_KEY);
    if (sessionUserId) {
      const user = users.find((u) => u.id === sessionUserId) ?? null;
      set({ currentUser: user });
    }
  },

  login: (username: string, password: string) => {
    const users = safeGet<User[]>(USERS_KEY) ?? SEED_USERS;
    const user = users.find(
      (u) => u.username.toLowerCase() === username.toLowerCase()
    );
    if (!user) {
      return { success: false, error: 'No account found with that username.' };
    }
    if (user.passwordHash !== hashPassword(password)) {
      return { success: false, error: 'Incorrect password.' };
    }
    safeSet(SESSION_KEY, user.id);
    set({ currentUser: user, isAuthModalOpen: false });
    // Re-init room store for this user
    if (typeof window !== 'undefined') {
      import('@/store/roomStore').then(({ useRoomStore }) => {
        useRoomStore.setState({ hasInitialized: false });
        useRoomStore.getState().initFromStorage();
      });
    }
    return { success: true };
  },

  signup: (username: string, password: string) => {
    if (!username.trim()) return { success: false, error: 'Username is required.' };
    if (username.trim().length < 3)
      return { success: false, error: 'Username must be at least 3 characters.' };
    if (password.length < 6)
      return { success: false, error: 'Password must be at least 6 characters.' };

    const users = safeGet<User[]>(USERS_KEY) ?? SEED_USERS;
    const exists = users.some(
      (u) => u.username.toLowerCase() === username.trim().toLowerCase()
    );
    if (exists) {
      return { success: false, error: 'That username is already taken.' };
    }

    const newUser: User = {
      id: `user-${Date.now()}`,
      username: username.trim(),
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
      displayName: username.trim(),
    };
    const updated = [...users, newUser];
    safeSet(USERS_KEY, updated);
    safeSet(SESSION_KEY, newUser.id);
    set({ currentUser: newUser, isAuthModalOpen: false });
    // Re-init room store for this new user (they get default projects)
    if (typeof window !== 'undefined') {
      import('@/store/roomStore').then(({ useRoomStore }) => {
        useRoomStore.setState({ hasInitialized: false });
        useRoomStore.getState().initFromStorage();
      });
    }
    return { success: true };
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(SESSION_KEY);
    }
    set({ currentUser: null });
    // Reset room store
    if (typeof window !== 'undefined') {
      import('@/store/roomStore').then(({ useRoomStore }) => {
        useRoomStore.setState({ hasInitialized: false, projects: [], isStudioOpen: false });
      });
    }
  },

  updateProfile: (updates: { displayName?: string }) => {
    const current = get().currentUser;
    if (!current) return;
    const trimmed = updates.displayName?.trim();
    const updatedUser: User = {
      ...current,
      displayName: trimmed || current.username,
    };
    const users = safeGet<User[]>(USERS_KEY) ?? SEED_USERS;
    const updatedUsers = users.map((u) => (u.id === current.id ? updatedUser : u));
    safeSet(USERS_KEY, updatedUsers);
    set({ currentUser: updatedUser });
  },

  changePassword: (currentPassword: string, newPassword: string) => {
    const current = get().currentUser;
    if (!current) {
      return { success: false, error: 'You must be signed in to change your password.' };
    }
    if (current.passwordHash !== hashPassword(currentPassword)) {
      return { success: false, error: 'Current password is incorrect.' };
    }
    if (newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters.' };
    }
    if (newPassword === currentPassword) {
      return { success: false, error: 'New password must be different from your current password.' };
    }
    const updatedUser: User = {
      ...current,
      passwordHash: hashPassword(newPassword),
    };
    const users = safeGet<User[]>(USERS_KEY) ?? SEED_USERS;
    const updatedUsers = users.map((u) => (u.id === current.id ? updatedUser : u));
    safeSet(USERS_KEY, updatedUsers);
    set({ currentUser: updatedUser });
    return { success: true };
  },

  openAuthModal: (mode: 'login' | 'signup' = 'login') => {
    set({ isAuthModalOpen: true, authModalMode: mode });
  },

  closeAuthModal: () => {
    set({ isAuthModalOpen: false });
  },
}));
