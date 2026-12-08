import { BellRing, Building2, ClipboardList, FileBarChart, FileCheck, Landmark, Lightbulb, Users } from "lucide-react";
import { adminQueueSegmentHref } from "@/features/admin";
import {
  countActiveForms,
  loadDashboardFormCompletion,
  countPendingEvidencesGlobal,
  countOrganizationsWithRegisteredActionsGlobal,
  countRecommendationsGlobal,
  countOrganizationsGlobal,
  countProfiles,
  countMonitoringReportsGenerated,
  getAutomationQueueHealth,
} from "@/features/dashboard/queries";
import { DashboardFormCompletionCard } from "@/features/dashboard/components/dashboard-form-completion-card";
import { MetricCard } from "@/shared/ui/components/metric-card";
import { layout, typography } from "@/shared/layout/design-system";

/** KPIs globais do único administrador da plataforma. */
export async function AdminDashboardKpisSection() {
  const [
    activeForms,
    pendingEvidences,
    recommendationsCount,
    organizationsWithActions,
    profilesCount,
    organizationsCount,
    reportsCount,
    queueHealth,
    formCompletion,
  ] = await Promise.all([
      countActiveForms(),
      countPendingEvidencesGlobal(),
      countRecommendationsGlobal(),
      countOrganizationsWithRegisteredActionsGlobal(),
      countProfiles(),
      countOrganizationsGlobal(),
      countMonitoringReportsGenerated(),
      getAutomationQueueHealth(),
      loadDashboardFormCompletion(),
    ]);

  const queueScope = { globalView: true, organizationId: "" };
  const hrefForms = adminQueueSegmentHref("formularios", queueScope, { state: "published" });
  const hrefEvidenciasPending = adminQueueSegmentHref("evidencias", queueScope, {
    status: "submitted",
  });
  const hrefRecomendacoes = adminQueueSegmentHref("recomendacoes", queueScope, {});
  const hrefOrgaosComAcao = adminQueueSegmentHref("plano-acao", queueScope, {
    layout: "organization",
  });

  return (
    <>
      <section className={layout.sectionStack}>
        <h2 className={typography.sectionTitle}>Visão geral</h2>
        <div className={layout.kpiGrid4}>
          <MetricCard
            label="Formulários ativos"
            value={activeForms}
            icon={ClipboardList}
            variant="info"
            secondary={activeForms === 0 ? "Nenhum formulário publicado" : undefined}
            htmlTitle="Formulários publicados e em uso (exclui rascunhos, encerrados e arquivados)."
            href={hrefForms}
            ctaLabel="Abrir formulários"
          />
          <MetricCard
            label="Evidências aguardando validação"
            value={pendingEvidences}
            icon={FileCheck}
            variant="warning"
            secondary={
              pendingEvidences === 0
                ? undefined
                : `${pendingEvidences} ${pendingEvidences === 1 ? "precisa" : "precisam"} de revisão`
            }
            htmlTitle={pendingEvidences === 0 ? "Nada aguardando validação." : undefined}
            href={hrefEvidenciasPending}
            ctaLabel="Ver fila de evidências"
          />
          <div className="col-span-full">
            <DashboardFormCompletionCard
              forms={formCompletion.forms}
              organizations={formCompletion.organizations}
              initialCount={formCompletion.organizationCount}
            />
          </div>
          <MetricCard
            label="Recomendações"
            value={recommendationsCount}
            icon={Lightbulb}
            variant="info"
            secondary={recommendationsCount === 0 ? undefined : "Geradas pela análise do diagnóstico"}
            htmlTitle={recommendationsCount === 0 ? "Ainda não há recomendações." : undefined}
            href={hrefRecomendacoes}
            ctaLabel="Ver recomendações"
          />
          <MetricCard
            label="Órgãos com ação cadastrada"
            value={organizationsWithActions}
            icon={Building2}
            variant="info"
            secondary={
              organizationsWithActions === 0
                ? undefined
                : "Com pelo menos uma ação no plano"
            }
            htmlTitle={
              organizationsWithActions === 0
                ? "Nenhum órgão cadastrou ações."
                : "Órgãos que já cadastraram ao menos uma ação, em qualquer situação."
            }
            href={hrefOrgaosComAcao}
            ctaLabel="Ver órgãos com ações"
          />
        </div>
      </section>

      <section className={layout.sectionStack}>
        <h2 className={typography.sectionTitle}>Sistema</h2>
        <div className={layout.kpiGrid4}>
          <MetricCard
            label="Usuários cadastrados"
            value={profilesCount}
            icon={Users}
            variant="neutral"
            secondary={profilesCount === 0 ? undefined : "Com acesso à plataforma"}
            htmlTitle="Total de perfis na tabela de usuários."
            href="/admin/usuarios"
            ctaLabel="Gerenciar usuários"
          />
          <MetricCard
            label="Órgãos cadastrados"
            value={organizationsCount}
            icon={Landmark}
            variant="neutral"
            secondary={organizationsCount === 0 ? "Nenhum órgão cadastrado" : "No cadastro do sistema"}
            htmlTitle="Total de organizações cadastradas, o mesmo da tela de organizações."
            href="/admin/organizacoes"
            ctaLabel="Ver órgãos"
          />
          <MetricCard
            label="Relatórios de monitoramento gerados"
            value={reportsCount}
            icon={FileBarChart}
            variant="info"
            secondary={
              reportsCount === 0
                ? "Nenhum relatório de monitoramento emitido."
                : "Anuais e bimestrais já emitidos."
            }
            htmlTitle="Emissão mais recente de cada relatório anual e de cada bimestre no catálogo de monitoramento."
            href="/admin/relatorios"
            ctaLabel="Abrir relatórios"
          />
          <MetricCard
            label="Notificações em fila"
            value={queueHealth.pendingNotifications + queueHealth.processingNotifications}
            icon={BellRing}
            variant={queueHealth.failedNotifications > 0 ? "danger" : queueHealth.pendingNotifications > 0 ? "warning" : "success"}
            status={queueHealth.failedNotifications > 0 ? "critical" : queueHealth.pendingNotifications > 0 ? "attention" : "ok"}
            statusLabel={queueHealth.failedNotifications > 0 ? `${queueHealth.failedNotifications} com falha` : undefined}
            secondary={
              queueHealth.pendingNotifications === 0
                ? "Nenhuma notificação aguardando envio."
                : `${queueHealth.pendingNotifications} aguardando envio.`
            }
            className="bg-slate-50/70 shadow-none"
          />
        </div>
      </section>
    </>
  );
}
