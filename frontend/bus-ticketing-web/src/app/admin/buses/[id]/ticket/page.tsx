"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ErrorList, Page, Spinner, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useHubEvent } from "@/lib/realtime";
import { FIELD_SAMPLES, move, patch, pointerToPercent, withAllFields } from "@/lib/ticket-layout";
import type { Bus, FieldKey, FieldPlacement, TicketTemplate } from "@/lib/types";

export default function TicketDesigner() {
  const { id } = useParams<{ id: string }>();
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();

  const bus = useQuery({ queryKey: ["bus", id], queryFn: () => api.get<Bus>(`/buses/${id}`) });
  const tpl = useQuery({ queryKey: ["template", id], queryFn: () => api.get<TicketTemplate>(`/buses/${id}/ticket-template`) });
  const image = useQuery({
    queryKey: ["template-image", id, tpl.data?.revision],
    enabled: !!tpl.data?.hasTemplate,
    queryFn: async () => URL.createObjectURL(await api.blob(`/buses/${id}/ticket-template/image`)),
    staleTime: Infinity,
  });
  const [preview, setPreview] = useState<string | null>(null);

  const [fields, setFields] = useState<FieldPlacement[]>([]);
  const [selected, setSelected] = useState<FieldKey>("passengerName");
  const [dirty, setDirty] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ key: FieldKey; grab: { x: number; y: number } } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Take the server layout unless the admin is mid-edit; another admin's change is merged only when clean.
  useEffect(() => { if (tpl.data && !dirty) setFields(withAllFields(tpl.data.fields)); }, [tpl.data, dirty]);
  useHubEvent("ticketTemplateChanged", (e) => { if (e.busId === id) qc.invalidateQueries({ queryKey: ["template", id] }); });
  useEffect(() => () => { if (image.data) URL.revokeObjectURL(image.data); }, [image.data]);

  const refresh = () => { setDirty(false); qc.invalidateQueries({ queryKey: ["template", id] }); };

  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      form.append("layout", JSON.stringify(fields.filter((f) => f.visible)));
      return api.upload<TicketTemplate>(`/buses/${id}/ticket-template`, form);
    },
    onSuccess: () => { toast.show("ok", t("admin.saved")); refresh(); },
  });
  const save = useMutation({
    mutationFn: () => api.put<TicketTemplate>(`/buses/${id}/ticket-template/layout`, { fields: fields.filter((f) => f.visible) }),
    onSuccess: () => { toast.show("ok", t("admin.saved")); refresh(); },
  });
  const remove = useMutation({
    mutationFn: () => api.del(`/buses/${id}/ticket-template`),
    onSuccess: () => { toast.show("ok", t("admin.removed")); refresh(); },
  });
  const showPreview = useMutation({ mutationFn: () => api.text(`/buses/${id}/ticket-template/preview`), onSuccess: setPreview });

  const onPointerDown = (e: React.PointerEvent, key: FieldKey) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    drag.current = { key, grab: { x: e.clientX - r.left, y: e.clientY - r.top } };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelected(key);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || !stage.current) return;
    const { x, y } = pointerToPercent(e.clientX, e.clientY, stage.current.getBoundingClientRect(), drag.current.grab);
    setFields((f) => move(f, drag.current!.key, x, y));
    setDirty(true);
  };
  const edit = (change: Partial<FieldPlacement>) => { setFields((f) => patch(f, selected, change)); setDirty(true); };
  // Keyboard alternative to dragging so placement works without a pointer.
  const nudge = (e: React.KeyboardEvent, key: FieldKey) => {
    const step = e.shiftKey ? 5 : 0.5;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const delta = d[e.key];
    if (!delta) return;
    e.preventDefault();
    const f = fields.find((x) => x.key === key)!;
    setFields((all) => move(all, key, Math.min(100, Math.max(0, f.x + delta[0])), Math.min(100, Math.max(0, f.y + delta[1]))));
    setDirty(true);
  };

  if (bus.isLoading || tpl.isLoading) return <Spinner />;
  const current = fields.find((f) => f.key === selected);
  const hasTemplate = !!tpl.data?.hasTemplate;
  const busy = upload.isPending || save.isPending || remove.isPending;

  return (
    <Page wide>
      <Link href="/admin/buses" className="text-padma underline">{t("admin.buses")}</Link>
      <h1 className="display mt-2 text-4xl">{t("admin.designer")} · {bus.data?.number}</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">{t("admin.designerHelp")}</p>

      <input ref={fileInput} type="file" hidden accept="image/png,image/jpeg,image/webp"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div>
          {hasTemplate && image.data ? (
            <div ref={stage} className="relative select-none overflow-hidden rounded-xl border border-line bg-white" style={{ containerType: "inline-size", touchAction: "none" }}
              onPointerMove={onPointerMove} onPointerUp={() => (drag.current = null)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.data} alt="" draggable={false} className="block h-auto w-full" />
              {fields.filter((f) => f.visible).map((f) => (
                <button key={f.key} type="button" aria-label={`${f.key}: ${f.x}%, ${f.y}%`} aria-pressed={selected === f.key}
                  onPointerDown={(e) => onPointerDown(e, f.key)} onKeyDown={(e) => nudge(e, f.key)} onFocus={() => setSelected(f.key)}
                  className={`absolute cursor-grab whitespace-nowrap rounded-sm leading-none outline-dashed outline-2 outline-offset-2 active:cursor-grabbing ${selected === f.key ? "outline-marigold bg-marigold/20" : "outline-padma/50"}`}
                  style={f.key === "qr"
                    ? { left: `${f.x}%`, top: `${f.y}%`, width: `${f.fontSize}%`, aspectRatio: "1", display: "grid", placeItems: "center", background: "#fff8", color: "#111", fontWeight: 700 }
                    : { left: `${f.x}%`, top: `${f.y}%`, fontSize: `${f.fontSize}cqw`, color: f.color, fontWeight: f.bold ? 700 : 400 }}>
                  {FIELD_SAMPLES[f.key]}
                </button>
              ))}
            </div>
          ) : (
            <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) upload.mutate(f); }}
              className="grid min-h-72 w-full place-items-center rounded-2xl border-2 border-dashed border-padma bg-paper p-8 text-center hover:bg-padma-soft">
              <span><span className="display block text-2xl">{t("admin.noTemplate")}</span><span className="mt-2 block text-ink-soft">{t("admin.upload")} · {t("admin.dropHint")}</span></span>
            </button>
          )}
          <div className="mt-4"><ErrorList error={upload.error ?? save.error ?? remove.error ?? showPreview.error} /></div>
        </div>

        <aside className="space-y-5 rounded-2xl border border-line bg-paper p-5">
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary !min-h-10" onClick={() => fileInput.current?.click()} disabled={busy}>{hasTemplate ? t("admin.replace") : t("admin.upload")}</button>
            {hasTemplate && <button className="btn btn-accent !min-h-10" onClick={() => save.mutate()} disabled={busy || !dirty}>{t("admin.save")}</button>}
          </div>

          {hasTemplate && (
            <>
              <fieldset>
                <legend className="mb-2 font-semibold">{t("admin.designer")}</legend>
                <ul className="space-y-1">
                  {fields.map((f) => (
                    <li key={f.key} className="flex items-center gap-2">
                      <input id={`v-${f.key}`} type="checkbox" checked={f.visible} onChange={(e) => { setFields((all) => patch(all, f.key, { visible: e.target.checked })); setSelected(f.key); setDirty(true); }} className="size-5 accent-[#0b4f47]" />
                      <label htmlFor={`v-${f.key}`} className={`flex-1 cursor-pointer rounded px-2 py-0.5 ${selected === f.key ? "bg-marigold/30" : ""}`} onClick={() => setSelected(f.key)}>{FIELD_SAMPLES[f.key]}</label>
                    </li>
                  ))}
                </ul>
              </fieldset>

              {current?.visible && (
                <div className="space-y-3 border-t border-dashed border-line pt-4">
                  <label className="field"><span>{current.key === "qr" ? "Size %" : "Size"}</span>
                    <input type="range" min={current.key === "qr" ? 5 : 1} max={current.key === "qr" ? 40 : 8} step={0.1} value={current.fontSize} onChange={(e) => edit({ fontSize: Number(e.target.value) })} /></label>
                  {current.key !== "qr" && (
                    <div className="flex items-center gap-4">
                      <label className="field flex items-center gap-2"><span className="!mb-0">Colour</span><input type="color" className="!h-9 !w-12 !p-0" value={current.color} onChange={(e) => edit({ color: e.target.value })} /></label>
                      <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-[#0b4f47]" checked={current.bold} onChange={(e) => edit({ bold: e.target.checked })} />Bold</label>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2 border-t border-dashed border-line pt-4">
                <button className="btn btn-ghost !min-h-10" onClick={() => showPreview.mutate()} disabled={busy || dirty}>{t("admin.preview")}</button>
                <button className="btn btn-ghost !min-h-10 !border-hibiscus !text-hibiscus" onClick={() => remove.mutate()} disabled={busy}>{t("admin.remove")}</button>
              </div>
              {dirty && <p className="text-sm text-ink-soft">{t("admin.save")}…</p>}
            </>
          )}
        </aside>
      </div>

      {preview && (
        <section className="mt-8">
          <div className="mb-2 flex items-center justify-between"><h2 className="display text-2xl">{t("admin.preview")}</h2><button className="btn btn-ghost !min-h-10" onClick={() => setPreview(null)}>{t("common.close")}</button></div>
          <iframe title={t("admin.preview")} srcDoc={preview} sandbox="allow-same-origin" className="h-[34rem] w-full rounded-xl border border-line bg-white" />
        </section>
      )}
    </Page>
  );
}
