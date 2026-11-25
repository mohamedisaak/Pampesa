export type OperationsReport = {
  date_from: string;
  date_to: string;
  station_id: string | null;
  sales: {
    locked_shifts: number;
    total_litres: string;
    total_fuel_sales: string;
    mpesa_fuel: string;
    credit_sales: string;
    cash_variance_total: string;
  };
  outcomes: {
    balanced: number;
    shortage: number;
    surplus: number;
    incomplete: number;
  };
  by_station: Array<{
    station_id: string;
    station_name: string;
    station_code: string;
    locked_shifts: number;
    total_litres: string;
    total_fuel_sales: string;
    cash_variance_total: string;
  }>;
  expenses_by_category: Array<{
    category_id: string | null;
    category_name: string;
    pending_amount: string;
    approved_amount: string;
    paid_amount: string;
  }>;
  credit: {
    receivables_total: string;
    top_balances: Array<{
      customer_id: string;
      customer_number: string;
      name: string;
      balance: string;
    }>;
  };
  inventory: { delivery_litres: string };
  cash_variances: Array<{
    shift_id: string;
    shift_number: string;
    station_name: string;
    shift_date: string;
    outcome: string;
    cash_variance: string;
    total_fuel_sales: string;
  }>;
};

export type PricedFuelProduct = { sellPrice: number | null; buyPrice: number | null };

export type StatementCustomer = {
  id: string;
  customer_number: string;
  name: string;
  phone: string | null;
  payment_terms: string | null;
  credit_status: string;
  balance: number;
};

export type LedgerRow = {
  id: string;
  entry_type: string;
  amount: string;
  created_at: string;
};

export type CustomerStatementData = {
  customerName: string;
  customerNumber: string;
  creditStatus: string;
  creditLimit: string;
  balance: string;
  paymentTerms: string | null;
  phone: string | null;
  stationName: string;
  stationCode: string;
  orgName: string;
  statementDate: string;
  ledger: LedgerRow[];
};