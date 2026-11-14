"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { ErrorList, Field, Page, Spinner, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { isAdmin, useSession } from "@/lib/session";
import type { Bus, Paged } from "@/lib/types";

export default function Buses() {
  const { t, num } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const admin = isAdmin(useSession());
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ number: "", registrationNumber: "", operatorName: "", rows: "10", columns: "4" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const q = useQuery({ queryKey: ["buses", search], queryFn: () => api.get<Paged<Bus>>("/buses", { search, pageSize: 100 }) });
  const create = useMutation({
    mutationFn: () => api.post<Bus>("/buses", { ...form, rows: Number(form.rows), columns: Number(form.columns), defaultSeatClass: 0 }),
    onSuccess: () => { toast.show("ok", t("common.save")); setForm({ number: "", registrationNumber: "", operatorName: "", rows: "10", columns: "4" }); qc.invalidateQueries({ queryKey: ["buses"] }); },
  });
  const toggle = useMutation({
    mutationFn: (b: Bus) => api.patch(`/buses/${b.id}/status`, { isActive: !b.isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["buses"] }),
  });

  return (
    <Page wide>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="display text-4xl">{t("admin.buses")}</h1>
        <label className="field w-full max-w-xs"><span className="sr-only">{t("admin.search")}</span><input type="search" placeholder={t("admin.search")} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <section>
          {q.isLoading ? <Spinner /> : q.error ? <ErrorList error={q.error} /> : (
            <ul className="space-y-3">
              {q.data!.items.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-line bg-paper px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="display text-xl">{b.number} <span className="text-base font-normal text-ink-soft">{b.registrationNumber}</span></p>
                    <p className="text-ink-soft">{b.operatorName} · {num(b.totalSeats)}</p>
                  </div>
                  <span className={`rounded-full px-3 py-0.5 text-sm font-semibold ${b.isActive ? "bg-padma-soft text-padma" : "bg-mist-deep text-ink-soft"}`}>{b.isActive ? t("admin.active") : t("admin.inactive")}</span>
                  <Link className="btn btn-primary !min-h-10" href={`/admin/buses/${b.id}/ticket`}>{t("admin.designer")}</Link>
                  {admin && <button className="btn btn-ghost !min-h-10" onClick={() => toggle.mutate(b)}>{b.isActive ? t("admin.inactive") : t("admin.active")}</button>}
                </li>
              ))}
            </ul>
          )}
        </section>

        {admin && (
          <form className="h-fit space-y-3 rounded-2xl border border-line bg-paper p-5" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
            <h2 className="display text-2xl">{t("admin.addBus")}</h2>
            <Field label={t("admin.number")} value={form.number} onChange={set("number")} required maxLength={30} />
            <Field label={t("admin.registration")} value={form.registrationNumber} onChange={set("registrationNumber")} required maxLength={30} />
            <Field label={t("admin.operator")} value={form.operatorName} onChange={set("operatorName")} required maxLength={150} />
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("admin.rows")} type="number" min={1} max={26} value={form.rows} onChange={set("rows")} required />
              <Field label={t("admin.columns")} type="number" min={1} max={10} value={form.columns} onChange={set("columns")} required />
            </div>
            <ErrorList error={create.error} />
            <button className="btn btn-primary w-full" disabled={create.isPending}>{t("common.save")}</button>
          </form>
        )}
      </div>
    </Page>
  );
}
