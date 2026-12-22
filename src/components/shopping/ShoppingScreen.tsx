"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { Bento } from "@/components/ui/Extras";
import { Segmented } from "@/components/ui/Segmented";
import { ChipToggle } from "@/components/ui/Controls";
import { Icon } from "@/components/ui/Icon";
import { NumberTicker } from "@/components/ui/NumberTicker";
import { useToast } from "@/components/ui/Toast";
import { SwipeRow } from "./SwipeRow";
import { baseAisle, shoppingText } from "@/engine/shopping";
import { classify, type Habit, normalize } from "@/engine/extras";
import { fr } from "@/i18n/fr";
import { FEATURES } from "@/lib/features";
import { drainQueue, enqueue, loadQueue, type NewItem, type QueuedOp, saveQueue } from "@/lib/offline-queue";
import { useHouseholdEvents } from "@/lib/use-household-events";
import { applyShoppingOp, listShoppingItems } from "@/server/actions/shopping-sync";
import { useRouter } from "next/navigation";
import { recordWeekEvent } from "@/server/actions/events";
import {
  clearShoppingIssue,
  trackReviewCompleted,
  confirmCoverage,
  recordPurchase,
  reportShoppingIssue,
  setPurchasedTotal,
} from "@/server/actions/purchases";
import { reviewSummary } from "@/engine/purchases";
import type { PurchaseLine } from "@/server/purchases-view";
import { AdaptationPanel, type AdaptationHistoryItem } from "./AdaptationPanel";
import { AddExtras, type OnList } from "./AddExtras";
import { type PreparationItem, type TransferChoice, WeekOpsPanel } from "./WeekOpsPanel";
import { Card } from "@/components/ui/Card";
import { EmptyState, PageHeader } from "@/components/ui/Layout";
import { nb } from "@/lib/typography";

const t = fr.shopping;
const tp = fr.purchases;

type Item = {
  id: string;
  source: "menu" | "pantry_check" | "manual";
  ingredient_key: string | null;
  label: string | null;
  qty_text: string | null;
  aisle: string;
  checked: boolean;
  added_by: string | null;
  updated_at: string;
};

/**
 * Liste de courses (§8.3) : temps réel (flux SSE de /api/realtime, moins de 2 s), coches article par article,
 * hors ligne avec file rejouée au retour du réseau.
 */
