import categoriesData from '@/data/categories.json';

type CatalogCategory = {
  id?: string;
  words?: unknown[];
  practiceGroups?: { words?: unknown[] }[];
};

// 発音レッスンを除いた収録語。ヘルプと About はこの数を出す。
export const CATALOG_WORD_COUNT = ((categoriesData as CatalogCategory[]) ?? []).reduce((total, category) => {
  if (!category || category.id === 'pronunciation') return total;
  const words = Array.isArray(category.words) ? category.words.length : 0;
  const grouped = (category.practiceGroups ?? []).reduce(
    (sum, group) => sum + (Array.isArray(group?.words) ? group.words.length : 0),
    0,
  );
  return total + words + grouped;
}, 0);
