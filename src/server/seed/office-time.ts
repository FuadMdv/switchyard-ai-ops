/** Ohio is five hours behind UTC all through December. "12-10 09:15" is December 10, 9:15 AM. */
export const officeTime = (text: string) => new Date(`2026-${text.replace(" ", "T")}:00-05:00`).toISOString();
