import RoleGuard from "@/app/components/RoleGuard";

export default function PetugasLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard role="petugas">{children}</RoleGuard>;
}
