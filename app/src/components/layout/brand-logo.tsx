import type { FC } from "react";
import { useActiveBranding, useApplyBranding } from "@/features/my-trips/hooks/use-apply-branding";
import { Logo } from "./logo";

/**
 * The app's logo, or the agency's when its branding is on (custom domain, or a traveller on its
 * trip). `apply` also applies the brand colour (screens outside the app shell, e.g. sign-in).
 */
export const BrandLogo: FC<{ size?: number; withWordmark?: boolean; apply?: boolean }> = ({ size = 32, withWordmark = false, apply = false }) => {
    const b = useActiveBranding();
    return (
        <>
            {apply && <ApplyBranding />}
            {b?.logo_url ? (
                <span className="flex items-center gap-2">
                    <img src={b.logo_url} alt={b.app_name ?? b.name} style={{ width: size, height: size }} className="rounded-md object-contain" />
                    {withWordmark && <span className="text-[18px] font-semibold">{b.app_name ?? b.name}</span>}
                </span>
            ) : b && withWordmark ? (
                <span className="flex items-center gap-2">
                    <Logo size={size} />
                    <span className="text-[18px] font-semibold">{b.app_name ?? b.name}</span>
                </span>
            ) : (
                <Logo size={size} withWordmark={withWordmark} />
            )}
        </>
    );
};

const ApplyBranding: FC = () => {
    useApplyBranding(useActiveBranding());
    return null;
};
