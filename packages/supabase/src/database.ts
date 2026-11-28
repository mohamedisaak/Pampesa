export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Views: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          phone: string | null;
          email: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["profiles"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["profiles"]["Row"]>;
        Relationships: [];
      };
      organisations: {
        Row: {
          id: string;
          name: string;
          legal_name: string | null;
          registration_number: string | null;
          contact_phone: string | null;
          contact_email: string | null;
          address: string | null;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: [];
      };
      organisation_members: {
        Row: {
          id: string;
          organisation_id: string;
          user_id: string;
          status: string;
          joined_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: [
          {
            foreignKeyName: "organisation_members_organisation_id_fkey";
            columns: ["organisation_id"];
            isOneToOne: false;
            referencedRelation: "organisations";
            referencedColumns: ["id"];
          },
        ];
      };
      stations: {
        Row: {
          id: string;
          organisation_id: string;
          name: string;
          station_code: string;
          address: string | null;
          county: string | null;
          town: string | null;
          timezone: string;
          currency: string;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: [];
      };
      platform_profiles: {
        Row: {
          id: string;
          user_id: string;
          platform_role_id: string;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: [
          {
            foreignKeyName: "platform_profiles_platform_role_id_fkey";
            columns: ["platform_role_id"];
            isOneToOne: false;
            referencedRelation: "platform_roles";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_roles: {
        Row: { id: string; code: string; name: string; description: string | null; created_at: string };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: [];
      };
    };
    Functions: {
      create_organisation: {
        Args: {
          p_name: string;
          p_legal_name?: string | null;
          p_contact_email?: string | null;
          p_contact_phone?: string | null;
        };
        Returns: string;
      };
      create_organisation_invitation: {
        Args: {
          p_organisation_id: string;
          p_email: string;
          p_role_code?: string;
        };
        Returns: string;
      };
      accept_organisation_invitation: {
        Args: { p_token: string };
        Returns: string;
      };
      create_station: {
        Args: {
          p_organisation_id: string;
          p_name: string;
          p_station_code: string;
          p_address?: string | null;
          p_county?: string | null;
          p_town?: string | null;
        };
        Returns: string;
      };
      create_employee: {
        Args: {
          p_organisation_id: string;
          p_employee_number: string;
          p_full_name: string;
          p_phone?: string | null;
          p_email?: string | null;
          p_hire_date?: string | null;
        };
        Returns: string;
      };
      assign_employee_to_station: {
        Args: {
          p_organisation_id: string;
          p_station_id: string;
          p_employee_id: string;
          p_is_primary?: boolean;
        };
        Returns: string;
      };
      upsert_station_fuel_product: {
        Args: {
          p_organisation_id: string;
          p_station_id: string;
          p_fuel_product_id: string;
          p_selling_price: number;
          p_purchase_price?: number | null;
        };
        Returns: string;
      };
      create_tank: {
        Args: {
          p_organisation_id: string;
          p_station_id: string;
          p_tank_number: string;
          p_fuel_product_id: string;
          p_capacity_litres: number;
          p_opening_stock_litres: number;
        };
        Returns: string;
      };
      set_tank_opening_stock: {
        Args: {
          p_organisation_id: string;
          p_tank_id: string;
          p_opening_stock_litres: number;
        };
        Returns: void;
      };
      create_machine: {
        Args: {
          p_organisation_id: string;
          p_station_id: string;
          p_machine_number: string;
          p_name: string;
          p_nozzle_count: number;
        };
        Returns: string;
      };
      delete_machine: {
        Args: {
          p_organisation_id: string;
          p_station_id: string;
          p_machine_id: string;
        };
        Returns: void;
      };
      configure_nozzle: {
        Args: {
          p_organisation_id: string;
          p_nozzle_id: string;
          p_fuel_product_id: string;
          p_tank_id: string;
        };
        Returns: void;
      };
      open_attendant_shift: {
        Args: {
          p_organisation_id: string;
          p_station_id: string;
          p_employee_id: string;
          p_opening_m_pesa_balance: number;
          p_opening_cash_balance?: number | null;
          p_shift_type?: string;
        };
        Returns: string;
      };
      assign_shift_machine: {
        Args: {
          p_organisation_id: string;
          p_shift_id: string;
          p_machine_id: string;
        };
        Returns: string;
      };
      assign_shift_nozzle: {
        Args: {
          p_organisation_id: string;
          p_shift_id: string;
          p_nozzle_id: string;
          p_opening_reading: number;
        };
        Returns: string;
      };
      handover_shift_nozzle: {
        Args: {
          p_organisation_id: string;
          p_assignment_id: string;
          p_handover_reading: number;
          p_to_shift_id: string;
          p_to_opening_reading: number;
        };
        Returns: string;
      };
      record_assignment_closing: {
        Args: {
          p_organisation_id: string;
          p_assignment_id: string;
          p_closing_reading: number;
        };
        Returns: void;
      };
      record_meter_segments: {
        Args: {
          p_organisation_id: string;
          p_assignment_id: string;
          p_segments: Json;
        };
        Returns: void;
      };
      record_till_movement: {
        Args: {
          p_organisation_id: string;
          p_shift_id: string;
          p_kind: string;
          p_amount: number;
          p_direction?: string | null;
          p_note?: string | null;
          p_client_mutation_id?: string | null;
        };
        Returns: string;
      };
      delete_shift_till_movement: {
        Args: { p_organisation_id: string; p_movement_id: string };
        Returns: void;
      };
      record_shift_credit: {
        Args: {
          p_organisation_id: string;
          p_shift_id: string;
          p_amount: number;
          p_litres: number;
          p_customer_label?: string | null;
          p_client_mutation_id?: string | null;
        };
        Returns: string;
      };
      record_shift_other_payment: {
        Args: {
          p_organisation_id: string;
          p_shift_id: string;
          p_amount: number;
          p_method: string;
        };
        Returns: string;
      };
      set_shift_closing_balances: {
        Args: {
          p_organisation_id: string;
          p_shift_id: string;
          p_closing_m_pesa_balance: number;
          p_actual_cash_count: number;
        };
        Returns: void;
      };
      reconcile_shift: {
        Args: { p_organisation_id: string; p_shift_id: string };
        Returns: Json;
      };
      submit_shift: {
        Args: { p_organisation_id: string; p_shift_id: string };
        Returns: void;
      };
      approve_shift: {
        Args: { p_organisation_id: string; p_shift_id: string };
        Returns: void;
      };
      lock_shift: {
        Args: { p_organisation_id: string; p_shift_id: string };
        Returns: void;
      };
      reopen_shift: {
        Args: { p_organisation_id: string; p_shift_id: string };
        Returns: void;
      };
      cancel_shift: {
        Args: {
          p_organisation_id: string;
          p_shift_id: string;
          p_reason?: string | null;
        };
        Returns: void;
      };
      create_customer: {
        Args: {
          p_organisation_id: string;
          p_name: string;
          p_customer_number?: string | null;
          p_station_id?: string | null;
          p_business_name?: string | null;
          p_phone?: string | null;
          p_vehicle_registration?: string | null;
          p_credit_limit?: number;
          p_payment_terms?: string | null;
          p_vehicle_registrations?: string[] | null;
        };
        Returns: string;
      };
      set_customer_vehicles: {
        Args: {
          p_organisation_id: string;
          p_customer_id: string;
          p_vehicle_registrations: string[];
        };
        Returns: void;
      };
      delete_customer: {
        Args: {
          p_organisation_id: string;
          p_customer_id: string;
        };
        Returns: void;
      };
      set_customer_credit_status: {
        Args: {
          p_organisation_id: string;
          p_customer_id: string;
          p_status: string;
        };
        Returns: void;
      };
      record_customer_credit_sale: {
        Args: {
          p_organisation_id: string;
          p_shift_id: string;
          p_customer_id: string;
          p_fuel_product_id: string;
          p_litres?: number | null;
          p_unit_price?: number | null;
          p_nozzle_id?: string | null;
          p_sale_amount?: number | null;
          p_vehicle_registration?: string | null;
        };
        Returns: string;
      };
      update_customer_credit_sale: {
        Args: {
          p_organisation_id: string;
          p_shift_credit_sale_id: string;
          p_customer_id: string;
          p_fuel_product_id: string;
          p_litres?: number | null;
          p_unit_price?: number | null;
          p_sale_amount?: number | null;
          p_vehicle_registration?: string | null;
        };
        Returns: string;
      };
      delete_customer_credit_sale: {
        Args: {
          p_organisation_id: string;
          p_shift_credit_sale_id: string;
        };
        Returns: void;
      };
      record_customer_payment: {
        Args: {
          p_organisation_id: string;
          p_customer_id: string;
          p_amount: number;
          p_payment_method?: string;
          p_note?: string | null;
          p_shift_id?: string | null;
        };
        Returns: string;
      };
      update_customer_payment: {
        Args: {
          p_organisation_id: string;
          p_customer_payment_id: string;
          p_amount: number;
          p_payment_method: string;
          p_note?: string | null;
        };
        Returns: string;
      };
      delete_customer_payment: {
        Args: {
          p_organisation_id: string;
          p_customer_payment_id: string;
        };
        Returns: void;
      };
      record_fuel_delivery: {
        Args: {
          p_organisation_id: string;
          p_station_id: string;
          p_tank_id: string;
          p_litres: number;
          p_reference?: string | null;
          p_note?: string | null;
          p_supplier_id?: string | null;
        };
        Returns: string;
      };
      record_tank_transfer: {
        Args: {
          p_organisation_id: string;
          p_station_id: string;
          p_from_tank_id: string;
          p_to_tank_id: string;
          p_litres: number;
          p_note?: string | null;
        };
        Returns: string;
      };
      record_tank_adjustment: {
        Args: {
          p_organisation_id: string;
          p_station_id: string;
          p_tank_id: string;
          p_litres_delta: number;
          p_reason?: string | null;
        };
        Returns: string;
      };
      record_shift_tank_dip: {
        Args: {
          p_organisation_id: string;
          p_shift_id: string;
          p_tank_id: string;
          p_opening_dip: number;
          p_closing_dip?: number | null;
        };
        Returns: void;
      };
      create_supplier: {
        Args: {
          p_organisation_id: string;
          p_name: string;
          p_supplier_number?: string | null;
          p_business_name?: string | null;
          p_phone?: string | null;
          p_email?: string | null;
          p_kra_pin?: string | null;
          p_is_fuel_supplier?: boolean;
          p_notes?: string | null;
        };
        Returns: string;
      };
      set_supplier_active: {
        Args: {
          p_organisation_id: string;
          p_supplier_id: string;
          p_active: boolean;
        };
        Returns: void;
      };
      create_expense_category: {
        Args: {
          p_organisation_id: string;
          p_name: string;
          p_code?: string | null;
        };
        Returns: string;
      };
      record_expense: {
        Args: {
          p_organisation_id: string;
          p_title: string;
          p_amount: number;
          p_station_id?: string | null;
          p_supplier_id?: string | null;
          p_category_id?: string | null;
          p_expense_date?: string | null;
          p_description?: string | null;
          p_receipt_reference?: string | null;
        };
        Returns: string;
      };
      approve_expense: {
        Args: { p_organisation_id: string; p_expense_id: string };
        Returns: void;
      };
      reject_expense: {
        Args: {
          p_organisation_id: string;
          p_expense_id: string;
          p_reason?: string | null;
        };
        Returns: void;
      };
      mark_expense_paid: {
        Args: {
          p_organisation_id: string;
          p_expense_id: string;
          p_payment_method?: string;
        };
        Returns: void;
      };
      org_operations_report: {
        Args: {
          p_organisation_id: string;
          p_date_from: string;
          p_date_to: string;
          p_station_id?: string | null;
          p_intent?: string;
        };
        Returns: Json;
      };
      get_my_org_permissions: {
        Args: { p_organisation_id: string };
        Returns: string[];
      };
      get_attendant_workspace: {
        Args: { p_station_id?: string | null };
        Returns: Json;
      };
      invite_employee_as_attendant: {
        Args: { p_organisation_id: string; p_employee_id: string };
        Returns: string;
      };
      link_employee_to_signed_in_user: {
        Args: { p_organisation_id: string; p_employee_id: string };
        Returns: void;
      };
      attach_employee_auth_account: {
        Args: {
          p_organisation_id: string;
          p_employee_id: string;
          p_user_id: string;
          p_email: string;
        };
        Returns: void;
      };
    };
  };
};