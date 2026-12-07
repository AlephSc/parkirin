import RoleGuard from "@/app/components/RoleGuard";

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard role="owner">{children}</RoleGuard>;
}
