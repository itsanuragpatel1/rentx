/**
 * Flat logistics fee (in INR) for Pickup & Drop delivery; Direct Pickup is ₹0.
 */
export const DELIVERY_FEE_INR = 149;

/**
 * Format numeric amounts in Indian Rupees (₹).
 */
export const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;
