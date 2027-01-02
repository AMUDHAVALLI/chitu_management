
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "bills": {
                  Row: {
                    "amount_paise": number,"created_at": string,"group_id": string,"id": string,"member_id": string,"month_id": string,"seat_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"created_at"?: string,"group_id": string,"id"?: string,"member_id": string,"month_id": string,"seat_id": string
                  }
                  Update: {
                    "amount_paise"?: number,"created_at"?: string,"group_id"?: string,"id"?: string,"member_id"?: string,"month_id"?: string,"seat_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bills_group_id_month_id_fkey"
      columns: ["group_id","month_id"]
isOneToOne: false
      referencedRelation: "months"
      referencedColumns: ["group_id","id"]
    },{
      foreignKeyName: "bills_group_id_seat_id_fkey"
      columns: ["group_id","seat_id"]
isOneToOne: false
      referencedRelation: "seats"
      referencedColumns: ["group_id","id"]
    },{
      foreignKeyName: "bills_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"change_log": {
                  Row: {
                    "action": string,"at": string,"id": number,"new_value": Json | null,"old_value": Json | null,"reason": string | null,"record_id": string,"table_name": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"at"?: string,"id"?: never,"new_value"?: Json | null,"old_value"?: Json | null,"reason"?: string | null,"record_id": string,"table_name": string,"user_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"at"?: string,"id"?: never,"new_value"?: Json | null,"old_value"?: Json | null,"reason"?: string | null,"record_id"?: string,"table_name"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"commission_rates": {
                  Row: {
                    "created_at": string,"from_month_number": number,"group_id": string,"id": string,"rate_bps": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from_month_number": number,"group_id": string,"id"?: string,"rate_bps": number
                  }
                  Update: {
                    "created_at"?: string,"from_month_number"?: number,"group_id"?: string,"id"?: string,"rate_bps"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "commission_rates_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
                  ]
                },"groups": {
                  Row: {
                    "chit_value_paise": number,"company_month_number": number | null,"company_seat_id": string | null,"created_at": string,"due_day": number,"id": string,"name": string,"rounding": Database["public"]['Enums']["rounding_mode"],"rounding_unit_paise": number,"seat_count": number,"start_month": string,"status": Database["public"]['Enums']["group_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "chit_value_paise": number,"company_month_number"?: number | null,"company_seat_id"?: string | null,"created_at"?: string,"due_day": number,"id"?: string,"name": string,"rounding"?: Database["public"]['Enums']["rounding_mode"],"rounding_unit_paise"?: number,"seat_count": number,"start_month": string,"status"?: Database["public"]['Enums']["group_status"]
                  }
                  Update: {
                    "chit_value_paise"?: number,"company_month_number"?: number | null,"company_seat_id"?: string | null,"created_at"?: string,"due_day"?: number,"id"?: string,"name"?: string,"rounding"?: Database["public"]['Enums']["rounding_mode"],"rounding_unit_paise"?: number,"seat_count"?: number,"start_month"?: string,"status"?: Database["public"]['Enums']["group_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "groups_company_seat_fk"
      columns: ["id","company_seat_id"]
isOneToOne: false
      referencedRelation: "seats"
      referencedColumns: ["group_id","id"]
    }
                  ]
                },"member_bill_links": {
                  Row: {
                    "created_at": string,"id": string,"member_id": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"member_id": string,"token": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"member_id"?: string,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_bill_links_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"members": {
                  Row: {
                    "created_at": string,"id": string,"introduced_by": string | null,"member_no": number,"name": string,"notes": string | null,"phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"introduced_by"?: string | null,"member_no"?: never,"name": string,"notes"?: string | null,"phone"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"introduced_by"?: string | null,"member_no"?: never,"name"?: string,"notes"?: string | null,"phone"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "members_introduced_by_fkey"
      columns: ["introduced_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"months": {
                  Row: {
                    "auction_paise": number,"calculated_due_paise": number | null,"chit_value_paise": number,"closed_at": string | null,"closed_by": string | null,"commission_bps": number,"commission_paise": number,"created_at": string,"due_date": string,"due_paise": number,"group_id": string,"id": string,"kasir_paise": number,"month_date": string,"month_number": number,"payout_paise": number,"rounding": Database["public"]['Enums']["rounding_mode"],"rounding_diff_paise": number,"rounding_unit_paise": number,"source": Database["public"]['Enums']["month_source"],"status": Database["public"]['Enums']["month_status"],"type": Database["public"]['Enums']["month_type"],"winner_seat_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auction_paise": number,"calculated_due_paise"?: number | null,"chit_value_paise": number,"closed_at"?: string | null,"closed_by"?: string | null,"commission_bps": number,"commission_paise": number,"created_at"?: string,"due_date": string,"due_paise": number,"group_id": string,"id"?: string,"kasir_paise": number,"month_date": string,"month_number": number,"payout_paise": number,"rounding": Database["public"]['Enums']["rounding_mode"],"rounding_diff_paise": number,"rounding_unit_paise": number,"source"?: Database["public"]['Enums']["month_source"],"status"?: Database["public"]['Enums']["month_status"],"type": Database["public"]['Enums']["month_type"],"winner_seat_id": string
                  }
                  Update: {
                    "auction_paise"?: number,"calculated_due_paise"?: number | null,"chit_value_paise"?: number,"closed_at"?: string | null,"closed_by"?: string | null,"commission_bps"?: number,"commission_paise"?: number,"created_at"?: string,"due_date"?: string,"due_paise"?: number,"group_id"?: string,"id"?: string,"kasir_paise"?: number,"month_date"?: string,"month_number"?: number,"payout_paise"?: number,"rounding"?: Database["public"]['Enums']["rounding_mode"],"rounding_diff_paise"?: number,"rounding_unit_paise"?: number,"source"?: Database["public"]['Enums']["month_source"],"status"?: Database["public"]['Enums']["month_status"],"type"?: Database["public"]['Enums']["month_type"],"winner_seat_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "months_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "months_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "months_group_id_winner_seat_id_fkey"
      columns: ["group_id","winner_seat_id"]
isOneToOne: true
      referencedRelation: "seats"
      referencedColumns: ["group_id","id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_paise": number,"bill_id": string,"created_at": string,"id": string,"receipt_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"bill_id": string,"created_at"?: string,"id"?: string,"receipt_id": string
                  }
                  Update: {
                    "amount_paise"?: number,"bill_id"?: string,"created_at"?: string,"id"?: string,"receipt_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "bill_status"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "bills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_receipt_id_fkey"
      columns: ["receipt_id"]
isOneToOne: false
      referencedRelation: "receipts"
      referencedColumns: ["id"]
    }
                  ]
                },"payouts": {
                  Row: {
                    "amount_paise": number,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"created_at": string,"entered_by": string,"id": string,"mode": Database["public"]['Enums']["payment_mode"],"month_id": string,"paid_on": string,"reference": string | null,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"entered_by": string,"id"?: string,"mode": Database["public"]['Enums']["payment_mode"],"month_id": string,"paid_on": string,"reference"?: string | null,"request_id": string
                  }
                  Update: {
                    "amount_paise"?: number,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"entered_by"?: string,"id"?: string,"mode"?: Database["public"]['Enums']["payment_mode"],"month_id"?: string,"paid_on"?: string,"reference"?: string | null,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payouts_cancelled_by_fkey"
      columns: ["cancelled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payouts_entered_by_fkey"
      columns: ["entered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payouts_month_id_fkey"
      columns: ["month_id"]
isOneToOne: false
      referencedRelation: "months"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"name": string,"phone": string | null,"role": Database["public"]['Enums']["user_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id": string,"name": string,"phone"?: string | null,"role": Database["public"]['Enums']["user_role"]
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"name"?: string,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"]
                  }
                  Relationships: [
                    
                  ]
                },"receipts": {
                  Row: {
                    "amount_paise": number,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"created_at": string,"entered_by": string,"id": string,"mode": Database["public"]['Enums']["payment_mode"],"paid_on": string,"reference": string | null,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"entered_by": string,"id"?: string,"mode": Database["public"]['Enums']["payment_mode"],"paid_on": string,"reference"?: string | null,"request_id": string
                  }
                  Update: {
                    "amount_paise"?: number,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"entered_by"?: string,"id"?: string,"mode"?: Database["public"]['Enums']["payment_mode"],"paid_on"?: string,"reference"?: string | null,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipts_cancelled_by_fkey"
      columns: ["cancelled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "receipts_entered_by_fkey"
      columns: ["entered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"seats": {
                  Row: {
                    "collected_through": string | null,"collector_id": string | null,"created_at": string,"group_id": string,"id": string,"member_id": string | null,"seat_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "collected_through"?: string | null,"collector_id"?: string | null,"created_at"?: string,"group_id": string,"id"?: string,"member_id"?: string | null,"seat_number": number
                  }
                  Update: {
                    "collected_through"?: string | null,"collector_id"?: string | null,"created_at"?: string,"group_id"?: string,"id"?: string,"member_id"?: string | null,"seat_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "seats_collected_through_fkey"
      columns: ["collected_through"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "seats_collector_id_fkey"
      columns: ["collector_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "seats_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "seats_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"settings": {
                  Row: {
                    "id": string,"only_row": boolean,"sms_enabled": boolean,"upi_id": string,"upi_payee_name": string,"whatsapp_template": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"only_row"?: boolean,"sms_enabled"?: boolean,"upi_id"?: string,"upi_payee_name"?: string,"whatsapp_template"?: string
                  }
                  Update: {
                    "id"?: string,"only_row"?: boolean,"sms_enabled"?: boolean,"upi_id"?: string,"upi_payee_name"?: string,"whatsapp_template"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sms_reminders": {
                  Row: {
                    "amount_paise": number,"created_at": string,"error": string | null,"id": string,"member_id": string,"run_date": string,"slot": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"created_at"?: string,"error"?: string | null,"id"?: string,"member_id": string,"run_date": string,"slot"?: string | null,"status"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"created_at"?: string,"error"?: string | null,"id"?: string,"member_id"?: string,"run_date"?: string,"slot"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sms_reminders_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "bill_status": {
                  Row: {
                    "amount_paise": number,"balance_paise": number | null,"due_date": string,"group_id": string,"group_name": string,"id": string,"member_id": string,"member_name": string | null,"member_no": number | null,"member_seat": number | null,"month_date": string,"month_id": string,"month_number": number,"paid_paise": number,"payer_id": string | null,"payer_name": string | null,"seat_id": string,"seat_number": number,"status": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "bills_group_id_month_id_fkey"
      columns: ["group_id","month_id"]
isOneToOne: false
      referencedRelation: "months"
      referencedColumns: ["group_id","id"]
    },{
      foreignKeyName: "bills_group_id_seat_id_fkey"
      columns: ["group_id","seat_id"]
isOneToOne: false
      referencedRelation: "seats"
      referencedColumns: ["group_id","id"]
    },{
      foreignKeyName: "bills_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"group_totals": {
                  Row: {
                    "billed_paise": number | null,"collected_paise": number | null,"group_id": string,"pending_paise": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"month_totals": {
                  Row: {
                    "billed_paise": number | null,"collected_paise": number | null,"group_id": string,"month_id": string,"pending_paise": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "bills_group_id_month_id_fkey"
      columns: ["group_id","month_id"]
isOneToOne: false
      referencedRelation: "months"
      referencedColumns: ["group_id","id"]
    }
                  ]
                }
          }
          Functions: {
            "assign_seats":
{ Args: { "p_count": number,"p_group": string,"p_member": string }; Returns: number
                           },
"bill_page":
{ Args: { "p_token": string }; Returns: Json
                           },
"calc_month":
{ Args: { "p_auction_paise": number,"p_chit_value_paise": number,"p_rate_bps": number,"p_rounding": Database["public"]['Enums']["rounding_mode"],"p_seat_count": number,"p_unit_paise": number }; Returns: {
              "commission_paise": number,"due_paise": number,"full_instalment_paise": number,"kasir_paise": number,"payout_paise": number,"rounding_diff_paise": number
            }[]
                           },
"cancel_payout":
{ Args: { "p_payout": string,"p_reason": string }; Returns: undefined
                           },
"cancel_receipt":
{ Args: { "p_reason": string,"p_receipt": string }; Returns: undefined
                           },
"close_month":
{ Args: { "p_month": string }; Returns: undefined
                           },
"confirm_month":
{ Args: { "p_auction_paise": number,"p_expected_due_paise": number,"p_group": string,"p_month_number": number,"p_winner_seat": string }; Returns: string
                           },
"correct_month":
{ Args: { "p_auction_paise": number,"p_expected_due_paise": number,"p_month": string,"p_reason": string,"p_winner_seat": string }; Returns: undefined
                           },
"create_group":
{ Args: { "p_chit_value_paise": number,"p_company_month_number"?: number,"p_due_day": number,"p_name": string,"p_rate_bps": number,"p_rounding": Database["public"]['Enums']["rounding_mode"],"p_seat_count": number,"p_start_month": string }; Returns: string
                           },
"ensure_bill_links":
{ Args: { "p_members": (string)[] }; Returns: undefined
                           },
"export_backup":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"import_group":
{ Args: { "p": Json }; Returns: string
                           },
"record_payout":
{ Args: { "p_amount_paise": number,"p_mode": Database["public"]['Enums']["payment_mode"],"p_month": string,"p_paid_on": string,"p_reference"?: string,"p_request_id": string }; Returns: string
                           },
"record_receipt":
{ Args: { "p_allocations": Json,"p_mode": Database["public"]['Enums']["payment_mode"],"p_paid_on": string,"p_reference"?: string,"p_request_id": string }; Returns: string
                           },
"reopen_month":
{ Args: { "p_month": string,"p_reason": string }; Returns: undefined
                           },
"reset_bill_link":
{ Args: { "p_member": string }; Returns: undefined
                           },
"transfer_seat":
{ Args: { "p_collected_through": string,"p_member": string,"p_reason": string,"p_seat": string }; Returns: undefined
                           }
          }
          Enums: {
            "group_status": "draft"|"active"|"completed","month_source": "app"|"import","month_status": "open"|"closed","month_type": "auction"|"company","payment_mode": "gpay"|"bank"|"cash"|"imported","rounding_mode": "keep_paise"|"round_up"|"round_down","user_role": "owner"|"collector"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "group_status": ["draft", "active", "completed"],"month_source": ["app", "import"],"month_status": ["open", "closed"],"month_type": ["auction", "company"],"payment_mode": ["gpay", "bank", "cash", "imported"],"rounding_mode": ["keep_paise", "round_up", "round_down"],"user_role": ["owner", "collector"]
          }
        }
} as const
