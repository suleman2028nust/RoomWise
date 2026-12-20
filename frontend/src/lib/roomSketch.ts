import { matchRoomCategory } from './voiceCommands';
import type { RoomOpening, WallOrientation } from '@/types/roomwise';

export type Point = { x: number; y: number };
export type Outline = Point & { width: number; height: number };

export function parseRoomSize(phrase: string) {
  const words = ['zero','one','two','three','four','five','six','seven','eight','nine','ten',
    'eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
  const text = phrase.toLowerCase().replace(/\b[a-z]+\b/g, word =>
    words.includes(word) ? String(words.indexOf(word)) : word);
  const match = text.match(/(?:^|[\s,])(\d+(?:\.\d+)?)\s*(ft|feet|foot|m|met(?:er|re)s?)?\s*(?:by|x|×)\s*(\d+(?:\.\d+)?)\s*(ft|feet|foot|m|met(?:er|re)s?)?\b/);
  if (!match || !(match[2] || match[4])) return;
  const metres = (value: string, unit: string) => Number(value) * (unit.startsWith('f') ? .3048 : 1);
  const width = metres(match[1], match[2] || match[4]);
  const length = metres(match[3], match[4] || match[2]);
  if (Math.min(width,length) < 3 || Math.max(width,length) > 12) return;
  return { width, length, roomType: matchRoomCategory(text) };
}

export function recognizeOutline(points: Point[]): Outline | undefined {
  const left = Math.min(...points.map(point => point.x));
  const top = Math.min(...points.map(point => point.y));
  const width = Math.max(...points.map(point => point.x)) - left;
  const height = Math.max(...points.map(point => point.y)) - top;
  if (Math.min(width,height) < 48) return;
  const first = points[0], last = points[points.length-1];
  const diagonal = Math.abs(first.x-last.x) > width*.85 && Math.abs(first.y-last.y) > height*.85;
  const nearEdge = points.filter(point => Math.min(
    (point.x-left)/width, (left+width-point.x)/width,
    (point.y-top)/height, (top+height-point.y)/height) < .17);
  if (!diagonal && (nearEdge.length < points.length*.78 ||
    Math.hypot(first.x-last.x,first.y-last.y) > Math.min(width,height)*.45)) return;
  return { x:left, y:top, width, height };
}

export function wallStroke(points: Point[], box: Outline, room: { width: number; length: number }) {
  const first = points[0], last = points[points.length-1];
  const horizontal = Math.abs(last.x-first.x) >= Math.abs(last.y-first.y);
  const along = (point: Point) => horizontal ? point.x-box.x : point.y-box.y;
  const across = (point: Point) => horizontal ? point.y-box.y : point.x-box.x;
  const span = horizontal ? box.width : box.height;
  const depth = horizontal ? box.height : box.width;
  const far = across(first) > depth/2;
  if (points.some(point => Math.abs(across(point)-(far ? depth : 0)) > 24)) return;
  const wall: WallOrientation = horizontal ? (far ? 'north' : 'south') : (far ? 'east' : 'west');
  const distance = (point: Point) => Math.max(0, Math.min(1, along(point)/span)) * (horizontal ? room.width : room.length);
  const start = distance(first), end = distance(last);
  const width = Math.abs(end-start);
  if (width < .35) return;
  return { wall, offsetFromCorner: Math.min(start,end), width };
}

export function openingEnds(opening: Omit<RoomOpening,'id'|'type'>, box: Outline, room: {width:number; length:number}) {
  const horizontal = opening.wall === 'north' || opening.wall === 'south';
  const scale = horizontal ? box.width/room.width : box.height/room.length;
  const x1 = box.x + (horizontal ? opening.offsetFromCorner*scale : opening.wall === 'east' ? box.width : 0);
  const y1 = box.y + (horizontal ? opening.wall === 'north' ? box.height : 0 : opening.offsetFromCorner*scale);
  return {x1,y1,x2:x1+(horizontal ? opening.width*scale : 0),y2:y1+(horizontal ? 0 : opening.width*scale)};
}
