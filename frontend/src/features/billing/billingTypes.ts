// Format currency as Indian Rupee (INR)
export function money(paise: number | undefined | null): string {
  if (paise === undefined || paise === null || isNaN(paise)) return "Rs. 0.00";
  const inRupees = (paise / 100).toFixed(2);
  const parts = inRupees.split(".");
  const intPart = parts[0];
  const decPart = parts[1];
  const lastThree = intPart.substring(intPart.length - 3);
  const otherNumbers = intPart.substring(0, intPart.length - 3);
  const formatted =
    otherNumbers !== ""
      ? otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + lastThree
      : lastThree;
  return `Rs. ${formatted}.${decPart}`;
}

export function rupees(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return "0.00";
  return amount.toFixed(2);
}

// Line Item Interfaces
export interface LineItem {
  id: string;
  code: string;
  description: string;
  sac?: string;
  quantity: number;
  unit_price: number;
  discount_percent: number;
  discount_amount: number;
  total_amount: number;
  batch_id?: string;
  item_id?: string;
}

export interface PaymentRow {
  id: string;
  date: string;
  reference: string;
  mode: string;
  amount: number;
}

// =====================================================================
