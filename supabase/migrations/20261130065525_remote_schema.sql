SET local check_function_bodies = off;

CREATE TABLE "public"."bills" (
  "id"                       uuid      NOT NULL DEFAULT gen_random_uuid(),
  "user_id"                  text,
  "title"                    text      NOT NULL,
  "amount"                   numeric   NOT NULL,
  "due_date"                 date      NOT NULL,
  "is_paid"                  boolean   DEFAULT false,
  "is_cleared"               boolean   DEFAULT false,
  "cleared_date"             date,
  "category"                 text      NOT NULL,
  "order"                    integer   DEFAULT 0,
  "occurrence"               text      DEFAULT 'Every Month'::text,
  "due_days"                 integer[],
  "total_installments"       integer,
  "paid_installments"        integer,
  "is_recurring"             boolean   DEFAULT false,
  "notes"                    text,
  "total_installment_amount" numeric,
  "installment_start_date"   date,
  "installment_end_date"     date,
  "installment_recurrence"   text,
  "remaining_balance"        numeric,
  CONSTRAINT "bills_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."bills"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."early_access" (
  "id"         bigint                      GENERATED ALWAYS AS IDENTITY NOT NULL,
  "email"      character varying(255)      NOT NULL,
  "name"       character varying(255),
  "created_at" timestamp without time zone DEFAULT now(),
  "user_id"    uuid,
  CONSTRAINT "early_access_email_key" UNIQUE (email),
  CONSTRAINT "early_access_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."early_access"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."profiles" (
  "id"                           text                     NOT NULL,
  "email"                        text                     NOT NULL,
  "full_name"                    text,
  "avatar_url"                   text,
  "theme_mode"                   text                     DEFAULT 'system'::text,
  "notifications_enabled"        boolean                  DEFAULT true,
  "biometrics_enabled"           boolean                  DEFAULT false,
  "currency"                     text                     DEFAULT 'USD'::text,
  "pay_period_start"             timestamp with time zone DEFAULT now(),
  "pay_period_occurrence"        text                     DEFAULT 'bi-weekly'::text,
  "pay_period_semi_monthly_days" smallint[]               DEFAULT '{15,30}'::smallint[],
  "upcoming_warning_window"      integer                  DEFAULT 2,
  "updated_at"                   timestamp with time zone DEFAULT now(),
  CONSTRAINT "profiles_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."profiles"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."transactions" (
  "id"               uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"          text,
  "bill_id"          uuid,
  "title"            text                     NOT NULL,
  "amount"           numeric                  NOT NULL,
  "category"         text                     NOT NULL,
  "settlement_type"  text                     NOT NULL,
  "transaction_date" timestamp with time zone DEFAULT now(),
  "notes"            text,
  CONSTRAINT "transactions_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."transactions"
  ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.delete_bill (
  p_bill_id      uuid,
  p_keep_history boolean
)
  RETURNS void
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
  if p_keep_history then
    update public.transactions set bill_id = null where bill_id = p_bill_id;
  else
    delete from public.transactions where bill_id = p_bill_id;
  end if;

  delete from public.bills where id = p_bill_id;
  if not found then
    raise exception 'bill not found' using errcode = 'P0002';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.requesting_user_id()
  RETURNS text
  LANGUAGE sql
  STABLE
  AS $function$
    SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::TEXT;
$function$;

ALTER TABLE "public"."bills"
  ADD CONSTRAINT "bills_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."transactions"
  ADD CONSTRAINT "transactions_bill_id_fkey" FOREIGN KEY (bill_id) REFERENCES public.bills(id) ON DELETE CASCADE;

ALTER TABLE "public"."transactions"
  ADD CONSTRAINT "transactions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE POLICY "Users can delete own bills" ON "public"."bills"
  FOR DELETE
  TO PUBLIC
  USING ((user_id = public.requesting_user_id()));

CREATE POLICY "Users can insert own bills" ON "public"."bills"
  FOR INSERT
  TO PUBLIC
  WITH CHECK ((user_id = public.requesting_user_id()));

CREATE POLICY "Users can update own bills" ON "public"."bills"
  FOR UPDATE
  TO PUBLIC
  USING ((user_id = public.requesting_user_id()));

CREATE POLICY "Users can view own bills" ON "public"."bills"
  FOR SELECT
  TO PUBLIC
  USING ((user_id = public.requesting_user_id()));

CREATE POLICY "delete_own" ON "public"."early_access"
  FOR DELETE
  TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "insert_own" ON "public"."early_access"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "select_own" ON "public"."early_access"
  FOR SELECT
  TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "update_own" ON "public"."early_access"
  FOR UPDATE
  TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id))
  WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "Users can insert own profile" ON "public"."profiles"
  FOR INSERT
  TO PUBLIC
  WITH CHECK ((id = public.requesting_user_id()));

CREATE POLICY "Users can update own profile" ON "public"."profiles"
  FOR UPDATE
  TO PUBLIC
  USING ((id = public.requesting_user_id()));

CREATE POLICY "Users can view own profile" ON "public"."profiles"
  FOR SELECT
  TO PUBLIC
  USING ((id = public.requesting_user_id()));

CREATE POLICY "Users can delete own transactions" ON "public"."transactions"
  FOR DELETE
  TO PUBLIC
  USING ((user_id = public.requesting_user_id()));

CREATE POLICY "Users can insert own transactions" ON "public"."transactions"
  FOR INSERT
  TO PUBLIC
  WITH CHECK ((user_id = public.requesting_user_id()));

CREATE POLICY "Users can update own transactions" ON "public"."transactions"
  FOR UPDATE
  TO PUBLIC
  USING ((user_id = public.requesting_user_id()));

CREATE POLICY "Users can view own transactions" ON "public"."transactions"
  FOR SELECT
  TO PUBLIC
  USING ((user_id = public.requesting_user_id()));

GRANT EXECUTE ON FUNCTION "public"."delete_bill"(uuid, boolean) TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."delete_bill"(uuid, boolean) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."delete_bill"(uuid, boolean) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."delete_bill"(uuid, boolean) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."requesting_user_id"() TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."requesting_user_id"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."requesting_user_id"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."requesting_user_id"() TO "service_role";

REVOKE ALL ON SEQUENCE "public"."early_access_id_seq" FROM "anon";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."early_access_id_seq" TO "anon";

REVOKE ALL ON SEQUENCE "public"."early_access_id_seq" FROM "authenticated";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."early_access_id_seq" TO "authenticated";

REVOKE ALL ON SEQUENCE "public"."early_access_id_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."early_access_id_seq" TO "postgres";

REVOKE ALL ON SEQUENCE "public"."early_access_id_seq" FROM "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."early_access_id_seq" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."bills" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."bills" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."bills" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."bills" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."early_access" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."early_access" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."early_access" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."early_access" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."profiles" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."profiles" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."profiles" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."profiles" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."transactions" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."transactions" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."transactions" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."transactions" TO "service_role";

