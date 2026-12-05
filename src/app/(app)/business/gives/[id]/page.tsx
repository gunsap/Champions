import { notFound } from "next/navigation";
import { ItemEditor } from "@/components/item-editor";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  return <ItemEditor kind="give" id={id} />;
}
