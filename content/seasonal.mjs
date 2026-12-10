export const newYearSeason = {
  startsAt: '2026-12-10T00:00:00+03:00',
  endsAt: '2027-01-15T00:00:00+03:00',
};

export function inNewYearSeason(now = Date.now()) {
  return Date.parse(newYearSeason.startsAt) <= now && now < Date.parse(newYearSeason.endsAt);
}

export function isNewYearRoute(url) {
  const path = url.pathname.toLowerCase();
  return /^\/sections\/new_year(\.html)?\/?$/.test(path) ||
    (/^\/catalog(\.html)?\/?$/.test(path) && url.searchParams.getAll('category').includes('new_year'));
}
