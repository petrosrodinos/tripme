import type { FC } from "react";
import { Segmented } from "@/components/ui/segmented";
import { TravelModeFormOptions } from "@/config/constants/dropdowns/shared/travel-mode-form.options";
import type { TravelMode } from "@/features/users/interfaces/users.interfaces";
import { MODE_ICON } from "../utils/mode-icons";

/** Walk / Bike / Drive segmented control (mockup `modeSeg`). */
export const ModeSegmented: FC<{ value: TravelMode; onChange: (mode: TravelMode) => void; className?: string }> = ({ value, onChange, className }) => (
    <Segmented
        label="Travel mode"
        value={value}
        onChange={onChange}
        className={className}
        options={TravelModeFormOptions.map((o) => {
            const Icon = MODE_ICON[o.id];
            return { value: o.id, label: o.label, icon: <Icon /> };
        })}
    />
);
