export type AttendantWorkspace = {
  linked: boolean;
  message?: string;
  employee?: {
    id: string;
    full_name: string;
    employee_number: string;
    organisation_id: string;
  };
  station?: {
    id: string;
    name: string;
    station_code: string;
    organisation_id: string;
  } | null;
  stations?: Array<{
    id: string;
    name: string;
    station_code: string;
    is_primary: boolean;
  }>;
  open_shift?: {
    id: string;
    shift_number: string;
    status: string;
    opening_m_pesa_balance: string;
    opening_cash_balance: string | null;
    closing_m_pesa_balance?: string | null;
    closing_cash_count?: string | null;
    start_time: string;
  } | null;
  machines?: Array<{ id: string; name: string; machine_number: string }>;
  nozzles?: Array<{
    id: string;
    machine_id: string;
    nozzle_number: number;
    fuel_product_id: string | null;
    last_closing_reading?: string | number | null;
  }>;
  machine_assignments?: Array<{ id: string; machine_id: string }>;
  nozzle_assignments?: Array<{
    id: string;
    nozzle_id: string;
    opening_reading: string;
    closing_reading: string | null;
    status: string;
  }>;
  credit_customers?: Array<{ id: string; name: string; customer_number: string; vehicles?: string[] }>;
  fuel_products?: Array<{ id: string; label: string; selling_price?: string | null }>;
  till_movements?: Array<{ id: string; kind: string; amount: string; note: string | null }>;
  credit_sales?: Array<{
    id: string;
    amount: string;
    litres: string;
    customer_label: string | null;
    customer_id: string | null;
    fuel_product_id: string | null;
    vehicle_registration?: string | null;
  }>;
};

export function parseWorkspace(raw: unknown): AttendantWorkspace {
  if (!raw || typeof raw !== "object") {
    return { linked: false, message: "Invalid workspace response" };
  }
  return raw as AttendantWorkspace;
}