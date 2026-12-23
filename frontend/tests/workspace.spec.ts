import { expect, test } from '@playwright/test';
import { useRoomStore } from '../src/store/roomStore';
import { useAuthStore } from '../src/store/authStore';

test('accounts retain separate preferences, room drafts and history across sign-out and reset', () => {
  const saved = new Map<string,string>();
  const globals = ['window', 'localStorage'].map(key => ({
    key, descriptor: Object.getOwnPropertyDescriptor(globalThis, key),
  }));
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key: string, value: string) => saved.set(key, value),
    getItem: (key: string) => saved.get(key) ?? null,
    removeItem: (key: string) => saved.delete(key),
  } });
  const auth = useAuthStore.getState;
  const room = useRoomStore.getState;
  try {
    auth().initAuth();
    expect(auth().signup('first', 'room🏡123').success).toBe(true);
    room().updateSettings({ units: 'imperial' });
    room().createProject({ name: 'Private bedroom', roomType: 'Bedroom', width: 2, length: 4, height: 3 });
    for (const op of room().openings) expect(op.offsetFromCorner + op.width).toBeLessThanOrEqual(2);
    room().addFurnitureFromCatalog('ceramic-vase');
    const backup = room().exportAllProjectsJSON();
    expect(room().importProjectsJSON('{"projects":[{}]}')).toBe(false);
    expect(room().projects).toHaveLength(1);
    expect(saved.has('roomwise_project_v1')).toBe(false);
    auth().logout();
    expect(auth().login('test', 'test123').success).toBe(true);
    expect(room().activityHistory).toHaveLength(0);
    expect(room().projects.some(p => p.name === 'Private bedroom')).toBe(false);
    room().clearAllLocalData();
    auth().logout();
    expect(auth().login('first', 'room🏡123').success).toBe(true);
    expect(room().settings.units).toBe('imperial');
    expect(room().activityHistory.some(a => a.projectName === 'Private bedroom')).toBe(true);
    expect(room().activeProjectName).toBe('Private bedroom');
    room().clearAllLocalData();
    auth().logout();
    auth().login('first', 'room🏡123');
    expect(room().projects.some(p => p.name === 'Private bedroom')).toBe(false);
    expect(room().importProjectsJSON(backup)).toBe(true);
    expect(room().activeProjectName).toBe('Private bedroom');
  } finally {
    useAuthStore.setState(useAuthStore.getInitialState());
    useRoomStore.setState(useRoomStore.getInitialState());
    for (const {key, descriptor} of globals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
