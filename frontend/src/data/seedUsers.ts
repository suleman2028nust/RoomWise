import type { User } from '@/types/auth';

// password "test123" → btoa("test123") = "dGVzdDEyMw=="
export const SEED_USERS: User[] = [
  {
    id: 'user-test',
    username: 'test',
    passwordHash: 'dGVzdDEyMw==',
    createdAt: '2024-01-01T00:00:00.000Z',
    displayName: 'Test User',
  },
];
