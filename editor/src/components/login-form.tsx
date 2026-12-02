"use client";
import Image from "next/image";
import { IconEye, IconEyeOff, IconLogin } from "@tabler/icons-react";
import { useRef, useState, type FormEvent } from "react";

export function LoginForm() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [visible, setVisible] = useState(false);
  const lock = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const values = new FormData(event.currentTarget);
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: values.get("email"),
          password: values.get("password"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      window.location.replace("/");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Koneksi terputus. Coba lagi.",
      );
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="login-shell">
      <section className="login-card">
        <h1>Masuk Editor TA</h1>
        <p>Halaman ini khusus tim TA. Masukkan email dan password kamu.</p>
        <form onSubmit={submit} aria-busy={busy}>
          <div className="field">
            <label className="l" htmlFor="email">
              Email
            </label>
            <input
              type="email"
              id="email"
              name="email"
              autoComplete="username"
              maxLength={254}
              required
            />
          </div>
          <div className="field">
            <label className="l" htmlFor="password">
              Password
            </label>
            <div className="password-row">
              <input
                type={visible ? "text" : "password"}
                id="password"
                name="password"
                autoComplete="current-password"
                maxLength={1024}
                required
              />
              <button
                type="button"
                className="secondary icon-button"
                aria-label={visible ? "Sembunyikan password" : "Lihat password"}
                title={visible ? "Sembunyikan password" : "Lihat password"}
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
              >
                {visible ? (
                  <IconEyeOff size={20} aria-hidden="true" />
                ) : (
                  <IconEye size={20} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          {message && (
            <p className="error-box" role="alert">
              {message}
            </p>
          )}
          <button type="submit" className="main" disabled={busy}>
            <IconLogin size={20} aria-hidden="true" />
            {busy ? "Memeriksa…" : "Masuk"}
          </button>
        </form>
      </section>
    </main>
  );
}
