import type { Metadata } from "next";
import { ReviewPage } from "@/modules/training/ReviewPage";

export const metadata: Metadata = { title: "Mistake review" };
export default function Page() {
  return <ReviewPage />;
}
