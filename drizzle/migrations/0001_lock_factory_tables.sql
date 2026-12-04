DROP POLICY IF EXISTS "Signed-in people read lines" ON public.factory_lines;
DROP POLICY IF EXISTS "Signed-in people read lots" ON public.factory_lots;
DROP POLICY IF EXISTS "Signed-in people read work orders" ON public.factory_work_orders;
DROP POLICY IF EXISTS "Signed-in people read materials" ON public.factory_materials;
DROP POLICY IF EXISTS "Signed-in people read customer orders" ON public.factory_customer_orders;
DROP POLICY IF EXISTS "Signed-in people read replenishments" ON public.factory_replenishments;
DROP POLICY IF EXISTS "Signed-in people read events" ON public.factory_events;

REVOKE ALL ON public.factory_lines, public.factory_lots, public.factory_work_orders, public.factory_materials, public.factory_customer_orders, public.factory_replenishments, public.factory_events FROM authenticated, anon;
GRANT ALL ON public.factory_lines, public.factory_lots, public.factory_work_orders, public.factory_materials, public.factory_customer_orders, public.factory_replenishments, public.factory_events TO service_role;