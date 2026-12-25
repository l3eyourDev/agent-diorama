// The ready maps. Each one is made for the number of people in this OpenBot, so nobody has to arrange desks first.
import { t } from './i18n.js';
const CARPET = [0x51667d, 0x5b7fa6, 0x66826f, 0xb98468, 0x5a6980, 0x8d80a6], CLOTH = [0x39424e, 0x4b6d8c, 0x4a6b5d, 0x7a4f42, 0xb5654a, 0x8d80a6];
const FLOOR = [{ mat: 'wood_floor', color: 0xa87a50 }, { mat: 'laminate_floor_02', color: 0xc9a578 }, { mat: 'herringbone_parquet', color: 0xb98a5c }], WALL = [0xf3efe7, 0xe9eef0, 0xeef0e6, 0xf5ebe0, 0xeceaf2, 0xf1f1ee];
class Room {                                         // collects the pieces of one floor
  constructor(id, o) { this.f = { id, name: '', wall: { mat: 'white_plaster_02', color: 0xf3efe7 }, ground: { mat: 'wood_floor', color: 0xa87a50 }, cloth: 0x39424e, rooms: [], items: [], ...o }; this.n = 0; }
  a(t, x, z, r = 0, o = {}) { this.f.items.push({ id: 'i' + ++this.n, t, x, z, r, ...o }); return this; }
  room(name, x, z, w, d, mat, color = 0xffffff) { this.f.rooms.push({ id: 'r' + (this.f.rooms.length + 1), name, x, z, w, d, mat, color }); return this; }
  desks(x, z, n, cols, c = 0) { for (let k = 0; k < n; k++) { const i = Math.floor(k / 2), px = x + (i - (Math.min(cols, Math.ceil(n / 2)) - 1) / 2) * 1.56; k % 2 ? this.a('desk', px, z - 0.4, 180, { c }) : this.a('desk', px, z + 0.4, 0, { c }); } return this; }
}
const even = (n) => n + (n % 2);
function towerFloor(id, k, n) {
  const R = new Room(id, { ground: FLOOR[k % 3], wall: { mat: 'white_plaster_02', color: WALL[k % 6] }, cloth: CLOTH[k % 6] }), wood = [0, 2, 1][k % 3], soft = k % 6, seats = even(Math.max(4, Math.min(18, n - 1))), A = Math.min(6, seats), B = Math.min(6, seats - A), C = seats - A - B;
  R.room(t('r.meet'), 7.15, -4.45, 5.3, 4.7, 'dirty_carpet', CARPET[k % 6]).room(t('r.pantry'), 7.45, 4.5, 4.7, 4.6, 'large_grey_tiles', 0xe8e6e0);
  R.a('desk-lead', -0.8, 1.3, 0, { c: k % 2 }).a('rug', -0.8, 1.6, 0, { w: 3.6, d: 2.6, c: soft }).desks(-6.2, -3.6, A, 3, wood);
  if (B) R.desks(-0.8, -3.6, B, 3, wood); else R.a('table-high', -0.8, -3.7, 0, { c: 1 }).a('rug-round', -0.8, -3.7, 0, { w: 3, d: 3, c: (soft + 1) % 6 }).a('plant-tree', 1.6, -5.6).a('lamp-hang', -0.8, -3.7);
  if (C) R.desks(-6.2, 0.9, C, 3, wood); else R.a('board', -8.6, 0.6, 60).a('spot-show', -7.2, 0.4, 100).a('divider', -4.6, 0.4, 90, { w: 2.4, c: k % 6 }).a('plant-leaf', -4.6, -1.2);
  R.a('table-meet', 7.2, -4.6, 0, { c: k % 3 }).a('door', 5.15, -2.1, 0, { w: 1.3 }).a('glass', 7.82, -2.1, 0, { w: 3.95 }).a('glass', 4.5, -4.45, 90, { w: 4.7 }).a('screen', 9.72, -4.6, -90).a('lamp-hang', 7.2, -4.6).a('plant-leaf', 9.35, -6.3).a('frame-1', 5.1, -6.76);
  R.a('bookcase', -5.6, -6.6, 0, { c: wood }).a('bookcase', -4.4, -6.6, 0, { c: wood }).a('files', 0, -6.55, 0, { c: k % 4 }).a('plant-desk', 0.7, -6.55).a('trophy', -0.4, -6.55).a('frame-2', 0, -6.76, 0, { y: 1.5 }).a('plant-tree', -9.4, -6.3).a('clock', -9.2, -6.76);
  if (k % 3 === 0) R.a('rug', -6.6, 4.8, 0, { w: 4.2, d: 2.6, c: (soft + 2) % 6 }).a('sofa', -6.6, 6.15, 180).a('table-coffee', -6.6, 4.8).a('armchair', -8.8, 4.7, 90).a('lounge', -4.4, 4.7, -90).a('lamp-floor', -8.9, 6.3).a('tea', -6.6, 4.8);
  else if (k % 3 === 1) R.a('rug', -7.2, 4.9, 0, { w: 4, d: 3, c: (soft + 2) % 6 }).a('sofa', -9.05, 4.9, 90).a('table-coffee', -7.3, 4.9, 90).a('armchair', -5.4, 4.1, -90).a('armchair', -5.4, 5.7, -90).a('plant-leaf', -9.3, 6.4).a('encyclopedia', -7.3, 4.9, 20);
  else R.a('rug-round', -6.8, 4.9, 0, { w: 3.8, d: 3.8, c: (soft + 2) % 6 }).a('lounge', -8.3, 4.6, 80).a('lounge', -5.3, 4.6, -80).a('table-side', -6.8, 4.5).a('bench', -6.8, 6.3, 180).a('lamp-floor', -8.9, 6.2).a('mugs', -6.8, 4.5);
  R.a('kitchen', 9.42, 4.2, -90, { c: k % 5 }).a('fridge', 9.4, 6.1, -90).a('water', 9.55, 2.4, -90).a('table-high', 6.3, 4.4, 0, { c: 0 }).a('lamp-hang', 6.3, 4.4).a('mugs', 6.3, 4.4).a('trash', 9.4, 6.65);
  return R.a('plant-tree', 2.6, 6.2).a('hedge', -2.8, 6.45, 0, { w: 1.6 }).a('spot-phone', 3.4, 5.4, 200).a('spot-look', 3.3, -0.9, 220).a('spot-talk', 2.9, 2.8, 20).a('spot-drink', 7.4, 6, 200).f;
}
function openFloor(id, n) {
  const R = new Room(id, { cloth: CLOTH[1], wall: { mat: 'white_plaster_02', color: 0xf4f1ea } }), seats = even(Math.max(12, Math.min(32, n - 1))), at = [[-9.2, -4.5], [-1.4, -4.5], [-9.2, 1.1], [-1.4, 1.1]], q = Math.ceil(seats / 8); let left = seats;
  at.forEach(([x, z], k) => { const m = k < q ? even(Math.min(8, Math.ceil(left / (q - k)))) : 0; left -= m; if (m > 0) R.a('rug', x, z, 0, { w: 7, d: 3.6, c: [1, 2, 5, 3][k] }).desks(x, z, m, 4, k % 2 ? 2 : 0); });
  if (q < 4) R.a('table-long', -1.4, 1.1, 0, { c: 0 }).a('lamp-hang', -2.2, 1.1).a('lamp-hang', -0.6, 1.1); if (q < 3) R.a('bookcase', -11, 0.6, 90).a('bookcase', -11, 1.8, 90).a('armchair', -9, 0.4, -90).a('armchair', -9, 2, -90).a('table-side', -9.1, 1.2);
  R.room(t('r.meet'), 10.35, -6.3, 6.9, 5, 'dirty_carpet', CARPET[1]).room(t('r.lead'), 11.2, -1.55, 5.2, 4.2, 'herringbone_parquet').room(t('r.kitchen'), 10.4, 5.8, 6.8, 6, 'large_grey_tiles', 0xe8e6e0).room(t('r.lounge'), -9.6, 6.5, 8, 4.4, 'laminate_floor_02');
  R.a('table-long', 10.5, -6.5, 0, { c: 1 }).a('glass', 6.95, -7.3, 90, { w: 3 }).a('door', 6.95, -5.15, 90, { w: 1.2 }).a('glass', 6.95, -4.18, 90, { w: 0.74 }).a('partition', 10.35, -3.8, 0, { w: 6.9, c: 1 }).a('screen', 13.72, -6.4, -90).a('lamp-hang', 9.8, -6.5).a('lamp-hang', 11.2, -6.5).a('plant-leaf', 13.3, -8.3).a('shelf-wall', 8.4, -8.76);
  R.a('desk-lead', 11.3, -1.9, 0, { c: 1 }).a('glass', 8.6, -2.5, 90, { w: 2.5 }).a('door', 8.6, -0.6, 90, { w: 1.2 }).a('glass', 11.2, 0.55, 0, { w: 5.2 }).a('bookcase', 13.6, -1.6, -90, { c: 1 }).a('plant-tree', 9.2, -3.2).a('frame-3', 11.3, -3.7);
  R.a('kitchen', 13.42, 4.4, -90, { c: 0 }).a('fridge', 13.4, 6.2, -90).a('water', 13.55, 7.2, -90).a('table-dine', 10.2, 6.7, 0, { c: 0 }).a('table-high', 9.6, 3.6, 0, { c: 0 }).a('lamp-hang', 10.2, 6.7).a('lamp-hang', 9.6, 3.6).a('hedge', 6.9, 6.4, 90, { w: 3.6 }).a('spot-drink', 11.6, 3.4, 230).a('mugs', 10.2, 6.7);
  R.a('rug', -9.6, 6.6, 0, { w: 5, d: 2.8, c: 0 }).a('sofa', -9.6, 8.05, 180).a('table-coffee', -9.6, 6.6).a('armchair', -12, 6.5, 90).a('lounge', -7.2, 6.4, -90).a('lamp-floor', -12.6, 8.1).a('pillows', -9.6, 8.05, 180).a('encyclopedia', -9.6, 6.6);
  R.a('files', -8.4, -8.55, 0, { c: 1 }).a('bookcase', -2.8, -8.6).a('plant-tree', -13.3, -8.2).a('frame-1', 2.8, -8.76).a('lockers', 2.8, -8.55, 0, { c: 3 }).a('clock', -2.8, -8.76, 0, { y: 2.3 }).a('board', 4.8, 0.6, -90).a('spot-show', 3.7, 1.6, -60).a('column', 5.6, -3.6).a('column', -5.3, -1.7).a('column', 5.6, 3.4).a('column', -5.3, 3.6);
  return R.a('plant-tree', 2.6, 8.2).a('plant-tree', -2.6, 8.2).a('bench', 4.6, 8.2, 180).a('spot-talk', 1.8, 5.2, 15).a('spot-phone', -3.4, 5.6, 150).a('spot-look', 5.2, 5.6, 200).f;
}
function cafeFloor(id) {
  const R = new Room(id, { cloth: 0x7a4f42, ground: { mat: 'herringbone_parquet', color: 0xb98a5c }, wall: { mat: 'beige_wall_001', color: 0xf3e6d2 } });
  R.room(t('r.bar'), -2.7, -4, 9.6, 2.5, 'large_grey_tiles', 0xdfe3dd).room(t('r.sofa'), 4.7, 3.4, 5.8, 3.8, 'laminate_floor_02');
  R.a('bar', -3.6, -3.1, 0, { w: 4.6, c: 1 }).a('espresso', -4.7, -3.1).a('mugs', -3.7, -3.1).a('plant-desk', -1.6, -3.1).a('bakery', -0.4, -3.15, 0, { c: 1 }).a('menu', -2.67, -5.26).a('cabinet', -2.67, -5).a('fridge', -7.4, -4.9).a('spot-show', -3.4, -4.05, 0).a('spot-look', -5.2, -4.05, 10);
  for (const x of [-4.8, -3.6, -2.4, -0.4]) R.a('lamp-hang', x, -3.1, 0, { c: 1 });
  R.a('table-work', -6.4, 4.3, 180).a('table-work', -4.4, 4.3, 180).a('table-work', -2.4, 4.3, 180).a('desk-shared', 4.4, -2.6, 0, { c: 0 }).a('rug', 4.4, -2.6, 0, { w: 4.4, d: 3.6, c: 5 }).a('table-work', 6.9, 0.3, 90).a('table-work', -7, 0.2, -90);
  for (const [x, z, r] of [[-4.6, -0.2, 90], [-2, 0.3, 20], [-4.4, 2, 70], [-1.6, 2.3, 0], [0.9, 0.2, 60]]) R.a('table-cafe', x, z, r, { c: 1 }).a('lamp-hang', x, z, 0, { c: 1 });
  R.a('sofa', 4.7, 4.7, 180).a('table-coffee', 4.7, 3.3).a('armchair', 2.6, 3.2, 90).a('lounge', 6.8, 3.1, -90).a('tea', 4.7, 3.3).a('pillows', 4.7, 4.7, 180).a('lamp-floor', 7.3, 4.9);
  R.a('bookcase', 2.7, -5.1, 0, { c: 1 }).a('frame-2', 7.2, -5.26).a('plant-tree', 7.3, -4.7).a('hedge', 1.6, 4.9, 0, { w: 1.2, c: 1 }).a('plant-leaf', -7.4, -2.4).a('plant-tree', -7.4, 2.6);
  return R.a('spot-talk', 0.9, -1.6, 0).a('spot-drink', 1.4, 2.4, 200).a('spot-phone', 2.6, 0.4, 230).f;
}
function studioFloor(id) {
  const R = new Room(id, { cloth: 0x4a6b5d, ground: { mat: 'laminate_floor_02', color: 0xc9a578 }, wall: { mat: 'white_plaster_02', color: 0xf2efe8 } });
  R.room(t('r.bed'), 4, -2.7, 2.7, 3.3, 'wool_boucle', 0xd9d2c4).room(t('r.kitchen'), 3.9, 2.5, 3, 3.7, 'large_grey_tiles', 0xe8e6e0);
  R.a('desk-lead', -3.6, -3.3, 0, { c: 1 }).a('desk-home', -1.3, -3.4, 0, { c: 0 }).a('desk-home', -4.9, -0.6, 90, { c: 0 }).a('desk-stand', -4.85, 1.3, 90).a('rug', -2.8, -2.8, 0, { w: 4.4, d: 2, c: 2 });
  R.a('bed', 4.2, -3.2).a('divider', 2.55, -2.9, 90, { w: 2.8, c: 3 }).a('table-side', 3.05, -4.1).a('lamp-desk', 3.05, -4.1).a('bookcase', 0.6, -4.1, 0, { c: 0 }).a('frame-1', -0.1, -4.26, 0, { y: 2.3 });
  R.a('kitchen', 4.92, 1.9, -90, { c: 3 }).a('fridge', 4.9, 3.7, -90).a('table-dine', 2, 1.4, 90, { c: 0 }).a('lamp-hang', 2, 1.4, 0, { c: 3 }).a('mugs', 2, 1.4);
  R.a('rug', -2.6, 2.5, 0, { w: 3.4, d: 2.2, c: 1 }).a('sofa', -2.6, 3.75, 180).a('table-coffee', -2.6, 2.5).a('tv', -2.6, 0.5, 0, { c: 0 }).a('pillows', -2.6, 3.75, 180).a('lounge', -0.3, 2.9, -110).a('lamp-floor', -4.9, 3.9).a('encyclopedia', -2.6, 2.5);
  return R.a('plant-tree', -5, -4).a('plant-leaf', 1.6, 4).a('spot-look', 0.7, -0.6, 200).a('spot-phone', 0.6, -2.6, 20).f;
}
// every AI work station on one floor, a zone per kind of work, and desks for the people in front
const AI_ROWS = [
  ['r.aiIt', 0x5a6980, ['server-rack', 'net-cabinet', 'monitor-wall', 'dev-station', 'test-bench', 'security-console', 'data-vault', 'repair-bench', 'printer']],
  ['r.aiPlan', 0x66826f, ['writer-desk', 'story-board', 'kanban', 'plan-calendar', 'chart-screen', 'research-desk', 'recorder', 'translate-booth', 'wardrobe']],
  ['r.aiMedia', 0x8d80a6, ['edit-suite', 'clip-station', 'camera-set', 'green-screen', 'light-kit', 'podcast-desk', 'render-box', 'draw-tablet', 'mood-board']],
  ['r.aiServe', 0xb98468, ['helpdesk', 'post-station', 'mail-slots', 'account-desk', 'hr-desk', 'mock-wall', 'printer-3d', 'microwave', 'treadmill']],
];
function aiFloor(id, n) {
  const R = new Room(id, { cloth: CLOTH[1], wall: { mat: 'white_plaster_02', color: 0xf1f1ee }, ground: { mat: 'laminate_floor_02', color: 0xc9a578 } });
  AI_ROWS.forEach(([name, col, l], k) => { const z = -8.5 + k * 3.7; R.room(t(name), 0, z + 0.35, 31.4, 3.3, 'dirty_carpet', col); l.forEach((ty, i) => R.a(ty, -13.6 + i * 3.4, z)); });
  const seats = even(Math.max(4, Math.min(20, n - 1))); R.desks(-2, 7.6, seats, 10, 0).a('desk-lead', 11, 7.3, 0, { c: 1 });
  return R.a('plant-tree', -15.2, 9).a('plant-tree', 15.2, 9).a('water', -13.6, 9.3, 180).a('spot-drink', -13.6, 8.3, 0).a('spot-talk', 8, 8.4, 0).a('spot-look', -10.5, 7.4, 90).f;
}
const wall = (mat, color) => ({ mat, color });
export const BASES = {
  tower: { n: ['ตึกออฟฟิศ', 'Office tower'], d: ['หลายชั้น ชั้นละทีม มีลิฟต์', 'One floor per team, with a lift'], make: (n) => ({ scene: 'park', shell: { w: 20, d: 14, style: 'office', wall: wall('white_plaster_02', 0xe4e0d8), trim: 0x9a7350, sign: '', roof: 'garden' }, floors: n.map((m, k) => towerFloor('f' + (k + 1), k, m)) }), floors: (s) => Math.max(2, Math.min(8, s)) },
  open: { n: ['ออฟฟิศเปิดโล่งชั้นเดียว', 'One-floor open office'], d: ['ทุกคนอยู่ห้องใหญ่ห้องเดียว ผนังอิฐ', 'Everybody in one big room, brick walls'], make: (n) => ({ scene: 'lawn', shell: { w: 28, d: 18, style: 'brick', wall: wall('red_brick_03', 0xa86a52), trim: 0x3a3f45, sign: '', roof: 'none' }, floors: [openFloor('f1', n[0])] }) },
  cafe: { n: ['คาเฟ่', 'Cafe'], d: ['นั่งทำงานในร้านกาแฟ', 'Work from a coffee shop'], make: () => ({ scene: 'lawn', shell: { w: 16, d: 11, style: 'cafe', wall: wall('oak_veneer_01', 0x6d5140), trim: 0x2f4a43, sign: '', roof: 'none' }, floors: [cafeFloor('f1')] }) },
  aioffice: { n: ['ออฟฟิศ AI', 'AI office'], d: ['ของใช้งาน AI ครบ 32 ชิ้น แยกตามประเภทงาน', 'All 32 AI work stations, one zone per kind of work'], make: (n) => ({ scene: 'lawn', shell: { w: 32, d: 20, style: 'office', wall: wall('white_plaster_02', 0xe4e0d8), trim: 0x3a3f45, sign: '', roof: 'none' }, floors: [aiFloor('f1', n[0])] }) },
  studio: { n: ['โฮมสตูดิโอ', 'Home studio'], d: ['ห้องเล็กแบบบ้าน เหมาะกับไม่กี่คน', 'A small home, good for a few agents'], make: () => ({ scene: 'lawn', shell: { w: 11, d: 9, style: 'home', wall: wall('weathered_plank_siding', 0xcfd6d8), trim: 0xf4f2ec, sign: '', roof: 'none' }, floors: [studioFloor('f1')] }) },
};
