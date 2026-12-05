import { MyItems } from "@/components/my-items";

export default async function Page({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  return <MyItems kind="give" memberParam={(await searchParams).member} />;
}
