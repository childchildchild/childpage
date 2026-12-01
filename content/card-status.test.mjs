import assert from 'node:assert/strict';
import test from 'node:test';
import { assignAutomaticNewBadges } from './card-status.mjs';

test('marks only the five latest published non-story items as new', () => {
  const published = Array.from({ length: 7 }, (_, index) => ({
    id: `published-${index}`,
    type: 'article',
    status: 'published',
    publishedAt: `2026-11-${String(30 - index).padStart(2, '0')}T00:00:00Z`,
    cardStatus: index === 0 || index === 5 ? 'interesting' : index === 6 ? 'new' : '',
  }));
  const items = [
    { id: 'draft', type: 'article', status: 'draft', publishedAt: '2026-12-01T00:00:00Z', cardStatus: 'new' },
    { id: 'story', type: 'story', status: 'published', publishedAt: '2026-12-01T00:00:00Z', cardStatus: 'new' },
    ...published,
  ];

  const result = assignAutomaticNewBadges(items);

  assert.deepEqual(
    result.filter(item => item.cardStatus === 'new').map(item => item.id),
    ['published-0', 'published-1', 'published-2', 'published-3', 'published-4'],
  );
  assert.equal(result.find(item => item.id === 'published-0').cardStatus, 'new');
  assert.equal(result.find(item => item.id === 'published-5').cardStatus, 'interesting');
  assert.equal(result.find(item => item.id === 'published-6').cardStatus, '');
  assert.equal(result.find(item => item.id === 'draft').cardStatus, '');
  assert.equal(result.find(item => item.id === 'story').cardStatus, '');
});
