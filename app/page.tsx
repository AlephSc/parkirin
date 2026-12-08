import { redirect } from "next/navigation";
import { dashboardFor, getSessionUser } from "@/lib/server/auth";

export default async function HomePage() {
  const user = await getSessionUser();
  redirect(user ? dashboardFor(user.role) : "/login");
}
