import type { Metadata } from "next";
import { requireOrganizer } from "@/app/_lib/session";

export const metadata: Metadata = { title: "Meus eventos" };

export default async function OrganizadorPage() {
  await requireOrganizer("/organizador");
  return (
    <main className="pagina">
      <div className="cab">
        <h1 className="titulo-1">Meus eventos</h1>
      </div>
    </main>
  );
}
