/** Cuts `squares` into whole parts that keep the proportions of `amounts` and always add up. */
export function shareOut(amounts: number[], squares: number) {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const exact = amounts.map((amount) => (total ? (amount / total) * squares : 0));
  const parts = exact.map(Math.floor);
  const left = Math.round(total ? squares : 0) - parts.reduce((sum, part) => sum + part, 0);
  exact
    .map((value, index) => ({ index, rest: value - parts[index] }))
    .sort((a, b) => b.rest - a.rest)
    .slice(0, left)
    .forEach(({ index }) => parts[index]++);
  return parts;
}
