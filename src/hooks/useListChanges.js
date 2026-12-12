import { useEffect, useState } from 'react';

// What each list showed last. Outside React, so leaving to add something and coming back counts.
const memory = new Map();
const NONE = {};

/**
 * Which rows are new, or changed, since the reader last saw this list: { id: 'new' | 'changed' }.
 * The first look at a list has none. "New" means created after everything seen so far, so paging
 * or filtering to older rows never looks like news.
 */
export function useListChanges(scope, items) {
  const [marks, setMarks] = useState(NONE);
  useEffect(() => {
    if (!items.length) return;
    const seen = memory.get(scope);
    const next = { versions: new Map(seen?.versions), newest: seen?.newest ?? '' };
    const found = {};
    items.forEach(({ id, version, created_at: at = '' }) => {
      if (seen?.versions.has(id)) {
        if (seen.versions.get(id) !== version) found[id] = 'changed';
      } else if (seen && at > seen.newest) found[id] = 'new';
      next.versions.set(id, version);
      if (at > next.newest) next.newest = at;
    });
    memory.set(scope, next);
    if (Object.keys(found).length) setMarks(found);
  }, [scope, items]);
  return marks;
}

export const forgetLists = () => memory.clear();
