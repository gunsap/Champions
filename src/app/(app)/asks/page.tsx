import { ChapterList, type ListParams } from "@/components/chapter-list";

export default async function Page({ searchParams }: { searchParams: Promise<ListParams> }) {
  return <ChapterList kind="ask" sp={await searchParams} />;
}
