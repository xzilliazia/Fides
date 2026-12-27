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
  image_url: string | null;
  status: EquipmentStatus;
  created_at: string;
};

export type EquipmentLoanRow = {
  id: string;
  equipment_id: string;
  borrower_id: string;
  borrower_email: string | null;
  status: EquipmentLoanStatus;
  purpose: string | null;
  notes: string | null;
  planned_return_at: string | null;
  requested_at: string;
  decided_at: string | null;
  decided_by: string | null;
  due_at: string | null;
  return_requested_at: string | null;
  return_rejected_at: string | null;
  returned_at: string | null;
  returned_by: string | null;
};

export type LabBookingStatus = "pending" | "approved" | "rejected" | "cancelled";

export type LabBookingRow = {
  id: string;
  lab_id: "lab-ab" | "lab-cd" | "lab-ef";
  lab_label: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  purpose: string;
  notes: string | null;
  borrower_id: string;
  borrower_email: string | null;
  status: LabBookingStatus;
  requested_at: string;
  decided_at: string | null;
  decided_by: string | null;
};

export type LabDocumentCategory = "sop" | "panduan" | "praktikum";

export type UserPushTokenRow = {
  id: string;
  user_id: string;
  expo_push_token: string;
  platform: "android" | "ios" | "web";
  updated_at: string;
};

export type NotificationRow = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read_at: string | null;
  push_sent_at?: string | null;
  created_at: string;
};

export type LabDocumentRow = {
  id: string;
  title: string;
  category: LabDocumentCategory;
  description: string | null;
  file_url: string;
  file_size_bytes: number | null;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      equipment: {
        Row: EquipmentRow;
        Insert: Omit<EquipmentRow, "id" | "created_at" | "image_url"> & {
          id?: string;
          created_at?: string;
          image_url?: string | null;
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
          | "purpose"
          | "notes"
          | "planned_return_at"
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
          purpose?: string | null;
          notes?: string | null;
          planned_return_at?: string | null;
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
      user_push_tokens: {
        Row: UserPushTokenRow;
        Insert: Omit<UserPushTokenRow, "id" | "updated_at"> & {
          id?: string;
          updated_at?: string;
        };
        Update: Partial<UserPushTokenRow>;
        Relationships: [];
      };
      notifications: {
        Row: NotificationRow;
        Insert: Omit<NotificationRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<NotificationRow>;
        Relationships: [];
      };
      lab_documents: {
        Row: LabDocumentRow;
        Insert: Omit<LabDocumentRow, "id" | "updated_at"> & {
          id?: string;
          updated_at?: string;
        };
        Update: Partial<LabDocumentRow>;
        Relationships: [];
      };
      lab_bookings: {
        Row: LabBookingRow;
        Insert: Omit<
          LabBookingRow,
          "id" | "status" | "notes" | "requested_at" | "decided_at" | "decided_by"
        > & {
          id?: string;
          status?: LabBookingStatus;
          notes?: string | null;
          requested_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
        };
        Update: Partial<LabBookingRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      request_equipment_loan: {
        Args: {
          p_asset_code: string;
          p_purpose?: string | null;
          p_notes?: string | null;
          p_planned_return_at?: string | null;
        };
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
      request_lab_booking: {
        Args: {
          p_lab_id: string;
          p_lab_label: string;
          p_booking_date: string;
          p_start_time: string;
          p_end_time: string;
          p_purpose: string;
          p_notes?: string | null;
        };
        Returns: LabBookingRow;
      };
      decide_lab_booking: {
        Args: { p_booking_id: string; p_approve: boolean };
        Returns: LabBookingRow;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
