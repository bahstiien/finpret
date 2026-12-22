"use client";

import {
  createContext,
  type CSSProperties,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

type ToastAction = { label: string; onClick: () => void };
type Toast = { id: number; text: string; tone: "info" | "error"; action?: ToastAction; leaving?: boolean };
const ToastContext = createContext<(text: string, tone?: Toast["tone"], action?: ToastAction) => void>(
  () => {},
);

const MAX = 3;
const LIFE = 6000;
const GAP = 12;

/**
 * Messages éphémères après une action (« Repas retiré », « Enregistré »…), annoncés aux lecteurs d'écran. Le plus récent
 * est devant ; au survol ou au focus, la pile se déplie et le temps s'arrête.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [open, setOpen] = useState(false);
  const [, setNudged] = useState(0);
  const nextId = useRef(0);
  const list = useRef<HTMLOListElement>(null);

  const show = useCallback((text: string, tone: Toast["tone"] = "info", action?: ToastAction) => {
    const id = nextId.current++;
    setToasts((all) => [{ id, text, tone, action }, ...all].slice(0, MAX));
  }, []);
  const leave = useCallback((id: number) => {
    setToasts((all) => all.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), 180);
  }, []);

  const empty = toasts.length === 0;
  useEffect(() => {
    if (empty) setOpen(false);
  }, [empty]);

  // Next 15.5 : après une action serveur, l'écran rafraîchi reste parfois en attente jusqu'au prochain rendu (il
  // n'arrivait qu'à la disparition du toast, 6 s plus tard). Tout changement d'état le débloque : on en provoque
  // tant qu'un toast est là, l'attente ne dépasse donc pas 500 ms.
  // shortcut: ne couvre que les actions qui affichent un toast, à retirer si une version de Next corrige l'attente.
  useEffect(() => {
    if (empty) return;
    const nudge = setInterval(() => setNudged((n) => n + 1), 500);
    return () => clearInterval(nudge);
  }, [empty]);

  // Place de chaque message, pile fermée (--d : écart de hauteur avec celui de devant) et dépliée (--up).
  useLayoutEffect(() => {
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    let up = 0;
    for (const row of rows) {
      row.style.setProperty("--d", `${row.offsetHeight - rows[0]!.offsetHeight}px`);
      row.style.setProperty("--up", `${up}px`);
      up += row.offsetHeight + GAP;
    }
  }, [toasts]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 min-[900px]:bottom-8"
      >
        <ol
          ref={list}
          className="toasts"
          data-open={open}
          onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
          onFocus={() => setOpen(true)}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
        >
          {toasts.map((toast, i) => (
            <ToastRow
              key={toast.id}
              toast={toast}
              index={i}
              paused={open}
              onLeave={leave}
              onAction={() => {
                toast.action?.onClick();
                setOpen(false);
                leave(toast.id);
              }}
            />
          ))}
        </ol>
      </div>
    </ToastContext.Provider>
  );
}

function ToastRow({
  toast,
  index,
  paused,
  onLeave,
  onAction,
}: {
  toast: Toast;
  index: number;
  paused: boolean;
  onLeave: (id: number) => void;
  onAction: () => void;
}) {
  const left = useRef(LIFE);
  const { id, leaving } = toast;
  useEffect(() => {
    if (paused || leaving) return;
    const start = Date.now();
    const timer = setTimeout(() => onLeave(id), left.current);
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - start;
    };
  }, [paused, leaving, id, onLeave]);

  return (
    <li style={{ "--i": index, zIndex: MAX - index } as CSSProperties} data-leaving={leaving}>
      <p
        data-testid={index === 0 ? "toast" : "toast-behind"}
        role={toast.tone === "error" ? "alert" : "status"}
        className={`toast text-sm font-bold ${toast.tone === "error" ? "!bg-pink !text-[var(--on-fill)]" : ""}`}
      >
        {toast.text}
        {toast.action && (
          <button type="button" disabled={leaving} onClick={onAction} className="lnk ml-3 min-h-11 px-1">
            {toast.action.label}
          </button>
        )}
      </p>
    </li>
  );
}

export const useToast = () => useContext(ToastContext);
