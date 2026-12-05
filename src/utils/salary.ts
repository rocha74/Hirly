export const parseSalaryRange = (input: unknown): { min: number; max: number } | null => {
  if (typeof input !== 'string' || /combinar|informad|aux[ií]lio$/i.test(input.trim())) return null;
  const matches = input.match(/\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d{3,}(?:[,.]\d{2})?/g);
  if (!matches) return null;
  const values = matches
    .map((value) =>
      Number(
        value.includes(',')
          ? value.replace(/\./g, '').replace(',', '.')
          : value.replace(/\.(?=\d{3}(?:\D|$))/g, ''),
      ),
    )
    .filter((value) => value > 0 && value < 1000000);
  return values.length ? { min: Math.min(...values), max: Math.max(...values) } : null;
};
export const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
