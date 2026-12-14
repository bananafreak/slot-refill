import { PageIntro } from "@/app/page-intro";
import { Bar, Loading } from "@/app/skeleton";
import { ClinicTabs } from "../clinic-tabs";

// Shown at once on a move to the settings tab while the request types load from Medevio.

export default function ClinicSettingsLoading() {
  return (
    <main className="overview">
      <ClinicTabs current="settings" />
      <PageIntro part="clinic-settings" />
      <Loading>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Bar key={i} height={44} />
        ))}
      </Loading>
    </main>
  );
}
