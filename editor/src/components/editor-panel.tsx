"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  IconBell,
  IconBellOff,
  IconDownload,
  IconPrinter,
  IconTrash,
  IconRefresh,
  IconLogout,
  IconPlus,
  IconChevronLeft,
  IconChevronRight,
  IconInfoCircle,
} from "@tabler/icons-react";
import {
  BRANDS,
  TOPIK,
  STATUS,
  dateLabel,
  type Pengajuan,
} from "@konseling/domain";
import { NewCaseForm, SessionForm } from "./case-forms";
import { PrintPreview } from "./print-preview";
import { DeleteConfirmation } from "./delete-confirmation";
import { downloadDocx, downloadPdf } from "@/lib/document";
import { ThemeToggle } from "./theme-toggle";
import { CaseFilters } from "./case-filters";
import { createdDate, filterCases } from "@/lib/case-filters";
import { SheetDeliveryPanel } from "./sheet-delivery";
import { browserClient } from "@/lib/browser-supabase";
import {
  findNewSubmissions,
  formatSubmissionNotification,
  getNotificationState,
  subscribeNotificationState,
  toggleNotifications,
} from "@/lib/notifications";

const BASE_TITLE = "Editor TA | Konseling Kerja";
const FALLBACK_POLL_MS = 20000;

