/**
 * Which events this person has celebrated on this device, so none is celebrated twice:
 * not after a refresh, not in a second tab, not when a trip is reopened and completed again.
 * Holds ids only, newest last.
 */
const KEY = 'tripzy.celebrated';
const MAX = 200;

export function createCelebrationLog() {
  const here = new Set(); // where storage is blocked (private windows), this tab still remembers
  const stored = () => {
    try {
      const list = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  };
  return {
    /** True the first time, false ever after. */
    claim(id) {
      const list = stored();
      if (here.has(id) || list.includes(id)) return false;
      here.add(id);
      try {
        localStorage.setItem(KEY, JSON.stringify([...list, id].slice(-MAX)));
      } catch {
        // remembered in this tab only
      }
      return true;
    },
  };
}
