const dailyKey = giftId => `hangru.daily.${giftId || 'x'}`;

function dateKey(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function dailyPick(giftId, types, date = new Date()) {
  const key = dateKey(date);
  if (!types.length) return { key, index: -1, type: undefined };

  const seed = `${giftId || 'x'}|${key}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  }
  const index = (hash >>> 0) % types.length;
  return { key, index, type: types[index] };
}

export function dailyAdded(giftId, date = new Date()) {
  try {
    return localStorage.getItem(dailyKey(giftId)) === dateKey(date);
  } catch {
    return false;
  }
}

export function markDaily(giftId, date = new Date()) {
  try {
    localStorage.setItem(dailyKey(giftId), dateKey(date));
  } catch {
    // 저장이 막혀도 계속 진행한다.
  }
}

export function nextMidnight(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);
}

export function timeLeft(ms) {
  const minutes = Math.floor(ms / 60000);
  if (minutes >= 60) return `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
  return minutes >= 1 ? `${minutes}분` : '곧';
}
