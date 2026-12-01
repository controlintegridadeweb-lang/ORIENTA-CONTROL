"use client";

import { SegmentedTabs } from "@/shared/ui/components/segmented-tabs";
import {
  OverviewBlockTitle,
  overviewStack,
} from "@/features/improvement-management/recommendations/components/hub/overview-section-primitives";

export type MonitoringScope = "general" | "action";

type Props = {
  value: MonitoringScope;
  onChange: (scope: MonitoringScope) => void;
};

export function MonitoringScopeSwitch({ value, onChange }: Props) {
  return (
    <section aria-labelledby="monitoring-scope-heading" className={overviewStack}>
      <OverviewBlockTitle
        id="monitoring-scope-heading"
        title="Monitoramento"
        description="Escolha o recorte. Geral reúne todas as ações. Específica abre o acompanhamento de uma."
      />
      <SegmentedTabs
        aria-label="Recorte do monitoramento"
        value={value}
        onChange={onChange}
        items={[
          { id: "general", label: "Geral" },
          { id: "action", label: "Específica" },
        ]}
      />
    </section>
  );
}
