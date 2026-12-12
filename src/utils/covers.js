import catalog from '../assets/covers/catalog.json';

// Local SVG illustrations bundled by Vite; only the cover ID is stored in the database.
const urls = import.meta.glob('../assets/covers/cover-*.svg', { eager: true, query: '?url', import: 'default' });

export const COVERS = catalog.map(({ id, name, category }) => ({
  id,
  name,
  category,
  src: urls[`../assets/covers/${id}.svg`],
}));

const byId = new Map(COVERS.map((cover) => [cover.id, cover]));

export function getCover(id) {
  return byId.get(id) ?? null;
}
