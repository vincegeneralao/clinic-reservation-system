import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Logo } from '@ag.ds-next/react/ag-branding';
import {
  AppLayout,
  AppLayoutContent,
  AppLayoutFooter,
  AppLayoutSidebar,
} from '@ag.ds-next/react/app-layout';
import { Box } from '@ag.ds-next/react/box';
import { Button } from '@ag.ds-next/react/button';
import { FormStack } from '@ag.ds-next/react/form-stack';
import { Header } from '@ag.ds-next/react/header';
import { Heading } from '@ag.ds-next/react/heading';
import { MainNav } from '@ag.ds-next/react/main-nav';
import { PageAlert } from '@ag.ds-next/react/page-alert';
import { Select } from '@ag.ds-next/react/select';
import { SkipLinks } from '@ag.ds-next/react/skip-link';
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
import { TextInput } from '@ag.ds-next/react/text-input';
import { Textarea } from '@ag.ds-next/react/textarea';
import {
  clearCredentials,
  createReservation,
  getAvailabilities,
  getDoctors,
  getErrorMessage,
  getReports,
  getUsername,
  hasCredentials,
  isUnauthorizedError,
  setCredentials,
} from './api';
import type {
  Availability,
  DayOfWeek,
  Doctor,
  ReportStatus,
  ReportTimeframe,
  SummaryReportRow,
} from './types';

const SLOT_MINUTES = 30;