export function ShoppingScreen({
  householdId,
  weekId,
  title,
  userId,
  initialItems,
  ingredientLabels,
  aisles,
  names,
  baseUsed,
  habits,
  exportFormat,
  purchases,
  canWrite,
  adaptationHistory,
  preparations,
  transfers,
  otherWeeks,
  tip,
}: {
  /** Bulle de la prise en main, ancrée sur la progression de la liste. */
  tip?: React.ReactNode;
  preparations: PreparationItem[];
  transfers: TransferChoice[];
  otherWeeks: { id: string; label: string }[];
  adaptationHistory: AdaptationHistoryItem[];
  purchases: { lines: Record<string, PurchaseLine>; revision: number } | null;
  canWrite: boolean;
  householdId: string;
  weekId: string;
  title: string;
  userId: string;
  initialItems: Item[];
  ingredientLabels: Record<string, string>;
  aisles: { key: string; label: string }[];
  names: Record<string, string>;
  baseUsed: { key: string; label: string; qty: string }[];
  /** Articles déjà ajoutés à la main par le foyer, les plus fréquents d'abord, avec leur dernier rayon. */
  habits: Habit[];
  exportFormat: "text" | "checklist";
}) {
  const toast = useToast();
  const [items, setItems] = useState<Map<string, Item>>(() => new Map(initialItems.map((i) => [i.id, i])));
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const router = useRouter();
  const hasPurchases = purchases !== null;
  const [editing, setEditing] = useState<string | null>(null);
  const [mode, setMode] = useState<"total" | "add">("total");
  const [pQty, setPQty] = useState("");
  const [pUnit, setPUnit] = useState("g");
  const [busy, setBusy] = useState(false);
  const [issueFor, setIssueFor] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "todo" | "done">("all");
  const [openRows, setOpenRows] = useState<Set<string>>(() => new Set());
  const queue = useRef<QueuedOp[]>([]);
  const flushing = useRef(false);
  const checkedSent = useRef(false);
  // Doherty : la coche est déjà affichée ; si le serveur refuse, on relit la liste (annule) et on le dit.
  const onDropped = useRef<() => void>(() => {});

  const apply = useCallback(
    (op: QueuedOp) => {
      setItems((prev) => {
        const next = new Map(prev);
        if (op.op === "check") {
          const it = next.get(op.id);
          if (it) next.set(op.id, { ...it, checked: op.checked });
        } else if (op.op === "delete") next.delete(op.id);
        else if (op.op === "edit") {
          const it = next.get(op.id);
          if (it) next.set(op.id, { ...it, ...op.patch });
        } else
          next.set(op.item.id, {
            ...op.item,
            checked: false,
            added_by: userId,
            updated_at: new Date().toISOString(),
          });
        return next;
      });
    },
    [userId],
  );

  const send = useCallback(async (op: QueuedOp) => {
    // Une erreur de droits ou de données n'est pas rejouée ; seule une coupure réseau (l'appel échoue) garde l'opération.
    return applyShoppingOp(op).catch(() => "failed" as const);
  }, []);

  const flush = useCallback(async () => {
    if (flushing.current || !navigator.onLine) return;
    flushing.current = true;
    let dropped = false;
    try {
      ({ dropped } = await drainQueue(() => queue.current, send, (rest) => {
        queue.current = rest;
        saveQueue(weekId, rest);
        setPending(rest.length);
      }));
    } finally {
      flushing.current = false;
    }
    // Une seule relecture et un seul toast pour toute une série de refus, une fois la file à jour.
    if (dropped) onDropped.current();
  }, [send, weekId]);

  const run = useCallback(
    (op: QueuedOp) => {
      // Écriture hors ligne REPORTÉE (SPEC_JANVIER) : la liste reste consultable, les modifications attendent le réseau.
      if (!FEATURES.offlineWrites && !navigator.onLine) return toast(t.offlineReadOnly, "error");
      if (op.op === "check" && op.checked && !checkedSent.current) {
        checkedSent.current = true;
        void recordWeekEvent("shopping_checked", weekId);
      }
      apply(op);
      queue.current = enqueue(queue.current, op);
      saveQueue(weekId, queue.current);
      setPending(queue.current.length);
      void flush();
    },
    [apply, flush, weekId, toast],
  );

  // Relit la liste (changement signalé, coupure, reconnexion du flux) ; les coches locales encore en attente
  // restent prioritaires. Les relectures demandées en rafale sont regroupées.
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refresh = useCallback(async () => {
    const data = await listShoppingItems(weekId).catch(() => null);
    if (!data) return false;
    setItems(() => {
      const next = new Map(data.map((row) => [row.id, row as Item]));
      for (const op of queue.current) {
        if (op.op === "check" && next.has(op.id))
          next.set(op.id, { ...next.get(op.id)!, checked: op.checked });
        if (op.op === "delete") next.delete(op.id);
        if (op.op === "edit" && next.has(op.id)) next.set(op.id, { ...next.get(op.id)!, ...op.patch });
        if (op.op === "add" && !next.has(op.item.id)) {
          next.set(op.item.id, { ...op.item, checked: false, added_by: userId, updated_at: "" });
        }
      }
      return next;
    });
    return true;
  }, [weekId, userId]);
  useEffect(() => {
    onDropped.current = () => {
      // Le retour à l'état précédent n'est affirmé que si la relecture a réussi.
      void refresh().then((ok) => toast(ok ? t.syncFailed : t.syncFailedNoRefresh, "error"));
    };
  }, [refresh, toast]);
  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => void refresh(), 150);
  }, [refresh]);

  // Temps réel : articles de la semaine, et achats ou signalements du foyer (relus par le serveur).
  useHouseholdEvents(
    householdId,
    (change) => {
      if (change.table === "shopping_items" && change.weekId === weekId) scheduleRefresh();
      else if (hasPurchases && (change.table === "purchase_events" || change.table === "shopping_issues"))
        router.refresh();
    },
    scheduleRefresh,
  );

  // File laissée par une visite précédente hors ligne, état réseau.
  useEffect(() => {
    queue.current = loadQueue(weekId);
    queue.current.forEach(apply);
    setPending(queue.current.length);
    setOnline(navigator.onLine);
    const up = async () => {
      setOnline(true);
      await flush();
      await refresh();
    };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    void flush();
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [weekId, apply, flush, refresh]);

  const list = [...items.values()];
  const visible = list;
  const done = visible.filter((i) => i.checked).length;
  const nameOf = (i: Item) =>
    i.ingredient_key ? (ingredientLabels[i.ingredient_key] ?? i.label ?? i.ingredient_key) : (i.label ?? "");
  const groups = [...aisles, { key: "divers", label: t.other }]
    .filter((a, idx, arr) => arr.findIndex((x) => x.key === a.key) === idx)
    .map((a) => ({
      ...a,
      items: visible
        .filter((i) => i.aisle === a.key || (a.key === "divers" && !aisles.some((x) => x.key === i.aisle)))
        .sort((x, y) => Number(x.checked) - Number(y.checked) || nameOf(x).localeCompare(nameOf(y), "fr")),
    }))
    .filter((g) => g.items.length);

  const savePurchase = async (key: string, line: PurchaseLine) => {
    const qty = Number(pQty.replace(",", "."));
    if (!online) return toast(tp.offlineReadOnly, "error");
    if (!Number.isFinite(qty) || pQty.trim() === "") return toast(tp.INVALID_QUANTITY, "error");
    setBusy(true);
    const act = mode === "total" ? setPurchasedTotal : recordPurchase;
    const res = await act({
      weekId,
      ingredient: key,
      qty,
      unit: pUnit as never,
      expectedRevision: purchases?.revision,
      opKey: crypto.randomUUID(),
    });
    setBusy(false);
    if (!res.ok) {
      toast(res.error, "error");
      // Révision périmée : on recharge l'état avant de laisser réessayer.
      router.refresh();
      return;
    }
    toast(res.data.message);
    setEditing(null);
    setPQty("");
    void line;
    router.refresh();
  };

  /**
   * Coche d'une ligne gérée (§8.1) : une coche vaut « acheté ». Sans achat enregistré, elle enregistre la
   * quantité suggérée quand elle est fiable ; sinon elle ouvre la saisie et ne crée aucune quantité supposée.
   */
  const onCheck = async (i: Item, checked: boolean) => {
    const key = i.ingredient_key;
    const line = key ? purchases?.lines[key] : undefined;
    if (!purchases || !key || !line || !checked || !canWrite) return run({ op: "check", id: i.id, checked });
    if (line.bought !== null || line.status === "covered" || line.status === "surplus")
      return run({ op: "check", id: i.id, checked });
    if (line.suggestedQty === null) {
      setEditing(key);
      setMode("total");
      setPQty("");
      setPUnit(line.units[0]!);
      return;
    }
    if (!online) return toast(tp.offlineReadOnly, "error");
    const res = await recordPurchase({
      weekId,
      ingredient: key,
      qty: line.suggestedQty,
      unit: line.catalogUnit as never,
      expectedRevision: purchases.revision,
      opKey: crypto.randomUUID(),
    });
    if (!res.ok) {
      toast(res.error, "error");
      router.refresh();
      return;
    }
    run({ op: "check", id: i.id, checked: true });
    router.refresh();
  };

  const setIssue = async (key: string, decision: "open" | "search_elsewhere" | "no_more") => {
    if (!online) return toast(tp.offlineReadOnly, "error");
    const res = await reportShoppingIssue({ weekId, ingredient: key, decision });
    toast(res.ok ? res.data.message : res.error, res.ok ? undefined : "error");
    if (res.ok && decision === "open") setIssueFor(key);
    else setIssueFor(null);
    router.refresh();
  };

  const confirmAssez = async (key: string) => {
    if (!online) return toast(tp.offlineReadOnly, "error");
    const res = await confirmCoverage({ weekId, ingredient: key });
    toast(res.ok ? res.data.message : res.error, res.ok ? undefined : "error");
    router.refresh();
  };

  const clearIssue = async (key: string) => {
    const res = await clearShoppingIssue(weekId, key);
    toast(res.ok ? res.data.message : res.error, res.ok ? undefined : "error");
    setIssueFor(null);
    router.refresh();
  };

  /** Ajoute un article hors menu ; s'il est déjà sur la liste, le remet à prendre (et met à jour sa quantité). */
  const add = (name: string, quantity = "", aisle?: string) => {
    const clean = name.trim();
    if (!clean) return;
    // Déjà prévu pour le menu : pas de doublon ajouté à la main.
    if (list.some((i) => i.source !== "manual" && normalize(nameOf(i)) === normalize(clean))) return;
    const existing = list.find((i) => i.source === "manual" && normalize(i.label ?? "") === normalize(clean));
    if (existing) {
      if (existing.checked) run({ op: "check", id: existing.id, checked: false });
      if (quantity.trim() && quantity.trim() !== existing.qty_text)
        run({ op: "edit", id: existing.id, patch: { qty_text: quantity.trim() } });
      return;
    }
    const item: NewItem = {
      id: crypto.randomUUID(),
      household_id: householdId,
      week_id: weekId,
      source: "manual",
      ingredient_key: null,
      label: clean.charAt(0).toUpperCase() + clean.slice(1),
      qty_text: quantity.trim() || null,
      aisle: aisle ?? classify(clean, habits),
    };
    run({ op: "add", item });
  };

  const toggleBase = (b: { key: string; qty: string }) => {
    const row = list.find((i) => i.source === "pantry_check" && i.ingredient_key === b.key);
    if (row) run({ op: "delete", id: row.id });
    else
      run({
        op: "add",
        item: {
          id: crypto.randomUUID(),
          household_id: householdId,
          week_id: weekId,
          source: "pantry_check",
          ingredient_key: b.key,
          label: null,
          qty_text: b.qty || null,
          aisle: baseAisle(b.key),
        },
      });
  };

  const share = async () => {
    const { text, count } = shoppingText(
      title,
      visible.map((i) => ({
        aisle: i.aisle,
        text: [nameOf(i), i.qty_text].filter(Boolean).join(" "),
        checked: i.checked,
      })),
      aisles.map((a) => a.key),
      exportFormat === "checklist",
    );
    if (!count) return toast(t.nothingToShare);
    try {
      if (navigator.share) {
        await navigator.share({ title, text });
        return toast(t.shared(count));
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast(t.copied(count));
    } catch {
      toast(t.copyFailed, "error");
    }
  };

  const todoCount = visible.length - done;
  const shownGroups = groups
    .map((g) => ({
      ...g,
      all: g.items,
      items: g.items.filter((i) => (filter === "all" ? true : filter === "done" ? i.checked : !i.checked)),
    }))
    .filter((g) => g.items.length);
  const order = new Map(shownGroups.flatMap((g) => g.items).map((i, n) => [i.id, n]));
  const lineList = purchases ? Object.values(purchases.lines) : [];
  const toConfirmCount = lineList.filter((l) => l.status === "to_verify").length;
  const flaggedCount = lineList.filter((l) => l.issue).length;
  const readOnly = !online && !FEATURES.offlineWrites;
  // Ce qui est déjà sur la liste, menu compris (« Œufs » du menu n'est pas proposé une seconde fois).
  const onList = new Map<string, OnList>();
  for (const i of [...list].sort((a, b) => Number(a.source === "manual") - Number(b.source === "manual")))
    if (nameOf(i))
      onList.set(normalize(nameOf(i)), { id: i.id, checked: i.checked, manual: i.source === "manual" });
  const aisleName = (k: string) => aisles.find((a) => a.key === k)?.label ?? t.other;
  const moveItem = (i: Item, aisle: string) => {
    if (aisle === i.aisle) return;
    run({ op: "edit", id: i.id, patch: { aisle } });
    toast(t.moved(nameOf(i), aisleName(aisle)));
  };
  const toggleRow = (id: string) =>
    setOpenRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={t.kicker}
        title={fr.nav.shopping}
        actions={
          <button type="button" onClick={share} aria-label={t.share} className="iconbtn tone-banane">
            <Icon name="share" />
          </button>
        }
      />

      {(!online || pending > 0) && (
        <div
          role="status"
          data-testid="offline"
          className={`flex items-center gap-3 border-[length:var(--bw)] border-line p-3 ${online ? "tone-warning" : "tone-dark"}`}
        >
          <span aria-hidden="true" className="nb-flat tone-banane grid size-10 shrink-0 place-items-center">
            <Icon name="warning" />
          </span>
          <div className="min-w-0 flex-1">
            {!online && <p className="t-kicker text-[color:var(--banane)]">{t.offlineKicker}</p>}
            <p className="t-small font-bold">
              {online ? t.syncing(pending) : FEATURES.offlineWrites ? t.offline(pending) : t.offlineReadOnly}
            </p>
          </div>
        </div>
      )}

      <div className="grid items-start gap-5 min-[900px]:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        {/* Où j'en suis */}
        <aside className="flex flex-col gap-4 min-[900px]:col-start-1 min-[900px]:row-start-1">
          <Card as="div" className="tone-courses flex flex-col gap-3" aria-labelledby="where-title">
            <h2 id="where-title" className="t-label">
              {t.whereIAm}
            </h2>
            <p className="flex items-baseline gap-2">
              <span aria-hidden="true" className="mono text-[52px] leading-[.85] font-bold tracking-[-.04em]">
                <NumberTicker value={String(done)} />
              </span>
              <span className="t-ui mono" data-testid="shopping-progress">
                {/* Le grand chiffre à côté dit déjà le nombre d'articles cochés. */}
                <span className="sr-only">{done} </span>/ {t.items(visible.length)}
              </span>
            </p>
            <div
              role="progressbar"
              aria-label={t.progress(done, visible.length)}
              aria-valuemin={0}
              aria-valuemax={visible.length}
              aria-valuenow={done}
              className="bar"
            >
              <div
                className="bar-fill"
                style={{
                  width: `${visible.length ? (done / visible.length) * 100 : 0}%`,
                  background: "var(--nav)",
                }}
              />
            </div>
            {purchases && (
              <p className="t-small font-bold">{t.pointsSummary(toConfirmCount, flaggedCount)}</p>
            )}
            {purchases && (
              <Button
                type="button"
                className="w-full"
                aria-expanded={reviewOpen}
                onClick={() => {
                  if (!reviewOpen) {
                    const r = reviewSummary(
                      Object.entries(purchases.lines).map(([key, l]) => ({
                        key,
                        status: l.status,
                        issue: l.issue,
                      })),
                    );
                    void trackReviewCompleted(r.unresolved);
                  }
                  setReviewOpen((o) => !o);
                }}
              >
                <Icon name="check" />
                {reviewOpen ? tp.close : tp.review}
              </Button>
            )}
          </Card>
          {tip}
          {purchases && reviewOpen && (
            <div data-testid="review">
              <ReviewPanel
                lines={purchases.lines}
                nameOfKey={(k) => ingredientLabels[k] ?? names[k] ?? k}
                canAdapt={canWrite}
              />
            </div>
          )}
        </aside>

        {/* Liste */}
        <div className="flex min-w-0 flex-col gap-4 min-[900px]:col-start-2 min-[900px]:row-span-3 min-[900px]:row-start-1">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Segmented
              label={t.viewLabel}
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: t.all(visible.length) },
                { value: "todo", label: t.todo(todoCount) },
                { value: "done", label: t.done(done) },
              ]}
            />
            <a href="#ajouter" className="lnk t-ui inline-flex min-h-11 items-center min-[900px]:hidden">
              {t.extras.title}
            </a>
          </div>

          {visible.length > 0 && done === visible.length && (
            <EmptyState
              icon="check"
              title={fr.gettingStarted.empty.shoppingAllChecked.title}
              action={
                <LinkButton href="/session">{fr.gettingStarted.empty.shoppingAllChecked.action}</LinkButton>
              }
            >
              {fr.gettingStarted.empty.shoppingAllChecked.text}
            </EmptyState>
          )}

          {groups.length === 0 ? (
            <p className="muted">{t.empty}</p>
          ) : (
            <Card padding="none" as="div" className="flex flex-col overflow-hidden">
              {shownGroups.map((g, gi) => (
                <section key={g.key} aria-labelledby={`aisle-${g.key}`}>
                  <h2
                    id={`aisle-${g.key}`}
                    className={`t-kicker tone-chip flex items-center justify-between border-b-[length:var(--bw)] border-line px-3.5 py-2.5 ${gi > 0 ? "border-t-[length:var(--bw)]" : ""}`}
                  >
                    {g.label}
                    <span className="mono">
                      {g.all.filter((i) => i.checked).length}/{g.all.length}
                    </span>
                  </h2>
                  <ul className="stagger flex flex-col divide-y-[length:var(--bw)] divide-line px-3.5">
                    {g.items.map((i) => {
                      const key = i.ingredient_key;
                      const line = purchases && key ? purchases.lines[key] : undefined;
                      const name = nameOf(i);
                      const manual = i.source === "manual";
                      const isOpen = line
                        ? openRows.has(i.id) || editing === key || issueFor === key
                        : manual && openRows.has(i.id);
                      const sub = [
                        i.source === "manual"
                          ? i.added_by === userId
                            ? t.addedByYou
                            : i.added_by && names[i.added_by]
                              ? t.addedBy(names[i.added_by]!)
                              : null
                          : i.source === "pantry_check"
                            ? t.fromPantry
                            : null,
                      ]
                        .filter(Boolean)
                        .join(" · ");
                      // Petits écrans : la quantité passe sous le nom (une quantité longue chevauchait le nom).
                      const qtyOnly =
                        !line?.issue &&
                        line?.status !== "to_verify" &&
                        !(line?.status === "partial" && line.deficit);
                      const summary = (
                        <>
                          <span
                            className={`flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere] ${i.checked ? "muted line-through" : ""}`}
                          >
                            <span className="t-ui font-semibold">{name}</span>
                            {qtyOnly && i.qty_text && (
                              <span className="mono t-small font-bold sm:hidden">{nb(i.qty_text)}</span>
                            )}
                            {sub && <span className="t-small muted">{sub}</span>}
                          </span>
                          {line?.issue ? (
                            <span className="pill tone-alerte shrink-0">{tp.notFound}</span>
                          ) : line?.status === "to_verify" ? (
                            <span className="pill tone-warning shrink-0">{tp.toConfirm}</span>
                          ) : line?.status === "partial" && line.deficit ? (
                            <span className="mono nb-flat tone-warning max-w-[45%] shrink-0 px-1.5 py-0.5 text-right font-bold">
                              {tp.remaining(line.deficit)}
                            </span>
                          ) : i.qty_text ? (
                            <span className="mono hidden max-w-[45%] shrink-0 text-right font-bold sm:inline">
                              {nb(i.qty_text)}
                            </span>
                          ) : null}
                        </>
                      );
                      return (
                        <li
                          key={i.id}
                          className="flex flex-col"
                          style={{
                            animationDelay: `calc(var(--t-stagger) * ${Math.min(order.get(i.id) ?? 0, 7)})`,
                          }}
                          data-testid="shopping-item"
                        >
                          <SwipeRow
                            label={t.swipeDelete}
                            disabled={!manual || readOnly}
                            onDelete={() => run({ op: "delete", id: i.id })}
                          >
                            <div className="flex items-center gap-3 py-1">
                              {/* Zone de 44 px autour de la case de 28 px : on coche d'une main au rayon. */}
                              <label className="-ml-2 grid size-11 shrink-0 cursor-pointer place-items-center">
                                <input
                                  type="checkbox"
                                  checked={i.checked}
                                  disabled={readOnly}
                                  aria-label={t.taken(name)}
                                  onChange={(e) => void onCheck(i, e.target.checked)}
                                  className="cb"
                                />
                              </label>
                              {line || manual ? (
                                <button
                                  type="button"
                                  aria-expanded={isOpen}
                                  aria-controls={`pb-${i.id}`}
                                  aria-label={line ? t.toggleLine(name) : t.editItem(name)}
                                  onClick={() => toggleRow(i.id)}
                                  className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2.5 border-0 bg-transparent p-0 text-left"
                                >
                                  {summary}
                                  <Icon
                                    name="chevronDown"
                                    className={`size-4 shrink-0 ${isOpen ? "rotate-180" : ""}`}
                                  />
                                </button>
                              ) : (
                                <div className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5">
                                  {summary}
                                </div>
                              )}
                              {i.source === "manual" && (
                                <button
                                  type="button"
                                  aria-label={t.remove(name)}
                                  disabled={readOnly}
                                  onClick={() => run({ op: "delete", id: i.id })}
                                  className="iconbtn"
                                >
                                  <Icon name="close" className="size-5" />
                                </button>
                              )}
                            </div>
                          </SwipeRow>
                          {isOpen && manual && (
                            <div id={`pb-${i.id}`} className="flex flex-wrap items-end gap-3 pb-4 pl-10">
                              <label className="flex min-w-40 flex-[2] flex-col gap-1">
                                <span className="t-small font-bold">{t.aisleLabel}</span>
                                <select
                                  value={i.aisle}
                                  disabled={readOnly}
                                  onChange={(e) => moveItem(i, e.target.value)}
                                  className="input"
                                >
                                  {aisles.map((a) => (
                                    <option key={a.key} value={a.key}>
                                      {a.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="flex min-w-24 flex-1 flex-col gap-1">
                                <span className="t-small font-bold">{t.qtyLabel}</span>
                                <input
                                  key={i.qty_text ?? ""}
                                  defaultValue={i.qty_text ?? ""}
                                  placeholder={t.qtyPlaceholder}
                                  maxLength={30}
                                  disabled={readOnly}
                                  onBlur={(e) => {
                                    const v = e.target.value.trim() || null;
                                    if (v !== i.qty_text)
                                      run({ op: "edit", id: i.id, patch: { qty_text: v } });
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") e.currentTarget.blur();
                                  }}
                                  className="input mono"
                                />
                              </label>
                            </div>
                          )}
                          {isOpen && line && key && (
                            <div id={`pb-${i.id}`} className="flex flex-col gap-3 pb-4 pl-10">
                              <PurchaseBlock
                                line={line}
                                name={name}
                                open={editing === key}
                                canWrite={canWrite && !readOnly}
                                choosing={issueFor === key}
                                onIssue={(d) => void setIssue(key, d)}
                                onReport={() => void setIssue(key, "open")}
                                onClear={() => void clearIssue(key)}
                                onConfirm={() => void confirmAssez(key)}
                                onOpen={() => {
                                  setEditing(key);
                                  setMode("total");
                                  setPQty("");
                                  setPUnit(line.units[0]!);
                                }}
                              />
                              {editing === key && (
                                <form
                                  className="nb-dash tone-chip flex w-full flex-col gap-3 p-3"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    void savePurchase(key, line);
                                  }}
                                >
                                  <fieldset className="flex flex-wrap gap-2 border-0 p-0">
                                    <legend className="sr-only">{tp.modifyAria(name)}</legend>
                                    <ChipToggle pressed={mode === "total"} onToggle={() => setMode("total")}>
                                      {tp.formTotal}
                                    </ChipToggle>
                                    <ChipToggle pressed={mode === "add"} onToggle={() => setMode("add")}>
                                      {tp.formAdd}
                                    </ChipToggle>
                                  </fieldset>
                                  <div className="flex flex-wrap items-end gap-2">
                                    <label className="sr-only" htmlFor={`pq-${i.id}`}>
                                      {tp.qty}
                                    </label>
                                    <input
                                      id={`pq-${i.id}`}
                                      inputMode="decimal"
                                      value={pQty}
                                      onChange={(e) => setPQty(e.target.value)}
                                      aria-describedby={`pu-${i.id}`}
                                      className="input mono w-28"
                                    />
                                    <label className="sr-only" htmlFor={`pu-${i.id}`}>
                                      {tp.unit}
                                    </label>
                                    <select
                                      id={`pu-${i.id}`}
                                      value={pUnit}
                                      onChange={(e) => setPUnit(e.target.value)}
                                      className="input mono w-auto"
                                    >
                                      {line.units.map((u) => (
                                        <option key={u} value={u}>
                                          {tp.units[u as keyof typeof tp.units] ?? u}
                                        </option>
                                      ))}
                                    </select>
                                    <Button type="submit" variant="secondary" disabled={busy}>
                                      {busy ? tp.saving : tp.save}
                                    </Button>
                                    <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                                      {tp.cancel}
                                    </Button>
                                  </div>
                                </form>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </Card>
          )}
          <Button type="button" variant="outline" size="sm" onClick={share} className="self-start">
            <Icon name="share" />
            {t.share}
          </Button>
        </div>

        {/* Ajouts et placard : sous la liste sur téléphone (on coche d'abord), dans la colonne de gauche sur grand écran. */}
        <div
          id="ajouter"
          className="flex min-w-0 scroll-mt-4 flex-col gap-4 min-[900px]:col-start-1 min-[900px]:row-start-2"
        >
          <AddExtras
            aisles={aisles}
            habits={habits}
            onList={onList}
            readOnly={readOnly}
            onAdd={add}
            onRemove={(id) => run({ op: "delete", id })}
          />

          {baseUsed.length > 0 && (
            <Card padding="sm" className="flex flex-col gap-2">
              <h2 className="t-3">{t.base}</h2>
              <p className="t-small muted">{t.baseHint}</p>
              <div className="flex flex-wrap gap-2">
                {baseUsed.map((b) => (
                  <ChipToggle
                    key={b.key}
                    pressed={list.some((i) => i.source === "pantry_check" && i.ingredient_key === b.key)}
                    onToggle={() => toggleBase(b)}
                  >
                    {b.label}
                  </ChipToggle>
                ))}
              </div>
            </Card>
          )}
        </div>

        {purchases && canWrite && (
          <div className="flex min-w-0 flex-col gap-4 min-[900px]:col-start-1 min-[900px]:row-start-3">
            <WeekOpsPanel
              weekId={weekId}
              online={online}
              preparations={preparations}
              transfers={transfers}
              otherWeeks={otherWeeks}
            />
            <AdaptationPanel
              weekId={weekId}
              online={online}
              history={adaptationHistory}
              candidates={Object.entries(purchases.lines)
                .filter(([, l]) => l.status === "partial" || l.status === "uncovered")
                .map(([key]) => ({ key, label: ingredientLabels[key] ?? names[key] ?? key }))}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/** Besoin, achat réel et reste d'une ligne : l'achat enregistré reste affiché même quand le menu change. */
function PurchaseBlock({
  line,
  name,
  open,
  canWrite,
  choosing,
  onOpen,
  onIssue,
  onReport,
  onClear,
  onConfirm,
}: {
  line: PurchaseLine;
  name: string;
  open: boolean;
  canWrite: boolean;
  choosing: boolean;
  onOpen: () => void;
  onIssue: (d: "open" | "search_elsewhere" | "no_more") => void;
  onReport: () => void;
  onClear: () => void;
  onConfirm: () => void;
}) {
  const state =
    line.status === "to_verify"
      ? tp.toConfirm
      : line.status === "partial"
        ? tp.partial
        : line.status === "covered" || line.status === "surplus"
          ? tp.covered
          : null;
  const extra = [
    line.surplus && tp.surplus(line.surplus),
    line.suggestion && tp.toBuy(line.suggestion),
  ].filter(Boolean);
  return (
    <div className="flex w-full flex-col gap-3 text-sm" data-testid="purchase-line">
      <p className="t-ui">
        {state && <span className="pill tone-warning mr-2">{state}</span>}
        {line.deficit ? tp.remaining(line.deficit) : line.status === "to_verify" ? null : tp.covered}
      </p>
      <Bento columns={3}>
        <div className="px-2.5 py-1.5">
          <span className="t-kicker block">{t.need}</span>
          <span className="mono text-lg font-bold">{line.need}</span>
        </div>
        <div className="px-2.5 py-1.5">
          <span className="t-kicker block">{t.bought}</span>
          <span className="mono text-lg font-bold">{line.bought ?? "—"}</span>
        </div>
        <div className={`px-2.5 py-1.5 ${line.deficit ? "tone-warning" : ""}`}>
          <span className="t-kicker block">{t.rest}</span>
          <span className="mono text-lg font-bold">{line.deficit ?? "—"}</span>
        </div>
      </Bento>
      {extra.length > 0 && <p className="muted mono">{extra.join(" · ")}</p>}
      {canWrite && line.canConfirm && (
        <button type="button" onClick={onConfirm} className="btn btn--outline btn--sm self-start">
          {tp.confirmCoverage}
        </button>
      )}
      {line.issue && (
        <p className="t-ui" data-testid="issue-note">
          <span className="pill tone-alerte mr-2">{tp.toResolve}</span>
          {tp.issueNote[line.issue]}
        </p>
      )}
      {canWrite && !open && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpen}
            aria-label={tp.modifyAria(name)}
            className="btn btn--secondary btn--sm"
          >
            {tp.modify}
          </button>
          {line.issue ? (
            <button type="button" onClick={onClear} className="btn btn--outline btn--sm">
              {tp.foundIt}
            </button>
          ) : (
            <button
              type="button"
              onClick={onReport}
              aria-label={tp.notFoundAria(name)}
              className="btn btn--outline btn--sm"
            >
              {tp.notFound}
            </button>
          )}
        </div>
      )}
      {canWrite && (choosing || line.issue === "open") && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onIssue("search_elsewhere")} className="chiptg">
            {tp.searchElsewhere}
          </button>
          <button type="button" onClick={() => onIssue("no_more")} className="chiptg">
            {tp.noMore}
          </button>
        </div>
      )}
    </div>
  );
}

/** « Vérifier mes courses » (§8.4) : bilan sans promesse que le menu est réalisable. */
function ReviewPanel({
  lines,
  nameOfKey,
  canAdapt,
}: {
  lines: Record<string, PurchaseLine>;
  nameOfKey: (key: string) => string;
  canAdapt: boolean;
}) {
  const r = reviewSummary(
    Object.entries(lines).map(([key, l]) => ({ key, status: l.status, issue: l.issue })),
  );
  const points = [
    ...r.toConfirm.map((key) => ({ key, note: tp.toConfirm, missing: false })),
    ...r.missing.map((key) => ({
      key,
      note: lines[key]!.deficit ? tp.remaining(lines[key]!.deficit!) : tp.missing(lines[key]!.need),
      missing: true,
    })),
  ];
  return (
    <div className="flex flex-col gap-4" role="status">
      <p className="t-kicker">{tp.reviewKicker}</p>
      <Card as="div" className={`flex flex-col gap-3 ${r.ready ? "tone-courses" : "tone-alerte"}`}>
        <h2 className="t-label">{tp.reviewTitle}</h2>
        <div className="flex items-center gap-3.5">
          <span aria-hidden="true" className="mono text-[56px] leading-[.85] font-bold tracking-[-.05em]">
            {r.unresolved}
          </span>
          <p className="t-ui">{r.ready ? tp.reviewClean : tp.reviewDone(r.unresolved)}</p>
        </div>
      </Card>
      {points.length > 0 && (
        <ol className="card flex flex-col py-0">
          {points.map((p, n) => (
            <li key={p.key} className="row flex-wrap">
              <span className="mono w-6 text-xl font-bold">{n + 1}</span>
              <div className="row-main">
                <p className="t-ui">{nameOfKey(p.key)}</p>
                <p className="t-small">{p.note}</p>
              </div>
              {p.missing && canAdapt && (
                <a href="#adaptation" className="btn btn--secondary btn--sm">
                  {tp.reviewMove}
                </a>
              )}
            </li>
          ))}
        </ol>
      )}
      <ul className="list-disc pl-4 text-sm mono">
        <li>{tp.reviewKnown(r.known.length)}</li>
        {r.toConfirm.length > 0 && <li>{tp.reviewToConfirm(r.toConfirm.length)}</li>}
        {r.missing.length > 0 && <li>{tp.reviewMissing(r.missing.length)}</li>}
        {r.surplus.length > 0 && <li>{tp.reviewSurplus(r.surplus.length)}</li>}
      </ul>
      <p className="t-small muted">{tp.reviewNote}</p>
      <LinkButton href="/session" size="lg" className="w-full">
        {tp.reviewStart}
      </LinkButton>
    </div>
  );
}
