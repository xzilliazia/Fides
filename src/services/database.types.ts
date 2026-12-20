export type EquipmentStatus =
  | "available"
  | "on_loan"
  | "maintenance"
  | "retired";

export type EquipmentLoanStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "return_pending"
  | "return_rejected"
  | "returned";

export type EquipmentRow = {
  id: string;
  asset_code: string;
  name: string;
  category: string | null;
  description: string | null;
  status: EquipmentStatus;
  created_at: string;
};

export type EquipmentLoanRow = {
  id: string;
  equipment_id: string;
  borrower_id: string;
  borrower_email: string | null;
  status: EquipmentLoanStatus;
  requested_at: string;
  decided_at: string | null;
  decided_by: string | null;
  due_at: string | null;
  return_requested_at: string | null;
  return_rejected_at: string | null;
  returned_at: string | null;
  returned_by: string | null;
};

export type Database = {
  public: {
    Tables: {
      equipment: {
        Row: EquipmentRow;
        Insert: Omit<EquipmentRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<EquipmentRow>;
        Relationships: [];
      };
      equipment_loans: {
        Row: EquipmentLoanRow;
        Insert: Omit<
          EquipmentLoanRow,
          | "id"
          | "status"
          | "requested_at"
          | "decided_at"
          | "decided_by"
          | "due_at"
          | "return_requested_at"
          | "return_rejected_at"
          | "returned_at"
          | "returned_by"
        > & {
          id?: string;
          status?: EquipmentLoanStatus;
          requested_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          due_at?: string | null;
          return_requested_at?: string | null;
          return_rejected_at?: string | null;
          returned_at?: string | null;
          returned_by?: string | null;
        };
        Update: Partial<EquipmentLoanRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      request_equipment_loan: {
        Args: { p_asset_code: string };
        Returns: EquipmentLoanRow;
      };
      decide_equipment_loan: {
        Args: { p_loan_id: string; p_approve: boolean };
        Returns: EquipmentLoanRow;
      };
      request_equipment_return: {
        Args: { p_loan_id: string };
        Returns: EquipmentLoanRow;
      };
      decide_equipment_return: {
        Args: { p_loan_id: string; p_accept: boolean };
        Returns: EquipmentLoanRow;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
