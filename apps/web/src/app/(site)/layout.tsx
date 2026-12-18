import { SiteMotion } from "@/components/site/motion";
import { SiteLight } from "@/components/site/site-light";
import { VisitPing } from "@/components/site/visit-ping";

/** The public website: always light, never themed. */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteLight />
      <SiteMotion />
      <VisitPing />
      {children}
    </>
  );
}
