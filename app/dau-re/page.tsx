import type { Metadata } from "next";
import { Dashboard, Login } from "@/components/Admin";
import { isAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Góc của dâu rể" };

export default async function CouplePage() {
  return <main className="admin">{(await isAdmin()) ? <Dashboard /> : <Login />}</main>;
}
