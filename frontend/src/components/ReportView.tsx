import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box } from '@ag.ds-next/react/box';
import { Button } from '@ag.ds-next/react/button';
import { FormStack } from '@ag.ds-next/react/form-stack';
import { Heading } from '@ag.ds-next/react/heading';
import { PageAlert } from '@ag.ds-next/react/page-alert';
import { Select } from '@ag.ds-next/react/select';
import { Stack } from '@ag.ds-next/react/stack';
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
import { getErrorMessage, getReports } from '../api';
import type {
  Doctor,
  ReportStatus,
  ReportTimeframe,
  SummaryReportRow,
} from '../types';

function statusBadgeTone(status: ReportStatus): StatusBadgeTone {
  return status === 'Available' ? 'successMedium' : 'warningMedium';
}

export interface ReportViewProps {
  doctors: Doctor[];
}

export default function ReportView({ doctors }: Readonly<ReportViewProps>) {
  const [timeframe, setTimeframe] = useState<ReportTimeframe>('WEEKLY');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [rows, setRows] = useState<SummaryReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [periodLabel, setPeriodLabel] = useState('');

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getReports(
        timeframe,
        doctorFilter === '' ? undefined : Number(doctorFilter)
      );
      setRows(data);
      setPeriodLabel(
        data.length > 0 ? `${data[0].date} to ${data.at(-1)?.date}` : ''
      );
    } catch (err) {
      setError(getErrorMessage(err));
      setRows([]);
      setPeriodLabel('');
    } finally {
      setLoading(false);
    }
  }, [timeframe, doctorFilter]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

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
        clinician, flagged as Available or Reserved.
      </Text>
      {error !== null && (
        <PageAlert tone="error" title="Report unavailable" onClose={() => setError(null)}>
          <Text as="p">{error}</Text>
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
          <Select
            label="Clinician filter"
            value={doctorFilter}
            onChange={(event) => setDoctorFilter(event.target.value)}
            required
            maxWidth="md"
            options={[
              { value: '', label: 'All clinicians' },
              ...doctors.map((doctor) => ({
                value: String(doctor.id),
                label: `${doctor.name} - ${doctor.specialisation}`,
              })),
            ]}
          />
        </FormStack>
        <Box paddingTop={3}>
          <Button
            variant="secondary"
            onClick={() => void loadReport()}
            loading={loading}
            loadingLabel="Loading report"
          >
            Refresh report
          </Button>
        </Box>
      </Box>
      {loading ? (
        <Text as="p">Generating {timeframe === 'WEEKLY' ? 'weekly' : 'monthly'} report...</Text>
      ) : (
        <>
          <Text as="p" color="muted">
            Period: {periodLabel === '' ? 'n/a' : periodLabel} &nbsp;&bull;&nbsp;{' '}
            {availableCount} windows available &nbsp;&bull;&nbsp; {reservedCount} windows reserved
          </Text>
          <TableWrapper>
            <Table striped>
              <TableCaption>Availability matrix ({rows.length} session windows)</TableCaption>
              <TableHead>
                <TableRow>
                  <TableHeader scope="col">Clinician</TableHeader>
                  <TableHeader scope="col">Date</TableHeader>
                  <TableHeader scope="col">Day</TableHeader>
                  <TableHeader scope="col">Time window</TableHeader>
                  <TableHeader scope="col">Status</TableHeader>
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
          {rows.length === 0 && (
            <Text as="p">No availability windows were found for this period.</Text>
          )}
        </>
      )}
    </Stack>
  );
}
