// The hand-drawn map plans of City Run, in the order the chooser shows them.
import { countryPlan } from "./country-plan.js";
import { harbourPlan } from "./harbour-plan.js";
import { kingsmerePlan } from "./kingsmere-plan.js";
import type { MapPlan } from "./plan.js";
import { twinPlan } from "./twin-plan.js";

export const PLANS: readonly MapPlan[] = [harbourPlan, twinPlan, countryPlan, kingsmerePlan];
