import { AccessDenied } from "@/components/AccessDenied";
import { PublicFrame } from "@/components/PublicFrame";

export default function NotFound() {
  return (
    <PublicFrame>
      <AccessDenied reason="not-found" />
    </PublicFrame>
  );
}
