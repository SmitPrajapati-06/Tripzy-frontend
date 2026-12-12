import catalog from '../assets/avatars/catalog.json';

// Local SVG assets bundled by Vite; only the ID is stored in the database.
const urls = import.meta.glob('../assets/avatars/avatar-*.svg', { eager: true, query: '?url', import: 'default' });

export const AVATARS = catalog.map(({ id, name }) => ({
  id,
  name,
  src: urls[`../assets/avatars/${id}.svg`],
}));

const byId = new Map(AVATARS.map((avatar) => [avatar.id, avatar]));

export function getAvatar(id) {
  return id ? byId.get(id) ?? null : null;
}
