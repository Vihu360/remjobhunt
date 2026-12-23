import {
  Briefcase, Building2, ChartColumn, CodeXml, Cog, Factory, FlaskConical, GraduationCap, Handshake, Headphones, Megaphone,
  Package, PenTool, Scale, Shapes, ShieldCheck, ShoppingBag, Stethoscope, Truck, Users, UtensilsCrossed, Wrench, type LucideIcon,
} from "lucide-react";
import type { CategoryId } from "./jobs";

export const CATEGORY_ICONS: Record<CategoryId, LucideIcon> = {
  engineering: CodeXml, data: ChartColumn, design: PenTool, product: Package, marketing: Megaphone,
  sales: Handshake, support: Headphones, operations: Briefcase, finance: Scale, people: Users,
  healthcare: Stethoscope, education: GraduationCap, hospitality: UtensilsCrossed, retail: ShoppingBag,
  logistics: Truck, hardware: Cog, science: FlaskConical, manufacturing: Factory, trades: Wrench,
  security: ShieldCheck, realestate: Building2, other: Shapes,
};
