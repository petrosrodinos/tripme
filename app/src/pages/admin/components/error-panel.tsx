import type { FC } from "react";
import { AlertTriangle } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";

export const ErrorPanel: FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => (
    <EmptyState
        icon={AlertTriangle}
        title="Couldn't load this view"
        description={message}
        action={
            <Button variant="secondary" onClick={onRetry}>
                Try again
            </Button>
        }
    />
);
