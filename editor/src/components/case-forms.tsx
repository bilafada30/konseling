"use client";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { IconDeviceFloppy } from "@tabler/icons-react";
import {
  BRANDS,
  JABATAN,
  TOPIK,
  WAKTU,
  CATATAN,
  CATPH,
  TINDAK_LANJUT,
  validatePengajuan,
  validateSesi,
  type Errors,
} from "@konseling/domain";

type Save = (data: Record<string, unknown>) => Promise<boolean>;
function Field({
  name,
  label,
  children,
}: {
  name: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="field full">
      <label className="l" htmlFor={name}>
        {label}
      </label>
      {children}
    </div>
  );
}
function ErrorList({ errors }: { errors: Errors }) {
  return Object.keys(errors).length > 0 ? (
    <div className="error-box" role="alert">
      <ul>
        {Object.entries(errors).map(([key, value]) => (
          <li key={key}>{value}</li>
        ))}
      </ul>
    </div>
  ) : null;
}
function Checks({
  name,
  legend,
  options,
  radio = false,
  onChange,
}: {
  name: string;
  legend: string;
  options: readonly string[];
  radio?: boolean;
  onChange?: (value: string, checked: boolean) => void;
}) {
  return (
    <fieldset className="field full">
      <legend className="l">{legend}</legend>
      <div className="checks">
        {options.map((option) => (
          <label className="check" key={option}>
            <input
              type={radio ? "radio" : "checkbox"}
              name={name}
              value={option}
              onChange={(e) => onChange?.(option, e.target.checked)}
            />
            <span>{option}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
export function NewCaseForm({ save, busy }: { save: Save; busy: boolean }) {
  const [errors, setErrors] = useState<Errors>({});
  const requestId = useRef("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const f = new FormData(event.currentTarget);
    if (!requestId.current) requestId.current = crypto.randomUUID();
    const data = {
      request_id: requestId.current,
      nama: String(f.get("nama") ?? "").trim(),
      wa: String(f.get("wa") ?? "").trim(),
      brand: f.get("brand"),
      jabatan: String(f.get("jabatan") ?? "").trim(),
      topik: f.getAll("topik"),
      ringkasan: String(f.get("ringkasan") ?? "").trim(),
      harapan: String(f.get("harapan") ?? "").trim(),
      tanggal: f.get("tanggal"),
      waktu: f.get("waktu"),
    };
    const found = validatePengajuan(data, false);
    setErrors(found);
    if (!Object.keys(found).length) await save(data);
  }
  return (
    <>
      <h2>Pengajuan baru</h2>
      <p className="hint">
        Isi pengajuan konseling karyawan yang diterima oleh tim TA.
      </p>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy}>
          <div className="grid">
            <Field name="nama" label="Nama lengkap">
              <input type="text" id="nama" name="nama" maxLength={150} />
            </Field>
            <Field name="wa" label="Nomor WhatsApp (opsional)">
              <input
                id="wa"
                name="wa"
                type="tel"
                maxLength={30}
                placeholder="08xxxxxxxxxx"
              />
            </Field>
            <Field name="brand" label="Brand">
              <select id="brand" name="brand">
                <option value="">Pilih</option>
                {BRANDS.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <Field name="jabatan" label="Jabatan">
              <input
                id="jabatan"
                type="text"
                name="jabatan"
                list="positions"
                maxLength={100}
                placeholder="Pilih atau ketik sendiri"
              />
              <datalist id="positions">
                {JABATAN.filter((v) => v !== "Lainnya").map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </datalist>
            </Field>
            <Checks
              name="topik"
              legend="Apa yang ingin dikonsultasikan?"
              options={TOPIK}
            />
            <Field name="ringkasan" label="Ringkasan singkat">
              <textarea id="ringkasan" name="ringkasan" maxLength={1000} />
            </Field>
            <Field name="harapan" label="Harapan dari sesi">
              <textarea id="harapan" name="harapan" maxLength={300} />
            </Field>
            <Field name="tanggal" label="Tanggal diminta (opsional)">
              <input id="tanggal" name="tanggal" type="date" />
            </Field>
            <Field name="waktu" label="Waktu">
              <select id="waktu" name="waktu">
                {WAKTU.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
          </div>
          <ErrorList errors={errors} />
          <button className="main" type="submit">
            <IconDeviceFloppy size={20} aria-hidden="true" />
            {busy ? "Menyimpan…" : "Simpan pengajuan"}
          </button>
        </fieldset>
      </form>
    </>
  );
}
export function SessionForm({ save, busy }: { save: Save; busy: boolean }) {
  const [errors, setErrors] = useState<Errors>({}),
    [kind, setKind] = useState(""),
    [referral, setReferral] = useState(false);
  const requestId = useRef("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget,
      f = new FormData(form);
    if (!requestId.current) requestId.current = crypto.randomUUID();
    const get = (key: string) => String(f.get(key) ?? "").trim();
    const data = {
      request_id: requestId.current,
      tgl: get("tgl"),
      konselor: get("konselor"),
      jenis: get("jenis"),
      jenisDesk: kind === "Lanjutan" ? get("jenisDesk") : "",
      catatan: CATATAN.map((k, i) => ({ k, teks: get("catatan" + i) })).filter(
        (c) => c.teks,
      ),
      tl: f.getAll("tl"),
      rujukDetail: referral ? get("rujukDetail") : "",
      next: get("next"),
    };
    const found = validateSesi(data);
    setErrors(found);
    if (!Object.keys(found).length && (await save(data))) {
      form.reset();
      requestId.current = "";
      setKind("");
      setReferral(false);
    }
  }
  return (
    <form onSubmit={submit} noValidate>
      <fieldset disabled={busy}>
        <div className="grid">
          <Checks
            name="jenis"
            legend="Jenis sesi"
            options={["Pertama", "Lanjutan"]}
            radio
            onChange={setKind}
          />
          {kind === "Lanjutan" && (
            <Field name="jenisDesk" label="Deskripsi sesi lanjutan">
              <textarea
                id="jenisDesk"
                name="jenisDesk"
                maxLength={500}
                placeholder="Jelaskan konteks sesi lanjutan, misalnya hasil sesi sebelumnya dan yang ingin dibahas lagi."
              />
            </Field>
          )}
          <Field name="tgl" label="Tanggal sesi">
            <input type="date" id="tgl" name="tgl" />
          </Field>
          <Field name="konselor" label="Konselor">
            <input
              id="konselor"
              type="text"
              name="konselor"
              maxLength={150}
              placeholder="Nama konselor TA"
            />
          </Field>
          <div className="field full">
            <h4>Catatan sesi</h4>
            <div className="catlist">
              {CATATAN.map((label, i) => (
                <Field key={label} name={"catatan" + i} label={label}>
                  <textarea
                    id={"catatan" + i}
                    name={"catatan" + i}
                    maxLength={500}
                    placeholder={CATPH[i]}
                  />
                </Field>
              ))}
            </div>
            <p className="hint">
              Cukup ringkasan pembahasan. Hindari menulis diagnosis atau label
              psikologis.
            </p>
          </div>
          <Checks
            name="tl"
            legend="Kesepakatan tindak lanjut"
            options={TINDAK_LANJUT}
            radio
            onChange={(value) => {
              setReferral(value === TINDAK_LANJUT[3]);
              setErrors((current) => {
                const updated = { ...current };
                delete updated.rujukDetail;
                return updated;
              });
            }}
          />
          {referral && (
            <Field name="rujukDetail" label="Catatan lanjutan (rujukan)">
              <textarea
                id="rujukDetail"
                name="rujukDetail"
                minLength={5}
                maxLength={500}
                required
                placeholder="Jelaskan kebutuhan rujukan atau penanganan khusus."
              />
            </Field>
          )}
          <Field name="next" label="Sesi berikutnya (opsional)">
            <input type="date" id="next" name="next" />
          </Field>
        </div>
        <ErrorList errors={errors} />
        <button type="submit" className="main">
          <IconDeviceFloppy size={20} aria-hidden="true" />
          {busy ? "Menyimpan…" : "Simpan catatan"}
        </button>
      </fieldset>
    </form>
  );
}
