import type { FC, ReactNode } from "react";

const Section: FC<{ title: string; children: ReactNode }> = ({ title, children }) => (
    <section className="mt-7">
        <h2 className="title-md">{title}</h2>
        <div className="mt-2 space-y-2 text-[15px] leading-relaxed text-body [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-1.5">{children}</div>
    </section>
);

const ExtLink: FC<{ href: string; children: ReactNode }> = ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">
        {children}
    </a>
);

/** What TripMe stores, what it shares with which service, and the data sources it credits (§4.2, §6.2, §8). */
export const PrivacyContent: FC = () => (
    <article className="max-w-prose">
        <p className="text-[15px] leading-relaxed text-body">
            TripMe helps you discover places around you. We keep as little about you as we can, and nothing you save is visible to other people. This page explains what is stored, what
            leaves your device, and where place information comes from.
        </p>

        <Section title="Your location">
            <ul>
                <li>Your position is used only at the moment you ask for something nearby, a route or the weather. We don't keep a location history, breadcrumbs or tracks.</li>
                <li>For rate limiting and service logs we keep only a coarse area (rounded to about 1 km), never your exact position.</li>
                <li>Weather requests send coordinates rounded to about 1 km to the weather provider.</li>
            </ul>
        </Section>

        <Section title="Photos">
            <ul>
                <li>Photos taken for “What's this?” are compared once to find the place and are not stored. Location data (EXIF) is removed on your device before the photo is sent.</li>
                <li>Photos you add to your travel journal are private to you, stored without their location metadata, and deleted when you remove them or your account.</li>
            </ul>
        </Section>

        <Section title="Conversations, lists and journal">
            <ul>
                <li>Questions you ask about places and their answers are private to your account. They are never used to train models and are not sent to analytics.</li>
                <li>Your lists, notes, visited places, routes, day plans and journal are only visible to you. There are no public or share links.</li>
                <li>You can delete a conversation, all conversations, a list or a journal photo at any time.</li>
            </ul>
        </Section>

        <Section title="What other services receive">
            <ul>
                <li>
                    <b>Google Maps Platform</b> — the coordinates or text of your searches, nearby lookups and routes.
                </li>
                <li>
                    <b>AI provider</b> — public text about a place for summaries; for questions, your question and the recent conversation. Never your account details, email or location history.
                </li>
                <li>
                    <b>Web search provider</b> — search queries made from your question and the place name. Only the answer and its source links are kept, never the pages themselves.
                </li>
                <li>
                    <b>AI vision</b> — the “What's this?” photo, without location metadata. It isn't stored.
                </li>
                <li>
                    <b>Open-Meteo</b> — coordinates rounded to about 1 km for the forecast.
                </li>
                <li>
                    <b>Your browser's push service</b> (Apple, Google or Mozilla) — only if you turn on rain alerts: the alert text, sent to your device. For rain alerts we keep your approximate area (about 10 km) from the last time you opened TripMe, and delete it when you turn alerts off on that device.
                </li>
                <li>
                    <b>OpenStreetMap Nominatim</b> — coordinates of public places in your journal, to show their town and country. Never your own location.
                </li>
            </ul>
            <p>We don't use third-party analytics that receive your location.</p>
        </Section>

        <Section title="Administrators">
            <p>
                People who operate TripMe see only aggregate numbers — how many questions were asked, how often a service failed, how many offline packs were built. They cannot read your
                conversations, lists, journal or photos.
            </p>
        </Section>

        <Section title="Offline packs">
            <p>Offline packs live only on your device. They are removed when you delete them or log out, and expire after 30 days because map data from Google may only be kept that long.</p>
        </Section>

        <Section title="Deleting your account">
            <p>
                Deleting your account (Profile → Danger zone) permanently removes your account, preferences, lists, routes, day plans, conversations, journal entries and journal photos.
                It can't be undone.
            </p>
        </Section>

        <Section title="Data sources & attribution">
            <ul>
                <li>
                    Place details, maps and photos: <ExtLink href="https://maps.google.com">Google Maps</ExtLink>. Google content is cached only as briefly as Google's terms allow.
                </li>
                <li>
                    Descriptions: <ExtLink href="https://www.wikipedia.org">Wikipedia</ExtLink>, available under{" "}
                    <ExtLink href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA</ExtLink>. AI summaries derived from Wikipedia link to the article they use.
                </li>
                <li>
                    Facts such as year built and heritage status: <ExtLink href="https://www.wikidata.org">Wikidata</ExtLink>, available under{" "}
                    <ExtLink href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</ExtLink>.
                </li>
                <li>
                    Weather data by <ExtLink href="https://open-meteo.com">Open-Meteo.com</ExtLink>, under <ExtLink href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</ExtLink>.
                </li>
                <li>
                    Town and country names for journal places: <ExtLink href="https://nominatim.openstreetmap.org">OpenStreetMap Nominatim</ExtLink>, © OpenStreetMap contributors,{" "}
                    <ExtLink href="https://www.openstreetmap.org/copyright">ODbL</ExtLink>.
                </li>
                <li>Summaries and answers are written by AI from these sources and labelled as AI-generated; they may contain mistakes.</li>
            </ul>
        </Section>
    </article>
);
