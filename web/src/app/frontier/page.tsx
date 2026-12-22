import type { Metadata } from "next";
import Link from "next/link";

import { FrontierMap } from "@/components/charts/FrontierMap";
import { Card, InfoNote, PageHeader } from "@/components/ui";
import { field, labNames, meta, ownership, rankedLabs } from "@/lib/data";
import { fmtDate } from "@/lib/format";

export const metadata: Metadata = { title: "Capability map" };

export default function FrontierPage() {
  const ranked = rankedLabs();
  const cm = meta.cost_model;
  return (
    <div>
      <PageHeader title="Capability and cost map" note={fmtDate(field.date)}>
        Each active release is drawn as a curve through its reasoning-effort settings. The stepped line is the Pareto frontier of the
        field; the strip below the chart shows which lab reaches each capability level at the lowest cost. The horizontal axis is the
        blended cost index used by the rankings; cost per task and plan prices are on{" "}
        <Link href="/cost/" className="text-ink underline decoration-rule underline-offset-4 hover:decoration-ink">Costs and plans</Link>.
      </PageHeader>
      <Card title="Intelligence Index vs. cost index" icon="map" hue="blue" subtitle="Logarithmic cost scale; higher and further left is better">
        <FrontierMap releases={field.releases} names={labNames()} choices={ranked} initial={ranked.slice(0, 3)} ownership={ownership.levels} />
        <InfoNote>
          Cost index = geometric mean of Artificial Analysis&apos;s cost to run the Intelligence Index (per task) and the blended 3:1 price
          per 1M tokens. Where cost per task isn&apos;t published it is estimated (log cost/task ≈ {cm.intercept} + {cm.log_price}·log price +{" "}
          {cm.intelligence}·intelligence + {cm.reasoning}·reasoning; n = {cm.n}). Estimated index scores are marked *.
        </InfoNote>
      </Card>
    </div>
  );
}
