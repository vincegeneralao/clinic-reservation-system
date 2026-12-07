import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box } from '@ag.ds-next/react/box';
import { Button } from '@ag.ds-next/react/button';
import { ComboboxMulti } from '@ag.ds-next/react/combobox';
import { FormStack } from '@ag.ds-next/react/form-stack';
import { Heading } from '@ag.ds-next/react/heading';
import { PageAlert } from '@ag.ds-next/react/page-alert';
import { Select } from '@ag.ds-next/react/select';
import { Stack } from '@ag.ds-next/react/stack';
import { TextInput } from '@ag.ds-next/react/text-input';
import { StatusBadge } from '@ag.ds-next/react/status-badge';
import type { StatusBadgeTone } from '@ag.ds-next/react/status-badge';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from '@ag.ds-next/react/table';
import { Text } from '@ag.ds-next/react/text';
import { exportReports, getErrorMessage, getReports } from '../api';
import type { ReportFilters } from '../api';
import type {
  DayOfWeek,
  Doctor,
  ReportStatus,
  ReportStatusFilter,
  ReportTimeframe,
  SummaryReportRow,
} from '../types';

const DAY_OF_WEEK_OPTIONS: { value: DayOfWeek; label: string }[] = [
  { value: 'MONDAY', label: 'Monday' },
  { value: 'TUESDAY', label: 'Tuesday' },
  { value: 'WEDNESDAY', label: 'Wednesday' },
  { value: 'THURSDAY', label: 'Thursday' },
  { value: 'FRIDAY', label: 'Friday' },
  { value: 'SATURDAY', label: 'Saturday' },
  { value: 'SUNDAY', label: 'Sunday' },
];

function statusBadgeTone(status: ReportStatus): StatusBadgeTone {
  return status === 'Available' ? 'successMedium' : 'warningMedium';
}

function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

const HONORIFIC_PREFIXES = new Set(['dr', 'mr', 'mrs', 'ms', 'miss', 'prof']);

/** First name of a clinician, skipping honorifics like "Dr.". */
function firstNameOf(fullName: string): string {
  const tokens = fullName.trim().split(/\s+/);
  const found = tokens.find(
    (token) =>
      !HONORIFIC_PREFIXES.has(token.toLowerCase().replace(/[^a-z]/g, ''))
  );
  return found ?? tokens[0] ?? '';
}

/**
 * availability-report-{date}-{clinicians}-{days}-{status}.xlsx
 * Each filter segment is ALL when unrestricted (or everything selected),
 * clinician first names joined with underscores, lowercase day names,
 * and the lowercase status.
 */
function buildExportFileName(filters: ReportFilters, doctors: Doctor[], dateAnchor: string): string {
  const clinicianPart =
    filters.doctorIds === undefined ||
    filters.doctorIds.length === 0 ||
    filters.doctorIds.length === doctors.length
      ? 'ALL'
      : filters.doctorIds
          .map((id) => {
            const doctor = doctors.find((candidate) => candidate.id === id);
            return doctor ? firstNameOf(doctor.name) : String(id);
          })
          .join('_');
  const dayPart =
    filters.dayOfWeeks === undefined ||
    filters.dayOfWeeks.length === 0 ||
    filters.dayOfWeeks.length === 7
      ? 'ALL'
      : filters.dayOfWeeks.map((day) => day.toLowerCase()).join('_');
  const statusPart = filters.status === undefined ? 'ALL' : filters.status.toLowerCase();
  return `availability-report-${dateAnchor}-${clinicianPart}-${dayPart}-${statusPart}.xlsx`;
}

interface HeaderMultiSelectProps {
  label: string;
  options: { value: string; label: string }[];
  selected: string[];
  onChange: (values: string[]) => void;
  hint: string;
}

/** Compact multi-select combobox for a table header (Agriculture Design
 *  System ComboboxMulti). No selection means "all". */
