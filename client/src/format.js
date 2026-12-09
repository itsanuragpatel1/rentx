/**
 * Format numeric amounts in Indian Rupees (₹).
 */
export const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;
