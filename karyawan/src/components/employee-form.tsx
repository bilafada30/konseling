"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  BRANDS,
  JABATAN,
  TOPIK,
  WAKTU,
  dateLabel,
  tomorrow,
  validatePengajuan,
  type Errors,
  type PengajuanInput,
} from "@konseling/domain";
import { Introduction } from "./introduction";
import { Consent } from "./consent";

const headings = [
  "Persetujuan konseling",
  "Data diri",
  "Apa yang ingin dikonsultasikan?",
  "Jadwal sesi konseling",
];
const subtitles = [
  "Baca seluruh penjelasan sebelum mengisi data dirimu.",
  "",
  "Pilih satu atau lebih. Cerita detail bisa disampaikan di sesi.",
  "Pilih tanggal dan waktu yang paling memungkinkan. HC akan mengonfirmasi lewat WhatsApp.",
];
const stepFields = [
  ["setuju"],
  ["nama", "wa", "brand", "jabatan"],
  ["topik", "ringkasan", "harapan"],
  ["tanggal", "waktu"],
];
function Field({
  name,
  label,
  error,
  children,
}: {
  name: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className={"field full" + (error ? " bad" : "")}>
      <label className="l" htmlFor={name}>
        {label}
      </label>
      {children}
      {error && (
        <span className="field-error" id={name + "-error"}>
          {error}
        </span>
      )}
    </div>
  );
}
function Choices({
  name,
  label,
  items,
  multiple = false,
  error,
  onChange,
}: {
  name: string;
  label: string;
  items: readonly string[];
  multiple?: boolean;
  error?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <fieldset className="field full">
      <legend className="l">{label}</legend>
      <div className="chips">
        {items.map((item) => (
          <label className="chip" key={item}>
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              value={item}
              onChange={(e) => onChange?.(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? name + "-error" : undefined}
            />
            <span>{item}</span>
          </label>
        ))}
      </div>
      {error && (
        <span id={name + "-error"} className="field-error">
          {error}
        </span>
      )}
    </fieldset>
  );
}
export function EmployeeForm() {
  const form = useRef<HTMLFormElement>(null),
    title = useRef<HTMLHeadingElement>(null),
    lock = useRef(false);
  const [step, setStep] = useState(-1),
    [position, setPosition] = useState(""),
    [length, setLength] = useState(0);
  const [errors, setErrors] = useState<Errors>({}),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    kode: string;
    data: PengajuanInput;
  } | null>(null);
  const requestId = useRef("");
  const [minDate] = useState(() => tomorrow());
  useEffect(() => {
    if (step >= 0) title.current?.focus();
  }, [step]);
  function read(): PengajuanInput {
    const data = new FormData(form.current!);
    const get = (name: string) => String(data.get(name) ?? "").trim();
    if (!requestId.current) requestId.current = crypto.randomUUID();
    return {
      nama: get("nama"),
      wa: get("wa"),
      brand: get("brand"),
      jabatan:
        get("jabatan") === "Lainnya" ? get("jabatanLain") : get("jabatan"),
      topik: data.getAll("topik").map(String),
      ringkasan: get("ringkasan"),
      harapan: get("harapan"),
      tanggal: get("tanggal"),
      waktu: get("waktu"),
      setuju: data.has("setuju"),
      request_id: requestId.current,
    };
  }
  async function next(event: FormEvent) {
    event.preventDefault();
    if (lock.current || step < 0 || step > 3) return;
    const data = read(),
      all = validatePengajuan(data);
    const relevant = Object.fromEntries(
      Object.entries(all).filter(
        ([key]) => step === 3 || stepFields[step].includes(key),
      ),
    );
    setErrors(relevant);
    setMessage("");
    if (Object.keys(relevant).length) {
      const first = stepFields.findIndex((fields) =>
        fields.some((key) => relevant[key]),
      );
      if (first >= 0 && first !== step) setStep(first);
      return;
    }
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/pengajuan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const payload = await response.json();
      if (!response.ok) {
        setErrors(payload.errors ?? {});
        throw new Error(payload.error);
      }
      setResult({ kode: payload.kode, data });
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Koneksi terputus. Coba lagi; isian kamu tetap tersedia.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function reset() {
    form.current?.reset();
    requestId.current = "";
    setResult(null);
    setStep(-1);
    setPosition("");
    setLength(0);
    setErrors({});
    setMessage("");
  }
  const invalid = (key: string) => ({
    "aria-invalid": !!errors[key],
    "aria-describedby": errors[key] ? key + "-error" : undefined,
  });
  return (
    <div className="shell">
      <aside>
        <h1>Ruang bicara yang aman untuk Foodpeople.</h1>
        <p className="lead">Konseling kerja bersama tim Human Capital.</p>
        <div className="path">
          {["Persetujuan", "Data diri", "Konsultasi", "Jadwal"].map(
            (label, index) => (
              <div
                key={label}
                className={
                  "node" +
                  (step === index ? " active" : "") +
                  (step > index || result ? " done" : "")
                }
                aria-current={step === index ? "step" : undefined}
              >
                <i className="dot">{index + 1}</i>
                <b>{label}</b>
                <span>
                  {
                    [
                      "Baca dan setujui",
                      "Siapa kamu",
                      "Apa yang ingin dibahas",
                      "Kapan kamu bisa",
                    ][index]
                  }
                </span>
              </div>
            ),
          )}
        </div>
        <div className="mlabel">
          {step >= 0 && !result ? `Langkah ${step + 1} dari 4` : ""}
        </div>
      </aside>
      <main>
        <div className="wrap">
          {step < 0 && !result && (
            <section className="home show">
              <h2>Halo, Foodpeople!</h2>
              <Introduction />
              <button
                type="button"
                className="btn-p"
                onClick={() => setStep(0)}
              >
                Ajukan konseling
              </button>
            </section>
          )}
          <form
            ref={form}
            noValidate
            onSubmit={next}
            hidden={step < 0 || !!result}
            aria-busy={busy}
          >
            <div className="crumb">Langkah {step + 1} dari 4</div>
            <h2 ref={title} tabIndex={-1} className="step-heading">
              {headings[step]}
            </h2>
            <p className="sub form-intro">{subtitles[step]}</p>
            <section className="step show" hidden={step !== 0}>
              <div
                className="consent"
                tabIndex={0}
                aria-label="Informed consent"
              >
                <Consent />
              </div>
              <div className="field">
                <label className="check">
                  <input type="checkbox" name="setuju" {...invalid("setuju")} />
                  <span>Saya menyetujui keempat pernyataan di atas.</span>
                </label>
                {errors.setuju && (
                  <span id="setuju-error" className="field-error">
                    {errors.setuju}
                  </span>
                )}
              </div>
            </section>
            <section className="step show" hidden={step !== 1}>
              <div className="grid">
                <Field name="nama" label="Nama lengkap" error={errors.nama}>
                  <input
                    type="text"
                    id="nama"
                    name="nama"
                    autoComplete="name"
                    maxLength={150}
                    {...invalid("nama")}
                  />
                </Field>
                <Field name="wa" label="Nomor WhatsApp" error={errors.wa}>
                  <input
                    id="wa"
                    name="wa"
                    type="tel"
                    autoComplete="tel"
                    maxLength={30}
                    placeholder="08xxxxxxxxxx"
                    {...invalid("wa")}
                  />
                </Field>
                <Choices
                  name="brand"
                  label="Brand"
                  items={BRANDS}
                  error={errors.brand}
                />
                <Choices
                  name="jabatan"
                  label="Jabatan"
                  items={JABATAN}
                  error={errors.jabatan}
                  onChange={setPosition}
                />
                <div className="field full" hidden={position !== "Lainnya"}>
                  <label className="l" htmlFor="jabatanLain">
                    Tulis jabatanmu
                  </label>
                  <input
                    type="text"
                    id="jabatanLain"
                    name="jabatanLain"
                    maxLength={100}
                    {...invalid("jabatan")}
                  />
                </div>
              </div>
            </section>
            <section className="step show" hidden={step !== 2}>
              <div className="grid">
                <Choices
                  name="topik"
                  label="Topik konsultasi"
                  items={TOPIK}
                  multiple
                  error={errors.topik}
                />
                <Field
                  name="ringkasan"
                  label="Ringkasan singkat"
                  error={errors.ringkasan}
                >
                  <textarea
                    id="ringkasan"
                    name="ringkasan"
                    maxLength={1000}
                    placeholder="Satu atau dua kalimat sudah cukup."
                    onChange={(e) => setLength(e.target.value.length)}
                    {...invalid("ringkasan")}
                  />
                  <div className="character-count">{length}/1000 karakter</div>
                </Field>
                <Field
                  name="harapan"
                  label="Apa yang diharapkan dari sesi konseling ini?"
                  error={errors.harapan}
                >
                  <textarea
                    id="harapan"
                    name="harapan"
                    maxLength={300}
                    placeholder="Misalnya: ingin punya langkah yang jelas, atau sekadar didengarkan."
                    {...invalid("harapan")}
                  />
                </Field>
              </div>
            </section>
            <section className="step show" hidden={step !== 3}>
              <div className="grid">
                <Field name="tanggal" label="Tanggal" error={errors.tanggal}>
                  <input
                    type="date"
                    id="tanggal"
                    name="tanggal"
                    min={minDate}
                    {...invalid("tanggal")}
                  />
                </Field>
                <Choices
                  name="waktu"
                  label="Waktu"
                  items={WAKTU}
                  error={errors.waktu}
                />
              </div>
            </section>
            {(message || Object.keys(errors).length > 0) && (
              <div className="error-box" role="alert">
                {message || "Periksa kembali isian kamu."}
                {Object.keys(errors).length > 0 && (
                  <ul>
                    {Object.entries(errors).map(([key, value]) => (
                      <li key={key}>{value}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="nav">
              <button
                type="button"
                className="btn-g"
                disabled={busy}
                onClick={() => {
                  setStep(step - 1);
                  setErrors({});
                  setMessage("");
                }}
              >
                {step === 0 ? "Beranda" : "Kembali"}
              </button>
              <button type="submit" className="btn-p" disabled={busy}>
                {busy ? "Mengirim…" : step === 3 ? "Kirim pengajuan" : "Lanjut"}
              </button>
            </div>
          </form>
          {result && (
            <section className="done-card" aria-live="polite">
              <div className="thx">
                <p className="eyebrow">Pengajuan terkirim</p>
                <h2 className="thx-h">
                  Terima kasih, {result.data.nama.split(" ")[0]}!
                </h2>
                <p className="thx-p">
                  Terima kasih sudah mempercayakan ceritamu pada kami. Semoga
                  harimu menyenangkan dan penuh hal baik.
                </p>
                <p className="thx-s">
                  Tim HC akan meninjau pengajuanmu dan mengonfirmasi jadwal
                  lewat WhatsApp.
                </p>
              </div>
              <div className="ticket">
                <div className="top">
                  <span>Kode pengajuan</span>
                  <b>{result.kode}</b>
                </div>
                <dl>
                  {[
                    ["Nama", result.data.nama],
                    ["Brand", result.data.brand],
                    ["Jabatan", result.data.jabatan],
                    ["Topik", result.data.topik.join("; ")],
                    [
                      "Jadwal",
                      dateLabel(result.data.tanggal) + ", " + result.data.waktu,
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="nav">
                <button className="btn-p" type="button" onClick={reset}>
                  Ajukan lagi
                </button>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
