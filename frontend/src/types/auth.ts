export interface User {
  id: string;
  username: string;
  passwordHash: string; // btoa(password) — simple, not cryptographic
  createdAt: string;
  displayName?: string;
}

export interface AuthState {
  currentUser: User | null;
  isAuthModalOpen: boolean;
  authModalMode: 'login' | 'signup';

  // Actions
  initAuth: () => void;
  login: (username: string, password: string) => { success: boolean; error?: string };
  signup: (username: string, password: string) => { success: boolean; error?: string };
  logout: () => void;
  updateProfile: (updates: { displayName?: string }) => void;
  changePassword: (currentPassword: string, newPassword: string) => { success: boolean; error?: string };
  openAuthModal: (mode?: 'login' | 'signup') => void;
  closeAuthModal: () => void;
}
