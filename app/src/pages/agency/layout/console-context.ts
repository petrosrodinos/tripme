import { useOutletContext } from "react-router-dom";

export interface ConsoleContext {
    /** The active agency (switcher; saved in a cookie). The layout only renders pages once it is known. */
    agencyId: string;
}

/** The agency the console page works in. */
export const useConsoleAgencyId = () => useOutletContext<ConsoleContext>().agencyId;
