import { PageIntro } from "@/app/page-intro";
import { Bar, Loading } from "@/app/skeleton";
import "./demo.css";

// Shown at once on a move to the demo while its panes load from Medevio.

const PANES = [
  "Kalendář kliniky",
  "Co rozšíření udělalo",
  "Pacienti s nabídkou",
];

export default function DemoLoading() {
  return (
    <main className="demo">
      <header className="demo-header">
        <PageIntro part="demo" />
        <Bar width="110px" height={42} />
      </header>
      <Loading>
        <div className="demo-grid">
          {PANES.map((title) => (
            <section key={title} className="pane">
              <h2>{title}</h2>
              <Bar width="70%" />
              {[0, 1, 2, 3, 4].map((i) => (
                <Bar key={i} height={48} />
              ))}
            </section>
          ))}
        </div>
      </Loading>
    </main>
  );
}
