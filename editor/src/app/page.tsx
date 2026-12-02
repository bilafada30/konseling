import { redirect } from "next/navigation";
import Link from "next/link";
import { requireEditor, AccessError } from "@/lib/supabase";
import { EditorPanel } from "@/components/editor-panel";
export const dynamic = "force-dynamic";
export default async function Home() {
  let message = "";
  try {
    await requireEditor();
  } catch (error) {
    if (
      error instanceof AccessError &&
      (error.status === 401 || error.status === 403)
    )
      redirect("/login");
    message =
      error instanceof Error ? error.message : "Layanan belum dapat diakses.";
  }
  if (message)
    return (
      <main className="login-shell">
        <section className="login-card">
          <h1>Editor TA</h1>
          <p role="alert">{message}</p>
          <form action="/" method="get">
            <button className="secondary">Coba lagi</button>
          </form>
          <p>
            <Link href="/login">Halaman masuk</Link>
          </p>
        </section>
      </main>
    );
  return <EditorPanel />;
}
