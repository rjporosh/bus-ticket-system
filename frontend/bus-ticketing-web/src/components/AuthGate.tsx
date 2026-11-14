"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { isStaff, useSession } from "@/lib/session";
import { Spinner } from "./ui";

/** Redirects visitors who are not signed in (or not staff, when `staff`) before any protected UI renders. */
export function AuthGate({ children, staff }: { children: ReactNode; staff?: boolean }) {
  const session = useSession();
  const router = useRouter();
  const path = usePathname();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const allowed = !!session && (!staff || isStaff(session));
  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (!allowed) router.replace("/");
  }, [ready, session, allowed, router, path]);

  return ready && allowed ? <>{children}</> : <Spinner />;
}
