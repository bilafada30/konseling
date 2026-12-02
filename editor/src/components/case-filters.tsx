"use client";
import { useState, useSyncExternalStore } from "react";
import { MantineProvider } from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import {
  IconCalendar,
  IconSearch,
  IconFilter,
  IconChevronDown,
} from "@tabler/icons-react";
import { STATUS, dateLabel, type Pengajuan } from "@konseling/domain";
import { isDarkTheme, subscribeTheme } from "@konseling/domain/theme";
import "dayjs/locale/id";

export function CaseFilters({
  cases,
  status,
  setStatus,
  search,
  setSearch,
  range,
  setRange,
}: {
  cases: Pengajuan[];
  status: string;
  setStatus: (value: string) => void;
  search: string;
  setSearch: (value: string) => void;
  range: [string | null, string | null];
  setRange: (value: [string | null, string | null]) => void;
}) {
  const dark = useSyncExternalStore(subscribeTheme, isDarkTheme, () => false);
  const [open, setOpen] = useState(false);
  const active = [
    status !== "Semua",
    !!search.trim(),
    !!(range[0] || range[1]),
  ].filter(Boolean).length;
  const summary = [
    status !== "Semua" ? `Status: ${status}` : "",
    search.trim() ? `Cari: ${search.trim()}` : "",
    range[0]
      ? `Dibuat: ${dateLabel(range[0])}${range[1] ? ` sampai ${dateLabel(range[1])}` : " (pilih tanggal akhir)"}`
      : "",
  ]
    .filter(Boolean)
    .join(" ? ");
  return (
    <details
      className="case-filter-disclosure"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary aria-label="Filter dan pencarian">
        <IconFilter size={18} aria-hidden="true" />
        <span>Filter &amp; pencarian</span>
        {active > 0 && (
          <span className="case-filter-count">{active} aktif</span>
        )}
        <IconChevronDown
          className="case-filter-chevron"
          size={18}
          aria-hidden="true"
        />
        {!open && active > 0 && (
          <span className="case-filter-summary">{summary}</span>
        )}
      </summary>
      {open && (
        <div className="case-filters">
          <label htmlFor="case-status">Status pengajuan</label>
          <select
            id="case-status"
            value={status}
            onChange={(event) => setStatus(event.currentTarget.value)}
          >
            {["Semua", ...STATUS].map((value) => (
              <option key={value} value={value}>
                {value} (
                {value === "Semua"
                  ? cases.length
                  : cases.filter((item) => item.status === value).length}
                )
              </option>
            ))}
          </select>
          <label htmlFor="case-search">Cari pengajuan</label>
          <div className="case-search">
            <IconSearch size={18} aria-hidden="true" />
            <input
              id="case-search"
              type="search"
              placeholder="Nama, kode, brand, jabatan, atau WA"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
          </div>
          <MantineProvider
            forceColorScheme={dark ? "dark" : "light"}
            theme={{
              fontFamily: '"DM Sans", system-ui, sans-serif',
              primaryColor: "yellow",
              autoContrast: true,
            }}
          >
            <DatePickerInput
              type="range"
              label="Tanggal dibuat (WITA)"
              placeholder="Pilih rentang tanggal"
              value={range}
              onChange={setRange}
              locale="id"
              valueFormat="DD MMM YYYY"
              allowSingleDateInRange
              clearable
              clearButtonProps={{ "aria-label": "Hapus rentang tanggal" }}
              leftSection={<IconCalendar size={18} aria-hidden="true" />}
              classNames={{
                input: "case-date-input",
                label: "case-date-label",
              }}
              popoverProps={{
                classNames: { dropdown: "case-date-dropdown" },
                position: "bottom-start",
              }}
              getDayProps={(date) => ({ "aria-label": date })}
              previousLabel="Bulan sebelumnya"
              nextLabel="Bulan berikutnya"
            />
          </MantineProvider>
          {(status !== "Semua" || search || range[0] || range[1]) && (
            <button
              className="secondary"
              type="button"
              onClick={() => {
                setStatus("Semua");
                setSearch("");
                setRange([null, null]);
              }}
            >
              Reset filter
            </button>
          )}
        </div>
      )}
    </details>
  );
}
