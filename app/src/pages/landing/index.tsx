import type { FC, ReactNode } from "react";
import { Link } from "react-router-dom";
import { BookOpenCheck, Camera, CloudDownload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useAuthStore } from "@/stores/auth";
import { Routes } from "@/routes/routes";
import { HeroMap } from "./components/hero-map";
import { AskDemo, DayPlanDemo, RouteDemo } from "./components/feature-demos";

const Feature: FC<{ title: string; children: ReactNode; demo: ReactNode; flip?: boolean }> = ({ title, children, demo, flip }) => (
    <section className="grid items-center gap-8 md:grid-cols-12 md:gap-12">
        <div className={flip ? "md:order-2 md:col-span-5 md:col-start-8" : "md:col-span-5"}>
            <h2 className="font-serif text-[clamp(28px,3.4vw,40px)] font-medium leading-[1.12] tracking-[-0.02em] text-ink">{title}</h2>
            <div className="mt-4 max-w-[46ch] text-[17px] leading-[1.6] text-body">{children}</div>
        </div>
        <div className={flip ? "md:order-1 md:col-span-6 md:col-start-1" : "md:col-span-6 md:col-start-7"}>{demo}</div>
    </section>
);

const EXTRAS = [
    { icon: Camera, title: "Point your camera at it", text: "Take a photo of a building you don't recognise and TripMe opens the place it belongs to." },
    { icon: CloudDownload, title: "Take a town offline", text: "Download a town before you go. Nearby places and summaries keep working without data." },
    { icon: BookOpenCheck, title: "Keep a journal", text: "Tick places as visited, add notes and photos, and export a recap when you're home." },
];

/** Public landing page for signed-out visitors. */
export default function LandingPage() {
    usePageMetadata({ title: "See what's around you" });
    const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
    // Signed in: one way forward, back to the map. Signed out: create an account, or sign in.
    const primary = isLoggedIn ? { to: Routes.explore, label: "Open the map" } : { to: Routes.auth.sign_up, label: "Create an account" };
    return (
        <div className="min-h-dvh overflow-x-clip bg-canvas text-ink">
            <header className="pt-safe">
                <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 md:h-20 md:px-8">
                    <Link to={Routes.root} aria-label="TripMe home">
                        <Logo size={32} withWordmark />
                    </Link>
                    <nav className="flex items-center gap-1">
                        {!isLoggedIn && (
                            <Button variant="ghost" asChild>
                                <Link to={Routes.auth.sign_in}>Sign in</Link>
                            </Button>
                        )}
                        <Button asChild className={isLoggedIn ? undefined : "hidden sm:inline-flex"}>
                            <Link to={primary.to}>{primary.label}</Link>
                        </Button>
                    </nav>
                </div>
            </header>

            <main>
                <section className="mx-auto max-w-[1200px] px-4 pb-24 pt-6 md:px-8 md:pb-32 md:pt-12">
                    <div className="grid gap-6 md:grid-cols-12 md:items-end md:gap-8">
                        <h1 className="font-serif text-[clamp(44px,6.6vw,88px)] font-medium leading-[1] tracking-[-0.035em] text-ink md:col-span-7">Know what you're looking at.</h1>
                        <div className="md:col-span-5 md:pb-2">
                            <p className="max-w-[40ch] text-[18px] leading-[1.6] text-body">
                                TripMe puts the sights around you on a map. Tap one and read why it matters in under a minute, with the sources it came from.
                            </p>
                            <div className="mt-6 flex flex-wrap gap-3">
                                <Button size="lg" asChild>
                                    <Link to={primary.to}>{primary.label}</Link>
                                </Button>
                                {!isLoggedIn && (
                                    <Button size="lg" variant="secondary" asChild>
                                        <Link to={Routes.auth.sign_in}>Sign in</Link>
                                    </Button>
                                )}
                            </div>
                            <p className="mt-3 caption text-muted-text">Works in your phone's browser and installs to your home screen.</p>
                        </div>
                    </div>
                    <div className="mt-12 md:mt-16">
                        <HeroMap />
                    </div>
                </section>

                <div className="mx-auto flex max-w-[1200px] flex-col gap-24 px-4 pb-24 md:gap-32 md:px-8 md:pb-32">
                    <Feature title="Ask the questions a sign can't answer" demo={<AskDemo />}>
                        <p>
                            Ask anything about a place. TripMe reads its sources, searches the web when it needs to, and answers with links. The conversation stays with the place, so you can pick it up the next morning.
                        </p>
                    </Feature>

                    <Feature title="See what's worth a stop on the way" demo={<RouteDemo />} flip>
                        <p>
                            Plan a drive or a ride from A to B and every castle, viewpoint and museum near the road shows up in order, with how far off it is and how long the detour takes. Plan on your laptop tonight, open it on your phone tomorrow.
                        </p>
                    </Feature>

                    <Feature title="Get an afternoon planned around the weather" demo={<DayPlanDemo />}>
                        <p>
                            Say how long you have and what you like. TripMe builds a timed plan that skips what's closed, saves the viewpoint for sunset, and moves indoor stops to the rainy hours.
                        </p>
                    </Feature>

                    <section aria-labelledby="extras-title" className="border-t border-hairline pt-12">
                        <h2 id="extras-title" className="title-md text-ink">
                            And for the rest of the trip
                        </h2>
                        <ul className="mt-8 grid gap-10 md:grid-cols-3 md:gap-12">
                            {EXTRAS.map(({ icon: Icon, title, text }) => (
                                <li key={title}>
                                    <Icon className="size-6 text-primary" strokeWidth={1.75} aria-hidden="true" />
                                    <h3 className="mt-4 title-sm text-ink">{title}</h3>
                                    <p className="mt-1.5 max-w-[36ch] text-[16px] leading-[1.55] text-body">{text}</p>
                                </li>
                            ))}
                        </ul>
                    </section>
                </div>

                <section className="bg-surface-card">
                    <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-20 md:grid-cols-12 md:px-8 md:py-28">
                        <blockquote className="md:col-span-7">
                            <p className="font-serif text-[clamp(26px,3vw,36px)] font-normal leading-[1.3] tracking-[-0.01em] text-ink">
                                Every summary is written from Wikipedia, Wikidata and Google, and links back to them. When the sources are thin, it says so instead of making things up.
                            </p>
                        </blockquote>
                        <div className="flex flex-col justify-end gap-4 md:col-span-4 md:col-start-9">
                            <p className="text-[17px] leading-[1.6] text-body">Your next walk starts on the map.</p>
                            <div>
                                <Button size="lg" asChild>
                                    <Link to={primary.to}>{primary.label}</Link>
                                </Button>
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            <footer className="pb-safe">
                <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-8 md:px-8">
                    <Logo size={24} withWordmark />
                    <nav className="flex items-center gap-6 text-[14px] text-muted-text">
                        <Link to={Routes.privacy} className="underline-offset-4 hover:text-ink hover:underline">
                            Privacy
                        </Link>
                        <Link to={isLoggedIn ? Routes.explore : Routes.auth.sign_in} className="underline-offset-4 hover:text-ink hover:underline">
                            {isLoggedIn ? "Open the map" : "Sign in"}
                        </Link>
                    </nav>
                </div>
            </footer>
        </div>
    );
}
