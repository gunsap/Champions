import { ItemEditor } from "@/components/item-editor";

export default async function Page({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  return <ItemEditor kind="give" memberParam={(await searchParams).member} />;
}
