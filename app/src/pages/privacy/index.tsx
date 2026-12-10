import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";
import { useAuthStore } from "@/stores/auth";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import { PrivacyContent } from "./components/privacy-content";

/** Public privacy page (no sign-in required). */
export default function PrivacyPage() {
    usePageMetadata({ title: "Privacy" });
    const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
    const back = isLoggedIn ? { to: Routes.explore, label: "Back to TripMe" } : { to: Routes.auth.sign_in, label: "Sign in" };
    return (
        <div className="min-h-dvh bg-canvas text-ink">
            <header className="sticky top-0 z-10 border-b border-hairline bg-canvas/95 backdrop-blur pt-safe">
                <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 md:px-6">
                    <Link to={isLoggedIn ? Routes.explore : Routes.root} aria-label="TripMe home">
                        <Logo size={30} withWordmark />
                    </Link>
                    <Button variant="ghost" asChild className="-mr-2 gap-1.5 px-3">
                        <Link to={back.to}>
                            <ArrowLeft className="size-[18px]" /> {back.label}
                        </Link>
                    </Button>
                </div>
            </header>
            <main className="mx-auto max-w-3xl px-4 pb-16 pt-8 md:px-6 md:pt-12">
                <h1 className="display-lg">Privacy</h1>
                <p className="mt-2 text-muted-text">How TripMe handles your data.</p>
                <div className="mt-6">
                    <PrivacyContent />
                </div>
            </main>
        </div>
    );
}
