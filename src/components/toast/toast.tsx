"use client";

import { CircleCheck, CircleX, Info } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import styles from "./toast.module.css";

/**
 * The toast (design system 10.8): a short message after an action that leaves the person where
 * they are, one at a time, at the bottom, in a polite status region; it goes after 4.2 s. It never
 * carries the only copy of something to act on. The admin side's; the Student side says in place.
 */
export type ToastKind = "done" | "info" | "failed";
type Toast = { readonly text: string; readonly kind: ToastKind; readonly id: number };
export type Toaster = { readonly show: (text: string, kind?: ToastKind) => void };

const SHOWN_MS = 4200;
const ICONS = { done: CircleCheck, info: Info, failed: CircleX } as const;
const ToastContext = createContext<Toaster>({ show: () => undefined });

export function useToast(): Toaster {
  return useContext(ToastContext);
}

/** The toast shown now, and a stable way to show the next one, which replaces it. */
function useToastState(): { readonly toast: Toast | null; readonly toaster: Toaster } {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((text: string, kind: ToastKind = "done") => {
    clearTimeout(timer.current);
    setToast((last) => ({ text, kind, id: (last?.id ?? 0) + 1 }));
    timer.current = setTimeout(() => {
      setToast(null);
    }, SHOWN_MS);
  }, []);
  const toaster = useMemo(() => ({ show }), [show]);
  return { toast, toaster };
}

export function ToastProvider({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  const { toast, toaster: value } = useToastState();
  const Icon = toast === null ? null : ICONS[toast.kind];
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div role="status" aria-live="polite" className={styles["region"]}>
        {toast === null || Icon === null ? null : (
          <p key={toast.id} className={styles["toast"]}>
            <Icon aria-hidden="true" strokeWidth={2.4} />
            <span>{toast.text}</span>
          </p>
        )}
      </div>
    </ToastContext.Provider>
  );
}