export function EditorPanel() {
  const [cases, setCases] = useState<Pengajuan[]>([]),
    [selected, setSelected] = useState<string | null>(null),
    [filter, setFilter] = useState("Semua");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const listResults = useRef<HTMLDivElement>(null);
  const [createdRange, setCreatedRange] = useState<
    [string | null, string | null]
  >([null, null]);
  const [view, setView] = useState("kasus"),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const [preview, setPreview] = useState(false),
    [confirmDelete, setConfirmDelete] = useState(false);
  const [sheetDiagnostics, setSheetDiagnostics] = useState(false);
  const [newSubmissions, setNewSubmissions] = useState<Pengajuan[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notificationState = useSyncExternalStore(
    subscribeNotificationState,
    getNotificationState,
    () => "unsupported" as const,
  );
  const lock = useRef(false);
  const knownIds = useRef<Set<string> | null>(null);
  const realtimeActive = useRef(false);
  const pendingRefresh = useRef(false);
  const closePreview = useCallback(() => setPreview(false), []);
  const select = useCallback((id: string) => {
    setSheetDiagnostics(false);
    setSelected(id);
    setView("kasus");
    setConfirmDelete(false);
    setUnreadCount(0);
    setNewSubmissions((currentList) =>
      currentList.filter((item) => item.id !== id),
    );
    if (window.matchMedia("(max-width:900px)").matches)
      setTimeout(
        () =>
          document
            .getElementById("detail")
            ?.scrollIntoView({ behavior: "instant" }),
        0,
      );
  }, []);
  const notifyNewSubmissions = useCallback(
    (added: Pengajuan[]) => {
      if (!added.length) return;
      setNewSubmissions((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const merged = [...added.filter((item) => !seen.has(item.id)), ...prev];
        return merged;
      });
      if (document.hidden)
        setUnreadCount((count) => count + added.length);
      if (getNotificationState() !== "granted-on") return;
      const payload = formatSubmissionNotification(added, dateLabel);
      if (!payload) return;
      try {
        const notification = new Notification(payload.title, {
          body: payload.body,
          icon: "/foodinesia.png",
          tag: payload.tag,
        });
        notification.onclick = () => {
          window.focus();
          select(payload.targetId);
          setNewSubmissions([]);
          notification.close();
        };
      } catch {
        // Some mobile browsers disallow direct Notification construction outside a service worker.
      }
    },
    [select],
  );
  const load = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!silent) {
        setLoading(true);
        setError("");
      }
      try {
        const response = await fetch("/api/pengajuan", { cache: "no-store" });
        if (response.status === 401 || response.status === 403) {
          window.location.replace("/login");
          return false;
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        const normalized: Pengajuan[] = data.map((d: Pengajuan) => ({
          ...d,
          tanggal: d.tanggal ?? "",
          riwayat: d.riwayat
            .map((s) => ({ ...s, next: s.next ?? "" }))
            .sort(
              (a, b) =>
                a.created_at.localeCompare(b.created_at) ||
                a.id.localeCompare(b.id),
            ),
        }));
        const added = findNewSubmissions(knownIds.current, normalized);
        knownIds.current = new Set(normalized.map((item) => item.id));
        setCases(normalized);
        if (added.length) notifyNewSubmissions(added);
        return true;
      } catch (err) {
        if (!silent)
          setError(
            err instanceof Error
              ? err.message
              : "Koneksi terputus. Coba muat ulang.",
          );
        return false;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [notifyNewSubmissions],
  );
  useEffect(() => {
    document.title =
      unreadCount > 0 ? `(${unreadCount}) ${BASE_TITLE}` : BASE_TITLE;
    return () => {
      document.title = BASE_TITLE;
    };
  }, [unreadCount]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    const refresh = () => {
      if (!document.hidden) {
        setUnreadCount(0);
        if (!lock.current) void load({ silent: true });
      }
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);
  useEffect(() => {
    let active = true;
    const client = browserClient();
    let channel: ReturnType<NonNullable<typeof client>["channel"]> | null =
      null;
    let authSubscription: { unsubscribe: () => void } | null = null;
    async function subscribeRealtime() {
      if (!client) return;
      try {
        const { data } = await client.auth.getSession();
        if (!active || !data.session?.access_token) return;
        await client.realtime.setAuth(data.session.access_token);
        const { data: listener } = client.auth.onAuthStateChange(
          (_event, session) => {
            if (session?.access_token)
              void client.realtime.setAuth(session.access_token);
          },
        );
        authSubscription = listener.subscription;
        channel = client
          .channel("pengajuan-inserts")
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "pengajuan" },
            () => {
              if (!active) return;
              if (lock.current) {
                pendingRefresh.current = true;
                return;
              }
              void load({ silent: true });
            },
          )
          .subscribe((status) => {
            if (!active) return;
            realtimeActive.current = status === "SUBSCRIBED";
          });
      } catch {
        realtimeActive.current = false;
      }
    }
    void subscribeRealtime();
    const pollTimer = setInterval(() => {
      if (!realtimeActive.current && !lock.current)
        void load({ silent: true });
    }, FALLBACK_POLL_MS);
    return () => {
      active = false;
      realtimeActive.current = false;
      clearInterval(pollTimer);
      authSubscription?.unsubscribe();
      if (client && channel) void client.removeChannel(channel);
    };
  }, [load]);
  async function mutate(body: Record<string, unknown>) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/pengajuan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (response.status === 401 || response.status === 403) {
        window.location.replace("/login");
        return false;
      }
      if (!response.ok)
        throw new Error(
          result.error +
            (result.errors ? " " + Object.values(result.errors).join(" ") : ""),
        );
      if (body.action === "create") {
        knownIds.current?.add(result.data.id);
        setSelected(result.data.id);
        setPage(1);
      }
      if (body.action === "delete") {
        setSelected(null);
        setConfirmDelete(false);
      }
      const refreshed = await load({ silent: true });
      setMessage(
        refreshed
          ? "Perubahan tersimpan."
          : "Perubahan tersimpan. Muat ulang untuk memperbarui daftar.",
      );
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Koneksi terputus. Coba lagi.",
      );
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
      if (pendingRefresh.current) {
        pendingRefresh.current = false;
        void load({ silent: true });
      }
    }
  }
  async function retrySheet() {
    if (!selected || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/spreadsheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected }),
      });
      const result = await response.json();
      if (response.status === 401 || response.status === 403) {
        window.location.replace("/login");
        return;
      }
      await load({ silent: true });
      if (!response.ok)
        throw new Error(
          result.message ?? result.error ?? "Pengiriman belum berhasil.",
        );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Koneksi terputus. Coba kirim ulang.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
      if (pendingRefresh.current) {
        pendingRefresh.current = false;
        void load({ silent: true });
      }
    }
  }
  async function logout() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const r = await fetch("/api/logout", { method: "POST" });
      const p = await r.json();
      if (!r.ok) throw new Error(p.error);
      window.location.replace("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Belum berhasil keluar.");
      lock.current = false;
      setBusy(false);
    }
  }
  async function exportCase(format: "pdf" | "docx") {
    if (!current || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await (format === "pdf" ? downloadPdf : downloadDocx)(current);
    } catch {
      setError("Dokumen belum dapat diunduh. Coba lagi.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const current = cases.find((d) => d.id === selected);
  const shown = filterCases(cases, filter, search, createdRange);
  const pageCount = Math.max(1, Math.ceil(shown.length / 10));
  const currentPage = Math.min(page, pageCount);
  if (page > pageCount) setPage(pageCount);
  const start = (currentPage - 1) * 10;
  const end = Math.min(start + 10, shown.length);
  const pageItems = shown.slice(start, end);
  useEffect(() => {
    if (listResults.current) listResults.current.scrollTop = 0;
  }, [currentPage, filter, search, createdRange]);
  async function handleNotificationToggle() {
    const next = await toggleNotifications();
    if (next === "denied")
      setMessage(
        "Izin notifikasi diblokir di browser. Aktifkan izin notifikasi untuk situs ini melalui pengaturan browser.",
      );
    else if (next === "granted-on")
      setMessage("Notifikasi desktop untuk pengajuan baru diaktifkan.");
    else if (next === "granted-off")
      setMessage("Notifikasi desktop dijeda. Daftar tetap diperbarui otomatis.");
  }
  const notificationButtonLabel =
    notificationState === "granted-on"
      ? "Notifikasi aktif"
      : notificationState === "granted-off"
        ? "Notifikasi nonaktif"
        : notificationState === "denied"
          ? "Notifikasi diblokir"
          : "Aktifkan notifikasi";
  return (
    <>
      <header>
        <div className="top">
          <div>
            <h1>Panel TA: Konseling Kerja</h1>
            <small>Pengajuan, catatan sesi, dan rekapan</small>
          </div>
          <div className="header-actions">
            <ThemeToggle />
            {notificationState !== "unsupported" && (
              <button
                type="button"
                className={
                  "secondary" +
                  (notificationState === "granted-on" ? " notif-on" : "")
                }
                aria-pressed={notificationState === "granted-on"}
                onClick={() => void handleNotificationToggle()}
              >
                {notificationState === "granted-on" ? (
                  <IconBell size={20} aria-hidden="true" />
                ) : (
                  <IconBellOff size={20} aria-hidden="true" />
                )}
                {notificationButtonLabel}
              </button>
            )}
            <button
              type="button"
              className="secondary"
              disabled={busy || loading}
              onClick={() => void load()}
            >
              <IconRefresh size={20} aria-hidden="true" />
              Muat ulang
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={logout}
            >
              <IconLogout size={20} aria-hidden="true" />
              Keluar
            </button>
          </div>
        </div>
        <nav className="tabs" aria-label="Panel konseling">
          <button
            type="button"
            className={view === "kasus" ? "on" : ""}
            aria-current={view === "kasus" ? "page" : undefined}
            onClick={() => setView("kasus")}
          >
            Kasus
          </button>
          <button
            type="button"
            className={view === "rekap" ? "on" : ""}
            aria-current={view === "rekap" ? "page" : undefined}
            onClick={() => setView("rekap")}
          >
            Rekapan
          </button>
        </nav>
      </header>
      {newSubmissions.length > 0 && (
        <div className="notice notice-row" role="status">
          <span>
            {newSubmissions.length === 1
              ? `Pengajuan konsultasi baru dari ${newSubmissions[0].nama} (${newSubmissions[0].brand}).`
              : `${newSubmissions.length} pengajuan konsultasi baru masuk.`}
          </span>
          <div className="header-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => select(newSubmissions[0].id)}
            >
              Buka kasus
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setNewSubmissions([]);
                setUnreadCount(0);
              }}
            >
              Tutup
            </button>
          </div>
        </div>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {error && (
        <div className="error-box" role="alert">
          {error}{" "}
          <button
            type="button"
            className="secondary"
            disabled={busy || loading}
            onClick={() => void load()}
          >
            <IconRefresh size={20} aria-hidden="true" />
            Muat ulang
          </button>
        </div>
      )}
      <main aria-busy={busy || loading}>
        {loading && (
          <p className="loading" role="status">
            Memuat pengajuan…
          </p>
        )}
        <div className="layout" hidden={view !== "kasus"}>
          <section className="panel list" aria-label="Daftar pengajuan">
            <h2>Pengajuan</h2>
            <button
              type="button"
              className="addbtn"
              disabled={busy}
              onClick={() => select("__new")}
            >
              <IconPlus size={20} aria-hidden="true" />
              Tambah pengajuan
            </button>
            <CaseFilters
              cases={cases}
              status={filter}
              setStatus={(value) => {
                setFilter(value);
                setPage(1);
              }}
              search={search}
              setSearch={(value) => {
                setSearch(value);
                setPage(1);
              }}
              range={createdRange}
              setRange={(value) => {
                setCreatedRange(value);
                setPage(1);
              }}
            />
            <p className="hint" role="status">
              {shown.length
                ? `${start + 1}–${end} dari ${shown.length} pengajuan`
                : "0 pengajuan"}
            </p>
            <div className="case-list-results" ref={listResults}>
              {!loading && !shown.length && (
                <p className="empty">
                  {cases.length
                    ? "Tidak ada pengajuan yang sesuai filter."
                    : "Belum ada pengajuan."}
                </p>
              )}
              {pageItems.map((d) => (
                <button
                  type="button"
                  className={
                    "item case-item" + (d.id === selected ? " sel" : "")
                  }
                  key={d.id}
                  disabled={busy}
                  onClick={() => select(d.id)}
                  aria-pressed={d.id === selected}
                >
                  <strong>{d.nama}</strong>
                  <small>
                    {d.kode} · {d.brand}
                  </small>
                  <small>
                    Dibuat: {dateLabel(createdDate(d.created_at))} WITA
                  </small>
                  <span className={"pill s-" + d.status}>{d.status}</span>
                </button>
              ))}
            </div>
            {shown.length > 0 && (
              <nav
                className="case-pagination"
                aria-label="Halaman daftar pengajuan"
              >
                <span>
                  Halaman {currentPage} dari {pageCount}
                </span>
                <div className="case-pagination-actions">
                  <button
                    className="secondary"
                    type="button"
                    disabled={busy || loading || currentPage === 1}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    <IconChevronLeft size={18} aria-hidden="true" />
                    Sebelumnya
                  </button>
                  <button
                    className="secondary"
                    type="button"
                    disabled={busy || loading || currentPage === pageCount}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    Berikutnya
                    <IconChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>
              </nav>
            )}
          </section>
          <section
            className="panel detail"
            id="detail"
            aria-label="Detail pengajuan"
          >
            {selected === "__new" ? (
              <NewCaseForm
                busy={busy}
                save={(data) => mutate({ action: "create", data })}
              />
            ) : !current ? (
              <p className="empty">
                {cases.length
                  ? "Pilih satu pengajuan di daftar."
                  : "Mulai dengan menambah pengajuan pertama. Setelah itu kamu bisa mencatat sesi dan melihat rekapannya di tab Rekapan."}
              </p>
            ) : (
              <>
                <h2>{current.nama}</h2>
                <div className="action-row">
                  <span className={"pill s-" + current.status}>
                    {current.status}
                  </span>
                  <button
                    className="secondary"
                    type="button"
                    onClick={() => setPreview(true)}
                  >
                    <IconPrinter size={20} aria-hidden="true" />
                    Cetak / pratinjau
                  </button>
                  <button
                    className="secondary"
                    type="button"
                    disabled={busy}
                    onClick={() => exportCase("pdf")}
                  >
                    <IconDownload size={20} aria-hidden="true" />
                    Unduh PDF
                  </button>
                  <button
                    className="secondary"
                    type="button"
                    disabled={busy}
                    onClick={() => exportCase("docx")}
                  >
                    <IconDownload size={20} aria-hidden="true" />
                    Unduh Word
                  </button>
                  <button
                    className="secondary danger"
                    type="button"
                    aria-label="Hapus pengajuan"
                    title="Hapus pengajuan"
                    disabled={busy}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <IconTrash size={20} aria-hidden="true" />
                  </button>
                </div>
                <dl className="meta">
                  {[
                    ["Kode", current.kode],
                    ["Brand", current.brand],
                    ["Jabatan", current.jabatan],
                    ["WhatsApp", current.wa || "-"],
                    [
                      "Jadwal diminta",
                      dateLabel(current.tanggal) + ", " + current.waktu,
                    ],
                    [
                      "Dibuat tanggal",
                      current.created_at
                        ? new Date(current.created_at).toLocaleString("id-ID", {
                            timeZone: "Asia/Makassar",
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            hourCycle: "h23",
                          }) + " WITA"
                        : "-",
                    ],
                  ].map(([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <SheetDeliveryPanel
                  key={"sheet-" + current.id}
                  id={current.id}
                  delivery={current.sheet_delivery}
                  busy={busy}
                  retry={() => void retrySheet()}
                  diagnostics={sheetDiagnostics}
                />
                <button
                  className="secondary"
                  type="button"
                  aria-expanded={sheetDiagnostics}
                  onClick={() => setSheetDiagnostics((value) => !value)}
                >
                  <IconInfoCircle size={20} aria-hidden="true" />
                  {sheetDiagnostics
                    ? "Tutup status spreadsheet"
                    : "Status spreadsheet"}
                </button>
                <div className="quote">
                  <small>Topik</small>
                  {current.topik.join("; ")}
                </div>
                {current.ringkasan && (
                  <div className="quote">
                    <small>Ringkasan dari karyawan</small>
                    {current.ringkasan}
                  </div>
                )}
                {current.harapan && (
                  <div className="quote">
                    <small>Harapan</small>
                    {current.harapan}
                  </div>
                )}
                {confirmDelete && (
                  <DeleteConfirmation
                    kode={current.kode}
                    busy={busy}
                    error={error}
                    close={() => setConfirmDelete(false)}
                    confirm={() =>
                      void mutate({ action: "delete", id: current.id })
                    }
                  />
                )}
                <hr />
                <h3>Riwayat sesi</h3>
                {!current.riwayat.length ? (
                  <p className="hint">Belum ada sesi tercatat.</p>
                ) : (
                  <ul className="hist">
                    {current.riwayat.map((s, i) => (
                      <li key={s.id}>
                        <div className="h">
                          <span>
                            Sesi {i + 1} ({s.jenis}) · {dateLabel(s.tgl)} ·{" "}
                            {s.konselor}
                          </span>
                          <span className={"pill s-" + s.status}>
                            {s.status}
                          </span>
                        </div>
                        {s.jenisDesk && (
                          <p>
                            <b>Deskripsi sesi lanjutan:</b> {s.jenisDesk}
                          </p>
                        )}
                        {s.catatan.map((c) => (
                          <p key={c.k}>
                            <b>{c.k}:</b> {c.teks}
                          </p>
                        ))}
                        <p>
                          <b>Kesepakatan tindak lanjut:</b> {s.tl.join("; ")}
                        </p>
                        {s.rujukDetail && (
                          <p>
                            <b>Catatan lanjutan (rujukan):</b> {s.rujukDetail}
                          </p>
                        )}
                        {s.next && (
                          <p>
                            <b>Sesi berikutnya:</b> {dateLabel(s.next)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <hr />
                <h3>Catat sesi dan tindak lanjut</h3>
                <SessionForm
                  key={current.id}
                  busy={busy}
                  save={(data) =>
                    mutate({ action: "session", id: current.id, data })
                  }
                />
              </>
            )}
          </section>
        </div>
        {view === "rekap" && (
          <div className="rekap">
            <div className="metrics">
              {[
                ["Total pengajuan", cases.length],
                ["Total sesi", cases.reduce((n, d) => n + d.riwayat.length, 0)],
                [
                  "Kasus aktif",
                  cases.filter(
                    (d) =>
                      d.status === "Dijadwalkan" || d.status === "Berjalan",
                  ).length,
                ],
                ["Selesai", cases.filter((d) => d.status === "Selesai").length],
                ["Dirujuk", cases.filter((d) => d.status === "Dirujuk").length],
              ].map(([label, value]) => (
                <div className="metric" key={label}>
                  <b>{value}</b>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            <div className="recap-sections">
              {[
                {
                  title: "Per brand",
                  items: BRANDS,
                  count: (v: string) =>
                    cases.filter((d) => d.brand === v).length,
                },
                {
                  title: "Per topik",
                  items: TOPIK,
                  count: (v: string) =>
                    cases.filter((d) => d.topik.includes(v)).length,
                },
                {
                  title: "Per status",
                  items: STATUS,
                  count: (v: string) =>
                    cases.filter((d) => d.status === v).length,
                },
              ].map((group) => (
                <section className="panel" key={group.title}>
                  <h2>{group.title}</h2>
                  {group.items.map((item) => (
                    <div className="recap-row" key={item}>
                      <span>{item}</span>
                      <b>{group.count(item)}</b>
                    </div>
                  ))}
                </section>
              ))}
            </div>
            <section className="panel">
              <h2>Seluruh pengajuan</h2>
              {!cases.length ? (
                <p className="empty">Belum ada pengajuan untuk direkap.</p>
              ) : (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        {[
                          "Kode",
                          "Nama",
                          "Brand",
                          "Status",
                          "Sesi",
                          "Detail",
                        ].map((h) => (
                          <th key={h} scope="col">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {cases.map((d) => (
                        <tr key={d.id}>
                          <td>{d.kode}</td>
                          <td>{d.nama}</td>
                          <td>{d.brand}</td>
                          <td>{d.status}</td>
                          <td>{d.riwayat.length}</td>
                          <td>
                            <button
                              type="button"
                              className="secondary"
                              onClick={() => select(d.id)}
                            >
                              Buka kasus
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
      {preview && current && (
        <PrintPreview data={current} close={closePreview} />
      )}
    </>
  );
}
