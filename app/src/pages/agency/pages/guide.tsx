import type { FC } from "react";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { KnowledgeList } from "../components/knowledge-list";
import { PageTitle } from "../components/page-title";
import { useConsoleAgencyId } from "../layout/console-context";

/** The AI guide's agency-wide knowledge (spec §12.9). Trip-specific notes live on each trip. */
const GuidePage: FC = () => {
    const agencyId = useConsoleAgencyId();
    usePageMetadata({ title: "AI guide" });
    return (
        <>
            <PageTitle
                title="AI guide"
                subtitle="Your travellers ask the guide in the app — about a place, or about their trip. It answers from your notes and the trip's itinerary and announcements. Notes for one trip go on that trip's AI notes tab."
            />
            <KnowledgeList agencyId={agencyId} />
        </>
    );
};

export default GuidePage;
