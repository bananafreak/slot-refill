import { PageIntro } from "@/app/page-intro";
import { Bar, Loading } from "@/app/skeleton";
import { ClinicTabs } from "./clinic-tabs";

// Shown at once on a move to the clinic while its numbers load from Medevio.

export default function ClinicLoading() {
  return (
    <main className="overview">
      <header className="overview-header">
        <ClinicTabs current="overview" />
        <PageIntro part="clinic" />
        <Loading>
          <div className="skeleton-row">
            <Bar width="60px" height={40} />
            <Bar width="140px" height={40} />
            <Bar width="420px" height={40} />
          </div>
        </Loading>
      </header>
      <div className="skeleton-row">
        <Bar width="240px" />
      </div>
      <div className="tiles">
        {[0, 1, 2, 3].map((i) => (
          <Bar key={i} height={132} />
        ))}
      </div>
      <div className="tiles">
        {[0, 1, 2].map((i) => (
          <Bar key={i} height={116} />
        ))}
      </div>
      {[0, 1, 2, 3].map((i) => (
        <Bar key={i} height={56} />
      ))}
    </main>
  );
}