function HeaderMultiSelect({ label, options, selected, onChange, hint }: HeaderMultiSelectProps) {
  return (
    <ComboboxMulti
      label={label}
      hint={hint}
      hideOptionalLabel
      block
      options={options}
      value={options.filter((option) => selected.includes(option.value))}
      onChange={(nextOptions) => onChange(nextOptions.map((option) => option.value))}
      emptyResultsMessage="No matches"
    />
  );
}

export interface ReportViewProps {
  doctors: Doctor[];
  /** Administrators see the extra day-of-week and status schedule filters. */
  isAdmin: boolean;
}

export default function ReportView({ doctors, isAdmin }: Readonly<ReportViewProps>) {
  const [timeframe, setTimeframe] = useState<ReportTimeframe>('WEEKLY');
  const [doctorFilters, setDoctorFilters] = useState<string[]>([]);
  const [dateFilter, setDateFilter] = useState(todayIsoDate);
  const [dayOfWeekFilters, setDayOfWeekFilters] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [rows, setRows] = useState<SummaryReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [periodLabel, setPeriodLabel] = useState('');
  /** True once the very first report request has settled; guards the
   *  initial-load message so it never competes with filter-refresh states. */
  const [initialLoadDone, setInitialLoadDone] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  /** Monotonic request counter so out-of-order responses can never
   *  overwrite newer report data (which would look like flicker). */
  const requestIdRef = useRef(0);

  /** The single source of truth for report filters - the grid and the
   *  Excel download both use it, so the file always matches the screen. */
  const reportFilters = useMemo<ReportFilters>(
    () => ({
      timeframe,
      doctorIds: doctorFilters.length > 0 ? doctorFilters.map(Number) : undefined,
      fromDate: dateFilter === '' ? undefined : dateFilter,
      dayOfWeeks:
        isAdmin && dayOfWeekFilters.length > 0
          ? (dayOfWeekFilters as DayOfWeek[])
          : undefined,
      status:
        isAdmin && statusFilter !== ''
          ? (statusFilter as ReportStatusFilter)
          : undefined,
    }),
    [timeframe, doctorFilters, dateFilter, dayOfWeekFilters, statusFilter, isAdmin]
  );

  const loadReport = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await getReports(reportFilters);
      if (requestId !== requestIdRef.current) {
        return; // A newer filter change superseded this request.
      }
      setRows(data);
      setPeriodLabel(
        data.length > 0 ? `${data[0].date} to ${data.at(-1)?.date}` : ''
      );
    } catch (err) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      setError(getErrorMessage(err));
      setRows([]);
      setPeriodLabel('');
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setInitialLoadDone(true);
      }
    }
  }, [reportFilters]);

  // Debounced so rapid filter clicks (e.g. ctrl-clicking several days)
  // collapse into a single fetch instead of a burst of reloads.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadReport();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [loadReport]);

  const handleExport = useCallback(async () => {
    setExporting(true);
    setExportError(null);
    try {
      const blob = await exportReports(reportFilters);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = buildExportFileName(
        reportFilters,
        doctors,
        reportFilters.fromDate ?? todayIsoDate()
      );
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  }, [reportFilters, doctors]);

  const availableCount = useMemo(
    () => rows.filter((row) => row.status === 'Available').length,
    [rows]
  );
  const reservedCount = rows.length - availableCount;

  return (
    <Stack gap={4}>
      <Heading as="h1">Availability summary report</Heading>
      <Text as="p">
        The weekly matrix covers Monday to Sunday of the selected week; the monthly matrix covers
        every calendar day of the month. Each cell reports one standard session window per
        clinician, flagged as Available or Reserved. Narrow the schedule with the multi-select
        boxes in the Clinician and Day column headers and the Status dropdown in its header.
        {isAdmin &&
          ' As an administrator you also get the Day and Status header filters, plus the Excel download.'}
      </Text>
      {error !== null && (
        <PageAlert tone="error" title="Report unavailable" onClose={() => setError(null)}>
          <Text as="p">{error}</Text>
        </PageAlert>
      )}
      {exportError !== null && (
        <PageAlert tone="error" title="Excel download failed" onClose={() => setExportError(null)}>
          <Text as="p">{exportError}</Text>
        </PageAlert>
      )}
      <Box as="form" onSubmit={(event) => event.preventDefault()}>
        <FormStack>
          <Select
            label="Report timeframe"
            value={timeframe}
            onChange={(event) => setTimeframe(event.target.value as ReportTimeframe)}
            required
            maxWidth="sm"
            options={[
              { value: 'WEEKLY', label: 'Week (Monday to Sunday)' },
              { value: 'MONTHLY', label: 'Month (full calendar month)' },
            ]}
          />
          <TextInput
            label="Date"
            type="date"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value)}
            hint="The report covers the week or month containing this date. Leave blank to use today's date."
            hideOptionalLabel
            maxWidth="sm"
          />
        </FormStack>
        <Box paddingTop={3} display="flex" gap={2}>
          <Button variant="secondary" onClick={() => void loadReport()}>
            Refresh report
          </Button>
          {isAdmin && (
            <Button
              variant="primary"
              onClick={() => void handleExport()}
              loading={exporting}
              loadingLabel="Preparing download"
            >
              Download Excel
            </Button>
          )}
        </Box>
      </Box>
      {loading && !initialLoadDone && (
        <Text as="p">
          Generating {timeframe === 'WEEKLY' ? 'weekly' : 'monthly'} report...
        </Text>
      )}
      <Box>
        <TableWrapper>
          <Table striped>
            <TableCaption>
              Availability matrix ({rows.length} session windows)
            </TableCaption>
              <TableHead>
                <TableRow>
                  <TableHeader scope="col">
                    <HeaderMultiSelect
                      label="Clinician"
                      options={doctors.map((doctor) => ({
                        value: String(doctor.id),
                        label: `${doctor.name} - ${doctor.specialisation}`,
                      }))}
                      selected={doctorFilters}
                      onChange={setDoctorFilters}
                      hint="Type to search, click to toggle. None selected = all."
                    />
                  </TableHeader>
                  <TableHeader scope="col">Date</TableHeader>
                  <TableHeader scope="col">
                    {isAdmin ? (
                      <HeaderMultiSelect
                        label="Day"
                        options={DAY_OF_WEEK_OPTIONS.map((option) => ({
                          value: option.value,
                          label: option.label,
                        }))}
                        selected={dayOfWeekFilters}
                        onChange={setDayOfWeekFilters}
                        hint="Type to search, click to toggle. None selected = all."
                      />
                    ) : (
                      'Day'
                    )}
                  </TableHeader>
                  <TableHeader scope="col">Time window</TableHeader>
                  <TableHeader scope="col">
                    {isAdmin ? (
                      <Select
                        label="Status"
                        value={statusFilter}
                        onChange={(event) => setStatusFilter(event.target.value)}
                        hideOptionalLabel
                        maxWidth="sm"
                        options={[
                          { value: '', label: 'All' },
                          { value: 'AVAILABLE', label: 'Available only' },
                          { value: 'RESERVED', label: 'Reserved only' },
                        ]}
                      />
                    ) : (
                      'Status'
                    )}
                  </TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row, index) => (
                  <TableRow key={`${row.doctorId}-${row.date}-${row.timeWindow}-${index}`}>
                    <TableCell fontWeight="bold">{row.doctorName}</TableCell>
                    <TableCell>{row.date}</TableCell>
                    <TableCell>{row.dayOfWeek}</TableCell>
                    <TableCell>{row.timeWindow}</TableCell>
                    <TableCell>
                      <StatusBadge tone={statusBadgeTone(row.status)} label={row.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrapper>
          {rows.length === 0 && !(loading && !initialLoadDone) && (
            <Text as="p">No availability windows were found for this period.</Text>
          )}
        </Box>
        <Text as="p" color="muted">
          Period: {periodLabel === '' ? 'n/a' : periodLabel} &nbsp;&bull;&nbsp;{' '}
          {availableCount} windows available &nbsp;&bull;&nbsp; {reservedCount} windows reserved
        </Text>
    </Stack>
  );
}
