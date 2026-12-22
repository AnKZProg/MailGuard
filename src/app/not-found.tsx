import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export default function NotFound() {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <EmptyState icon={SearchX} title="Page introuvable" description="Cette adresse ne correspond à rien dans MailGuard." actionHref="/" actionLabel="Retour à la boîte" />
    </div>
  );
}
