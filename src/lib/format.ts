const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export const formatCents = (cents: number) => money.format(cents / 100);

/** $12,200 instead of $12,200.00, for amounts on the screen. */
export const formatDollars = (cents: number) => formatCents(cents).replace(/\.00$/, "");