const DAY_NAMES: DayOfWeek[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

const NAV_ITEMS = [
  { label: 'Book an appointment', href: '#/book' },
  { label: 'Availability report', href: '#/reports' },
  { label: 'Doctor directory', href: '#/doctors' },
];

type AppRoute = 'book' | 'reports' | 'doctors';

function routeFromHash(): AppRoute {
  switch (window.location.hash) {
    case '#/reports':
      return 'reports';
    case '#/doctors':
      return 'doctors';
    default:
      return 'book';
  }
}

function toMinutes(time: string): number {
  const parts = time.split(':');
  return Number(parts[0]) * 60 + Number(parts[1]);
}

function toTimeString(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function todayIsoDate(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function dayOfWeekFromIsoDate(isoDate: string): DayOfWeek | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return null;
  }
  const parsed = new Date(`${isoDate}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : DAY_NAMES[parsed.getDay()];
}

function statusBadgeTone(status: ReportStatus): StatusBadgeTone {
  return status === 'Available' ? 'successMedium' : 'warningMedium';
}

/* ------------------------------------------------------------------ */
/* Login                                                               */
/* ------------------------------------------------------------------ */

interface LoginViewProps {
  onSuccess: (doctors: Doctor[]) => void;
}

function LoginView({ onSuccess }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setCredentials(username.trim(), password);
    try {
      const doctors = await getDoctors();
      onSuccess(doctors);
    } catch (err) {
      clearCredentials();
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Stack gap={5}>
      <Heading as="h1">Sign in</Heading>
      <Text as="p">
        Enter your clinic account credentials to book appointments and view the availability
        report. Demonstration accounts: patient / password, admin / admin123.
      </Text>
      {error !== null && (
        <PageAlert tone="error" title="Sign in failed" onClose={() => setError(null)}>
          <Text as="p">{error}</Text>
        </PageAlert>
      )}
      <Box as="form" onSubmit={handleSubmit}>
        <FormStack>
          <TextInput
            label="Username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            required
            maxWidth="sm"
          />
          <TextInput
            label="Password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
            maxWidth="sm"
          />
        </FormStack>
        <Box paddingTop={3}>
          <Button type="submit" variant="primary" loading={submitting} loadingLabel="Signing in">
            Sign in
          </Button>
        </Box>
      </Box>
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* Doctor directory                                                    */
/* ------------------------------------------------------------------ */

function DoctorDirectoryView({ doctors }: { doctors: Doctor[] }) {
  return (
    <Stack gap={4}>
      <Heading as="h1">Doctor directory</Heading>
      <Text as="p">Clinicians currently accepting reservations at the clinic.</Text>
      <TableWrapper>
        <Table striped>
          <TableCaption>Registered clinicians ({doctors.length})</TableCaption>
          <TableHead>
            <TableRow>
              <TableHeader scope="col">Clinician</TableHeader>
              <TableHeader scope="col">Specialisation</TableHeader>
              <TableHeader scope="col">Registration number</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {doctors.map((doctor) => (
              <TableRow key={doctor.id}>
                <TableCell as="th" scope="row" fontWeight="bold">
                  {doctor.name}
                </TableCell>
                <TableCell>{doctor.specialisation}</TableCell>
                <TableCell>{doctor.registrationNumber}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableWrapper>
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* Booking                                                             */
/* ------------------------------------------------------------------ */

interface SlotOption {
  label: string;
  value: string;
}

function BookView({ doctors }: { doctors: Doctor[] }) {
  const today = useMemo(() => todayIsoDate(), []);
  const [doctorId, setDoctorId] = useState('');
  const [reservationDate, setReservationDate] = useState(today);
  const [availabilities, setAvailabilities] = useState<Availability[]>([]);
  const [startTime, setStartTime] = useState('');
  const [details, setDetails] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [apiError, setApiError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  useEffect(() => {
    if (doctorId === '') {
      setAvailabilities([]);
      return;
    }
    let cancelled = false;
    setLoadingSlots(true);
    getAvailabilities(Number(doctorId))
      .then((rows) => {
        if (!cancelled) {
          setAvailabilities(rows);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setApiError(getErrorMessage(err));
          setAvailabilities([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingSlots(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [doctorId]);

  const dayOfWeek = dayOfWeekFromIsoDate(reservationDate);

  const slots = useMemo<SlotOption[]>(() => {
    if (dayOfWeek === null) {
      return [];
    }
    const result: SlotOption[] = [];
    availabilities
      .filter((availability) => availability.dayOfWeek === dayOfWeek)
      .forEach((availability) => {
        const open = toMinutes(availability.startTime);
        const close = toMinutes(availability.endTime);
        for (let cursor = open; cursor + SLOT_MINUTES <= close; cursor += SLOT_MINUTES) {
          const start = toTimeString(cursor);
          const end = toTimeString(cursor + SLOT_MINUTES);
          result.push({ value: start, label: `${start} - ${end}` });
        }
      });
    return result;
  }, [availabilities, dayOfWeek]);

  useEffect(() => {
    if (startTime !== '' && !slots.some((slot) => slot.value === startTime)) {
      setStartTime('');
    }
  }, [slots, startTime]);

  const selectedDoctor = doctors.find((doctor) => String(doctor.id) === doctorId) ?? null;

  function handleSubmit(event: FormEvent<HTMLElement>) {
    event.preventDefault();
    const errors: string[] = [];
    if (doctorId === '') {
      errors.push('Select a clinician.');
    }
    if (dayOfWeek === null) {
      errors.push('Enter a valid reservation date (YYYY-MM-DD).');
    } else if (reservationDate < today) {
      errors.push('The reservation date cannot be in the past.');
    }
    if (startTime === '') {
      errors.push('Select a start time.');
    }
    if (details.trim().length < 5) {
      errors.push('Describe the reason for your consultation (5 characters or more).');
    }
    setFieldErrors(errors);
    setApiError(null);
    setConfirmation(null);
    if (errors.length > 0 || selectedDoctor === null) {
      return;
    }
    setSubmitting(true);
    createReservation({
      doctorId: selectedDoctor.id,
      reservationDate,
      startTime,
      endTime: toTimeString(toMinutes(startTime) + SLOT_MINUTES),
      consultationDetails: details.trim(),
    })
      .then((reservation) => {
        setConfirmation(
          `${reservation.startTime.slice(0, 5)} - ${reservation.endTime.slice(0, 5)} on ` +
            `${reservation.reservationDate} with ${reservation.doctorName} has been reserved.`
        );
        setDetails('');
      })
      .catch((err: unknown) => {
        setApiError(getErrorMessage(err));
      })
      .finally(() => {
        setSubmitting(false);
      });
  }

  const slotHint = loadingSlots
    ? 'Loading clinician sessions...'
    : doctorId === ''
      ? 'Select a clinician first.'
      : dayOfWeek === null
        ? 'Enter a valid reservation date.'
        : slots.length === 0
          ? `${reservationDate} is a ${dayOfWeek.toLowerCase()} with no standard sessions.`
          : `30-minute slots within ${dayOfWeek} sessions on ${reservationDate}.`;

  return (
    <Stack gap={4}>
      <Heading as="h1">Book an appointment</Heading>
      <Text as="p">
        Choose a clinician, a date and one of their 30-minute consultation slots, then describe
        the reason for your visit.
      </Text>
      {confirmation !== null && (
        <PageAlert
          tone="success"
          title="Reservation confirmed"
          onClose={() => setConfirmation(null)}
        >
          <Text as="p">{confirmation}</Text>
        </PageAlert>
      )}
      {apiError !== null && (
        <PageAlert tone="error" title="Reservation failed" onClose={() => setApiError(null)}>
          <Text as="p">{apiError}</Text>
        </PageAlert>
      )}
      {fieldErrors.length > 0 && (
        <PageAlert tone="warning" title="Please correct the following">
          {fieldErrors.map((message) => (
            <Text as="p" key={message}>
              {message}
            </Text>
          ))}
        </PageAlert>
      )}
      <Box as="form" onSubmit={handleSubmit}>
        <FormStack>
          <Select
            label="Clinician"
            placeholder="Select a clinician"
            value={doctorId}
            onChange={(event) => setDoctorId(event.target.value)}
            required
            maxWidth="lg"
            options={doctors.map((doctor) => ({
              value: String(doctor.id),
              label: `${doctor.name} - ${doctor.specialisation}`,
            }))}
          />
          <TextInput
            label="Reservation date"
            type="date"
            value={reservationDate}
            onChange={(event) => setReservationDate(event.target.value)}
            hint={`Monday to Friday only. Today is ${today}.`}
            required
            maxWidth="md"
          />
          <Select
            label="Start time"
            placeholder="Select a start time"
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
            options={slots}
            required
            maxWidth="sm"
            disabled={loadingSlots || doctorId === '' || slots.length === 0}
            hint={slotHint}
          />
          <Textarea
            label="Consultation details"
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            hint="What would you like to discuss with the clinician?"
            rows={4}
            required
            maxWidth="lg"
          />
        </FormStack>
        <Box paddingTop={3}>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            loadingLabel="Reserving appointment"
          >
            Reserve appointment
          </Button>
        </Box>
      </Box>
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* Weekly / monthly summary availability report                        */
/* ------------------------------------------------------------------ */

function ReportView({ doctors }: { doctors: Doctor[] }) {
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
        data.length > 0 ? `${data[0].date} to ${data[data.length - 1].date}` : ''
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

/* ------------------------------------------------------------------ */
/* Application shell                                                   */
/* ------------------------------------------------------------------ */

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => routeFromHash());
  const [signedIn, setSignedIn] = useState<boolean>(() => hasCredentials());
  const [username, setUsername] = useState<string | null>(() => getUsername());
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState<boolean>(() => hasCredentials());
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    function onHashChange() {
      setRoute(routeFromHash());
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const signOut = useCallback(() => {
    clearCredentials();
    setSignedIn(false);
    setUsername(null);
    setDoctors([]);
    window.location.hash = '#/book';
  }, []);

  const loadDoctors = useCallback(async () => {
    setLoadingDoctors(true);
    setLoadError(null);
    try {
      const data = await getDoctors();
      setDoctors(data);
    } catch (err) {
      if (isUnauthorizedError(err)) {
        signOut();
      } else {
        setLoadError(getErrorMessage(err));
      }
    } finally {
      setLoadingDoctors(false);
    }
  }, [signOut]);

  useEffect(() => {
    if (signedIn && doctors.length === 0) {
      void loadDoctors();
    }
  }, [signedIn, doctors.length, loadDoctors]);

  const activePath = `#/${route}`;

  const sidebarItems = [
    NAV_ITEMS,
    [{ label: 'Sign out', onClick: signOut }],
  ];

  return (
    <>
      <SkipLinks links={[{ href: '#main-content', label: 'Skip to main content' }]} />
      <Header
        heading="Clinic Reservation System"
        subline="Book appointments and review clinician availability"
        logo={<Logo />}
        href="#/book"
        background="bodyAlt"
        rightContent={
          username !== null ? (
            <Text as="span" fontSize="sm">{`Signed in as ${username}`}</Text>
          ) : undefined
        }
      />
      <MainNav activePath={activePath} items={NAV_ITEMS} />
      <AppLayout>
        <AppLayoutSidebar activePath={activePath} items={sidebarItems} />
        <AppLayoutContent>
          <Box as="main" id="main-content" tabIndex={-1} flexGrow={1}>
            <Stack gap={6}>
              {!signedIn ? (
                <LoginView
                  onSuccess={(loaded) => {
                    setDoctors(loaded);
                    setUsername(getUsername());
                    setSignedIn(true);
                  }}
                />
              ) : loadingDoctors ? (
                <Text as="p">Loading clinician directory...</Text>
              ) : loadError !== null ? (
                <PageAlert tone="error" title="Unable to load clinic data">
                  <Text as="p">{loadError}</Text>
                </PageAlert>
              ) : route === 'reports' ? (
                <ReportView doctors={doctors} />
              ) : route === 'doctors' ? (
                <DoctorDirectoryView doctors={doctors} />
              ) : (
                <BookView doctors={doctors} />
              )}
            </Stack>
          </Box>
          <AppLayoutFooter>
            <Text fontSize="xs">
              &copy; {new Date().getFullYear()} Clinic Reservation System - demonstration
              application.
            </Text>
            <Text fontSize="xs">
              Backend: Spring Boot 3.4 with H2 in-memory database. Frontend: React 18 with the
              Agriculture Design System.
            </Text>
          </AppLayoutFooter>
        </AppLayoutContent>
      </AppLayout>
    </>
  );
}
