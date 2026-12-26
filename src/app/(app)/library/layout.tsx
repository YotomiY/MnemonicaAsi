import { LibraryProvider } from "@/modules/library/useLibrary";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <LibraryProvider>{children}</LibraryProvider>;
}
