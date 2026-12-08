import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/server/auth";
import AppShell from "@/app/components/AppShell";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <AppShell user={user}>{children}</AppShell>;
}
