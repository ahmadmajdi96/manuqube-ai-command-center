export type ModuleCode = "MES" | "OMS" | "QMS" | "EMS" | "RMS" | "PLMS" | "AMS" | "APS" | "WMS";

export type FactoryModule = {
  code: ModuleCode;
  name: string;
  role: string;
  color: string;
  does: string;
  prompts: string[];
};

export const MODULES: FactoryModule[] = [
  {
    code: "MES",
    name: "Manufacturing Execution",
    role: "Operator",
    color: "var(--mod-mes)",
    does: "Runs the line",
    prompts: ["Start work order WO-4417 on Line 3", "Why did Line 2 stop in the last hour?"],
  },
  {
    code: "OMS",
    name: "Order Management",
    role: "Dispatcher",
    color: "var(--mod-oms)",
    does: "Orders to shipment",
    prompts: ["Which customer orders are at risk this week?", "Confirm fulfilment for order SO-1182"],
  },
  {
    code: "QMS",
    name: "Quality Management",
    role: "Inspector",
    color: "var(--mod-qms)",
    does: "Checks quality",
    prompts: ["Place a quality hold on lot LT-2084", "Show open non-conformances by supplier"],
  },
  {
    code: "EMS",
    name: "Engineering Management",
    role: "Sentinel",
    color: "var(--mod-ems)",
    does: "Guards changes",
    prompts: ["Draft an engineering change for the valve housing", "Who signed off change EC-311?"],
  },
  {
    code: "RMS",
    name: "Recipe Management",
    role: "Formulator",
    color: "var(--mod-rms)",
    does: "Owns recipes",
    prompts: ["Compare recipe R-88 version 4 and 5", "Scale recipe R-88 to a 1,200 kg batch"],
  },
  {
    code: "PLMS",
    name: "Product Lifecycle",
    role: "Engineer",
    color: "var(--mod-plms)",
    does: "Defines the product",
    prompts: ["Show the bill of materials for P-2200", "Which products use part C-771?"],
  },
  {
    code: "AMS",
    name: "Access Management",
    role: "Steward",
    color: "var(--mod-ams)",
    does: "Controls access",
    prompts: ["Who can approve a quality release today?", "Give Layla temporary planner access"],
  },
  {
    code: "APS",
    name: "Advanced Planning",
    role: "Planner",
    color: "var(--mod-aps)",
    does: "Plans the work",
    prompts: ["Rebuild next week's schedule for Line 3", "What happens if we add a night shift?"],
  },
  {
    code: "WMS",
    name: "Warehouse Management",
    role: "Quartermaster",
    color: "var(--mod-wms)",
    does: "Moves stock",
    prompts: ["Show materials running low this week", "Block stock for lot LT-2084"],
  },
];

export const moduleByCode = (code: ModuleCode): FactoryModule =>
  MODULES.find((m) => m.code === code) ?? MODULES[0]!;
