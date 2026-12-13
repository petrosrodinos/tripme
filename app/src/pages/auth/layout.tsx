import { Outlet } from "react-router-dom";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Routes } from "@/routes/routes";
import { Link } from "react-router-dom";

/** Centered single-column auth frame on the cream canvas (DESIGN.MD). */
export default function AuthLayout() {
    return (
        <div className="min-h-dvh overflow-y-auto bg-canvas px-5 pb-10 pt-[calc(env(safe-area-inset-top)+40px)] text-ink">
            <div className="mx-auto flex w-full max-w-[400px] flex-col gap-8">
                <Link to={Routes.root} className="self-center">
                    <BrandLogo size={40} withWordmark apply />
                </Link>
                <Outlet />
                <p className="text-center caption text-muted-soft">
                    <Link to={Routes.privacy} className="underline-offset-2 hover:underline">
                        Privacy
                    </Link>
                </p>
            </div>
        </div>
    );
}
