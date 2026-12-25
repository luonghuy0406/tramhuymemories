import { connection } from "next/server";
import { Memories } from "@/components/Memories";
import { listMoments } from "@/lib/store";

export default async function Page() {
  await connection();
  const initial = await listMoments(null, 30).catch((error) => {
    console.error("[page]", error);
    return null;
  });
  return <Memories initial={initial} />;
}
