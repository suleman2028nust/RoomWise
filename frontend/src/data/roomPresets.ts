export interface RoomCategoryPreset {
  type: string;
  width: number;
  length: number;
  height: number;
}

export const ROOM_CATEGORY_PRESETS: RoomCategoryPreset[] = [
  { type: 'Bedroom', width: 4.5, length: 5.0, height: 2.8 },
  { type: 'Kids Room', width: 3.6, length: 4.0, height: 2.8 },
  { type: 'Living room', width: 5.5, length: 6.5, height: 3.0 },
  { type: 'Kitchen', width: 4.2, length: 4.6, height: 2.8 },
  { type: 'Bathroom', width: 3.0, length: 3.4, height: 2.7 },
  { type: 'Dining room', width: 4.4, length: 5.0, height: 2.8 },
  { type: 'Study / Home Office', width: 3.6, length: 4.2, height: 2.8 },
  { type: 'Entryway / Foyer', width: 3.0, length: 3.6, height: 2.8 },
];

export const ROOM_CATEGORIES: string[] = ROOM_CATEGORY_PRESETS.map((r) => r.type);

export function getRoomPreset(roomType: string): RoomCategoryPreset {
  const lower = roomType.toLowerCase();
  return (
    ROOM_CATEGORY_PRESETS.find((r) => r.type.toLowerCase() === lower) ??
    ROOM_CATEGORY_PRESETS[0]
  );
}

export function suggestRoomName(roomType: string, projects: readonly { name: string }[]): string {
  const base = roomType.replace(/\broom\b/g, 'Room');
  const taken = new Set(projects.map(project => project.name.trim().toLowerCase()));
  let name = base;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = base + ' ' + i;
  return name;
}
