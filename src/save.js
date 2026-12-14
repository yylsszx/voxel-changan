/**
 * save.js —— localStorage 存档
 * 编辑覆写（Map<chunkKey, Map<idx,id>>）、玩家、时刻、图志、设置
 */

const KEY = 'voxel-changan-v1';

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}

export function writeSave(state) {
  try {
    const edits = {};
    for (const [k, m] of state.edits) {
      const arr = [];
      for (const [i, id] of m) arr.push(i, id);
      edits[k] = arr;
    }
    const obj = {
      pos: state.pos, yaw: state.yaw, pitch: state.pitch, time: state.time,
      visited: [...state.visited], hotbar: state.hotbar, settings: state.settings,
      edits,
    };
    localStorage.setItem(KEY, JSON.stringify(obj));
    return true;
  } catch (e) {
    console.warn('存档失败（可能超出容量）', e);
    return false;
  }
}

export function readEdits(data) {
  const map = new Map();
  if (!data) return map;
  for (const k of Object.keys(data.edits || {})) {
    const arr = data.edits[k];
    const m = new Map();
    for (let i = 0; i < arr.length; i += 2) m.set(arr[i], arr[i + 1]);
    map.set(k, m);
  }
  return map;
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* 忽略 */ }
}
