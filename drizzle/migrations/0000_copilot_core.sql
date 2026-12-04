CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'New conversation',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX conversations_user_updated_idx ON public.conversations (user_id, updated_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read conversations" ON public.conversations FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add conversations" ON public.conversations FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners change conversations" ON public.conversations FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete conversations" ON public.conversations FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  parts jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_conversation_created_idx ON public.messages (conversation_id, created_at);
CREATE INDEX messages_user_id_idx ON public.messages (user_id);
GRANT SELECT, INSERT, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read messages" ON public.messages FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add messages" ON public.messages FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND conversation_id IN (SELECT id FROM public.conversations WHERE user_id = (select auth.uid())));
CREATE POLICY "Owners delete messages" ON public.messages FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  facts jsonb NOT NULL DEFAULT '[]'::jsonb,
  actions jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
  result text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE INDEX approvals_user_created_idx ON public.approvals (user_id, created_at DESC);
CREATE INDEX approvals_conversation_id_idx ON public.approvals (conversation_id);
GRANT SELECT ON public.approvals TO authenticated;
GRANT ALL ON public.approvals TO service_role;
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read approvals" ON public.approvals FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.saved_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('command','automation')),
  name text NOT NULL,
  hint text NOT NULL DEFAULT '',
  instruction text NOT NULL,
  module text NOT NULL DEFAULT 'MES',
  last_run_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX saved_prompts_user_created_idx ON public.saved_prompts (user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_prompts TO authenticated;
GRANT ALL ON public.saved_prompts TO service_role;
ALTER TABLE public.saved_prompts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read saved prompts" ON public.saved_prompts FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add saved prompts" ON public.saved_prompts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners change saved prompts" ON public.saved_prompts FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete saved prompts" ON public.saved_prompts FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.factory_lines (
  name text PRIMARY KEY,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','changeover','stopped','idle')),
  note text NOT NULL DEFAULT ''
);
CREATE TABLE public.factory_lots (
  code text PRIMARY KEY,
  material text NOT NULL,
  quantity text NOT NULL,
  supplier text NOT NULL,
  status text NOT NULL DEFAULT 'released' CHECK (status IN ('released','on_hold')),
  note text NOT NULL DEFAULT ''
);
CREATE TABLE public.factory_work_orders (
  code text PRIMARY KEY,
  product text NOT NULL,
  line text NOT NULL REFERENCES public.factory_lines(name),
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','running','paused','done')),
  start_date date NOT NULL,
  due_date date NOT NULL,
  lot_code text REFERENCES public.factory_lots(code)
);
CREATE INDEX factory_work_orders_line_idx ON public.factory_work_orders (line);
CREATE INDEX factory_work_orders_lot_idx ON public.factory_work_orders (lot_code);
CREATE TABLE public.factory_materials (
  code text PRIMARY KEY,
  name text NOT NULL,
  on_hand numeric NOT NULL,
  required numeric NOT NULL,
  unit text NOT NULL,
  supplier text NOT NULL,
  next_receipt date
);
CREATE TABLE public.factory_customer_orders (
  code text PRIMARY KEY,
  customer text NOT NULL,
  product text NOT NULL,
  quantity integer NOT NULL,
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'on_track' CHECK (status IN ('on_track','at_risk','late','shipped')),
  note text NOT NULL DEFAULT '',
  work_order_code text REFERENCES public.factory_work_orders(code)
);
CREATE INDEX factory_customer_orders_wo_idx ON public.factory_customer_orders (work_order_code);
CREATE TABLE public.factory_replenishments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_code text NOT NULL REFERENCES public.factory_materials(code),
  quantity numeric NOT NULL,
  supplier text NOT NULL,
  status text NOT NULL DEFAULT 'ordered',
  expected_date date NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX factory_replenishments_material_idx ON public.factory_replenishments (material_code);
CREATE TABLE public.factory_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  approval_id uuid REFERENCES public.approvals(id) ON DELETE SET NULL,
  module text NOT NULL,
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX factory_events_created_idx ON public.factory_events (created_at DESC);
CREATE INDEX factory_events_approval_idx ON public.factory_events (approval_id);

GRANT SELECT ON public.factory_lines, public.factory_lots, public.factory_work_orders, public.factory_materials, public.factory_customer_orders, public.factory_replenishments, public.factory_events TO authenticated;
GRANT ALL ON public.factory_lines, public.factory_lots, public.factory_work_orders, public.factory_materials, public.factory_customer_orders, public.factory_replenishments, public.factory_events TO service_role;
ALTER TABLE public.factory_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.factory_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.factory_work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.factory_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.factory_customer_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.factory_replenishments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.factory_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in people read lines" ON public.factory_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in people read lots" ON public.factory_lots FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in people read work orders" ON public.factory_work_orders FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in people read materials" ON public.factory_materials FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in people read customer orders" ON public.factory_customer_orders FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in people read replenishments" ON public.factory_replenishments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in people read events" ON public.factory_events FOR SELECT TO authenticated USING (true);

INSERT INTO public.factory_lines (name, status, note) VALUES
  ('Line 1','running','Pump bodies'),
  ('Line 2','changeover','Changeover to flange kits, back at 11:00'),
  ('Line 3','running','Valve housings'),
  ('Line 4','running','Coating'),
  ('Line 5','running','Assembly'),
  ('Line 6','running','Packing');
INSERT INTO public.factory_lots (code, material, quantity, supplier, status, note) VALUES
  ('LT-2084','Steel bar 40 mm','480 kg','Nordstahl','released','Failed incoming inspection IR-5521: hardness below spec'),
  ('LT-2071','Seal kit SK-22','600 pcs','Sealtec','on_hold','Waiting for quality disposition after supplier re-test'),
  ('LT-2090','Coating C-771','120 L','Arvo Chem','released',''),
  ('LT-2093','Steel bar 40 mm','900 kg','Nordstahl','released','');
INSERT INTO public.factory_work_orders (code, product, line, status, start_date, due_date, lot_code) VALUES
  ('WO-4417','Valve housing P-2200','Line 3','running', current_date, current_date + 1,'LT-2084'),
  ('WO-4421','Pump body P-1840','Line 1','running', current_date, current_date + 3,'LT-2093'),
  ('WO-4409','Flange kit P-0912','Line 2','planned', current_date + 1, current_date + 4, NULL),
  ('WO-4430','Valve housing P-2200','Line 3','planned', current_date + 2, current_date + 6,'LT-2084'),
  ('WO-4433','Pump body P-1840','Line 1','planned', current_date + 3, current_date + 7,'LT-2093'),
  ('WO-4402','Seal assembly P-0450','Line 5','paused', current_date - 1, current_date + 2,'LT-2071');
INSERT INTO public.factory_materials (code, name, on_hand, required, unit, supplier, next_receipt) VALUES
  ('M-STEEL40','Steel bar 40 mm',1200,2900,'kg','Nordstahl', current_date + 6),
  ('M-SK22','Seal kit SK-22',340,800,'pcs','Sealtec', current_date + 5),
  ('M-C771','Coating C-771',60,140,'L','Arvo Chem', current_date + 8),
  ('M-FLG12','Flange blank F-12',2200,1500,'pcs','Hartwell Forge', current_date + 10),
  ('M-BOLT8','Bolt set M8',9000,4200,'pcs','Fixpoint', NULL);
INSERT INTO public.factory_customer_orders (code, customer, product, quantity, due_date, status, note, work_order_code) VALUES
  ('SO-1182','Hartmann AG','Valve housing P-2200',400, current_date + 1,'on_track','','WO-4417'),
  ('SO-1190','Bluefield Pumps','Valve housing P-2200',250, current_date + 6,'on_track','','WO-4430'),
  ('SO-1203','Mersin Hydraulics','Flange kit P-0912',900, current_date + 4,'at_risk','Line 2 changeover is eating capacity','WO-4409'),
  ('SO-1207','Oakridge Tools','Seal assembly P-0450',300, current_date + 2,'at_risk','Seal kit lot LT-2071 is on hold','WO-4402'),
  ('SO-1211','Castell Marine','Pump body P-1840',180, current_date + 3,'on_track','','WO-4421'),
  ('SO-1215','Nordwind Energy','Pump body P-1840',220, current_date + 7,'on_track','','WO-4433');