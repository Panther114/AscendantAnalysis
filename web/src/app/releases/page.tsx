import type { Metadata } from "next";
import { Suspense } from "react";

import { ReleaseExplorer } from "@/components/ReleaseExplorer";
import { InfoNote, MoreLink, PageHeader } from "@/components/ui";
import { history, labNames, meta, rankedLabs, releases } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { releaseHistory } from "@/lib/release-history";

export const metadata: Metadata = { title: "Releases" };

export default function ReleasesPage() {
  const records = releaseHistory(releases, labNames(), rankedLabs(), meta.snapshot_date);

  return (
    <div>
      <PageHeader title="Model releases and their impact" note={fmtDate(meta.snapshot_date)}>
        Every recorded release with the change it made to its lab&apos;s health on launch day. Releases a lab ships on the same day are
        measured separately.
      </PageHeader>
      <Suspense fallback={<p className="py-8 text-sm text-ink-2">Loading releases…</p>}>
        <ReleaseExplorer records={records} today={meta.snapshot_date} />
      </Suspense>
      <InfoNote>
        Impact compares launch day with and without the release. When a lab ships several models at once, the overlap between them is
        divided evenly, so the impacts of one day add up to the combined effect; &ldquo;If released alone&rdquo; gives the effect without
        that overlap. A lab&apos;s first ranked release is counted from zero and is therefore large. Effect on rivals is the total health
        change of all other ranked labs. Health is taken before the cap at 100. Releases before {fmtDate(history.dates[0])} and
        releases of unranked labs have no impact figure. <MoreLink href="/methodology/#release-impact">Calculation</MoreLink>
      </InfoNote>
    </div>
  );
}
