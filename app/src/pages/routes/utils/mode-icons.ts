import { Bike, Car, Footprints, type LucideIcon } from "lucide-react";
import type { TravelMode } from "@/features/users/interfaces/users.interfaces";

/** Icon per travel mode (visual only; labels live in dropdowns/shared/travel-mode-form.options). */
export const MODE_ICON: Record<TravelMode, LucideIcon> = { WALK: Footprints, BICYCLE: Bike, DRIVE: Car };
