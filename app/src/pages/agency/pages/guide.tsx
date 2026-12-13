import type { FC } from "react";
import { useParams } from "react-router-dom";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { KnowledgeList } from "../components/knowledge-list";
import { PageTitle } from "../components/page-title";

/** The AI guide's agency-wide knowledge (spec §12.9). Trip-specific notes live on each trip. */
const GuidePage: FC = () => {
    const { agencyId = "" } = useParams();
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
