export function filterDictionary(items, category, query) {
  const normalizedQuery = query.toLowerCase();
  return items.filter((item) => {
    const categoryMatch = category === "All" || item.category === category;
    const searchable = `${item.name} ${item.meaning} ${item.usage} ${item.keywords.join(" ")}`.toLowerCase();
    return categoryMatch && searchable.includes(normalizedQuery);
  });
}
