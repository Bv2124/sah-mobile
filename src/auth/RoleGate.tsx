import { Redirect } from "expo-router";
import type { ReactNode } from "react";
import { Loading } from "@/components/ui";
import type { Role } from "@/types/api";
import { useAuth } from "./AuthProvider";

/** Lets a role's screens through; sends everyone else to sign-in or to the home redirect. */
export function RoleGate({ role, children }: { role: Role; children: ReactNode }) {
  const { status, user } = useAuth();
  if (status === "loading") return <Loading />;
  if (status === "signedOut") return <Redirect href="/login" />;
  if (user?.role !== role) return <Redirect href="/" />;
  return <>{children}</>;
}
