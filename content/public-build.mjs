import {isDeepStrictEqual} from 'node:util';
import {assignSlugs} from './slugs.mjs';

// Every public page, card, story and playlist is built from published items.
// Resolve slugs against all items so draft slug reservations remain accounted for.
export function publicBuildChanged(previous, updated) {
  const visible = content => assignSlugs(content.items)
    .filter(item => item.status === 'published')
    .map(({updatedAt, ...item}) => item);
  return !isDeepStrictEqual(visible(previous), visible(updated));
}
