// Historical ages. `tier` drives unlock order ("include earlier ages" uses it).
export const AGES = [
  { id: 'prehistoric', name: 'Prehistoric Age', short: 'PREHISTORIC', tier: 0, years: '50,000 – 3,000 BC' },
  { id: 'ancient', name: 'Ancient Age', short: 'ANCIENT', tier: 1, years: '3,000 – 500 BC' },
  { id: 'classical', name: 'Classical Age', short: 'CLASSICAL', tier: 2, years: '500 BC – 500 AD' },
  { id: 'medieval', name: 'Medieval Age', short: 'MEDIEVAL', tier: 3, years: '500 – 1450' },
  { id: 'renaissance', name: 'Renaissance Age', short: 'RENAISSANCE', tier: 4, years: '1450 – 1700' },
  { id: 'industrial', name: 'Industrial Age', short: 'INDUSTRIAL', tier: 5, years: '1700 – 1910' },
  { id: 'ww1', name: 'World War I', short: 'WORLD WAR I', tier: 6, years: '1914 – 1918' },
  { id: 'ww2', name: 'World War II', short: 'WORLD WAR II', tier: 7, years: '1939 – 1945' },
  { id: 'modern', name: 'Modern Age', short: 'MODERN', tier: 8, years: '1980 – present' },
  { id: 'future', name: 'Futuristic Age', short: 'FUTURISTIC', tier: 9, years: '2100+' },
];

export const AGE_BY_ID = Object.fromEntries(AGES.map(a => [a.id, a]));

// Legacy v1 scenarios stored the age by display name.
export function ageIdFromAny(v) {
  if (AGE_BY_ID[v]) return v;
  const hit = AGES.find(a => a.name === v || a.short === String(v).toUpperCase());
  return hit ? hit.id : 'medieval';
}
